import { and, desc, eq } from 'drizzle-orm';
import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, parcelas, reembolsos } from '../db/schema';
import { ProviderError, RequestError } from '../errors';
import type { Env, LojistaContext } from '../types';
import { registrarEvento } from './audit';
import { dataLabel } from './dates';
import { mercadoPagoGateway } from './gateways/mercadopago';
import { stripeGateway } from './gateways/stripe';
import { recalcularFatura } from './ledger';
import { formatBrlCentavos } from './money';

export interface EmitirReembolsoInput {
  faturaNumero: string;
  tipo: 'total' | 'parcial';
  valorCentavos: number;
  motivo: string;
  motivoOutro?: string;
}

export interface EmitirReembolsoResultado {
  ok: true;
  reembolsoId: string;
  faturaNumero: string;
  valorCentavos: number;
  motivoFinal: string;
  metodoLabel: string;
  clienteNome: string;
}

export function validarReembolsoInput(params: {
  disponivelCentavos: number;
  valorCentavos: number;
  motivo: string;
  motivoOutro?: string;
}): { erro?: string; campo?: string; motivoFinal?: string } {
  if (!Number.isInteger(params.valorCentavos) || params.valorCentavos <= 0) {
    return { erro: 'Informe um valor maior que R$ 0,00.', campo: 'f-valor' };
  }
  if (params.valorCentavos > params.disponivelCentavos) {
    return {
      erro: `O valor não pode passar o saldo reembolsável (${formatBrlCentavos(params.disponivelCentavos)}).`,
      campo: 'f-valor',
    };
  }
  const motivoTrim = params.motivo.trim();
  if (!motivoTrim) {
    return { erro: 'Escolha o motivo do reembolso para registrar no extrato.', campo: 'f-motivo' };
  }
  if (motivoTrim === 'Outro') {
    const det = (params.motivoOutro ?? '').trim();
    if (!det) {
      return { erro: 'Escreva o motivo quando selecionar "Outro".', campo: 'f-outro' };
    }
    return { motivoFinal: `Outro: ${det}` };
  }
  return { motivoFinal: motivoTrim };
}

type ParcelaRow = typeof parcelas.$inferSelect;

async function estornarNoProvedor(
  env: Env,
  parcela: ParcelaRow,
  valorCentavos: number,
  motivo: string,
  reembolsoId: string,
): Promise<void> {
  const paymentRef = parcela.providerPaymentRef;
  if (!paymentRef) {
    throw new ProviderError(
      `A parcela ${parcela.numero}/${parcela.total} não tem pagamento confirmado no provedor.`,
      parcela.provider,
    );
  }
  const idempotencyKey = `pagro-${reembolsoId}-${parcela.id}`;
  if (parcela.provider === 'Stripe') {
    await stripeGateway(env).reembolsar({
      paymentIntentId: paymentRef,
      valorCentavos,
      motivo,
      idempotencyKey,
    });
  } else {
    await mercadoPagoGateway(env).reembolsar({
      paymentId: paymentRef,
      valorCentavos,
      idempotencyKey,
    });
  }
}

/** Estorna no provedor, parcela a parcela (da mais recente para a mais antiga), e só então registra. */
export async function emitirReembolso(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  input: EmitirReembolsoInput,
): Promise<EmitirReembolsoResultado> {
  const [fat] = await db
    .select()
    .from(faturas)
    .where(and(eq(faturas.lojistaId, lojista.id), eq(faturas.numero, input.faturaNumero)))
    .limit(1);
  if (!fat) throw new RequestError('Fatura não encontrada para esta loja.', 'f-fatura', 404);
  if (fat.status !== 'paga' && fat.status !== 'parcial') {
    throw new RequestError(
      'Apenas faturas com pagamento confirmado podem ser reembolsadas.',
      'f-fatura',
    );
  }

  const disponivel = fat.valorPagoCentavos - fat.valorReembolsadoCentavos;
  const valorCentavos = input.tipo === 'total' ? disponivel : input.valorCentavos;
  const validacao = validarReembolsoInput({
    disponivelCentavos: disponivel,
    valorCentavos,
    motivo: input.motivo,
    motivoOutro: input.motivoOutro,
  });
  if (validacao.erro || !validacao.motivoFinal) {
    throw new RequestError(validacao.erro ?? 'Reembolso inválido.', validacao.campo);
  }

  const pagas = await db
    .select()
    .from(parcelas)
    .where(and(eq(parcelas.faturaId, fat.id), eq(parcelas.status, 'paga')))
    .orderBy(desc(parcelas.numero));
  const reembolsoId = createId('ref');
  let restante = valorCentavos;
  let feito = 0;
  let falha: unknown = null;

  for (const parcela of pagas) {
    const reembolsavel = parcela.valorCentavos - parcela.valorReembolsadoCentavos;
    const parte = Math.min(restante, reembolsavel);
    if (parte <= 0) continue;
    try {
      await estornarNoProvedor(env, parcela, parte, validacao.motivoFinal, reembolsoId);
    } catch (err) {
      falha = err;
      break;
    }
    await db
      .update(parcelas)
      .set({ valorReembolsadoCentavos: parcela.valorReembolsadoCentavos + parte })
      .where(eq(parcelas.id, parcela.id));
    feito += parte;
    restante -= parte;
    if (restante === 0) break;
  }

  if (feito > 0)
    await registrarReembolso(
      db,
      lojista.id,
      fat,
      reembolsoId,
      feito,
      validacao.motivoFinal,
      input.tipo,
    );
  if (falha) throw falha;

  return {
    ok: true,
    reembolsoId,
    faturaNumero: fat.numero,
    valorCentavos: feito,
    motivoFinal: validacao.motivoFinal,
    metodoLabel: fat.metodoLabel,
    clienteNome: fat.clienteNome,
  };
}

async function registrarReembolso(
  db: AppDb,
  lojistaId: string,
  fat: typeof faturas.$inferSelect,
  reembolsoId: string,
  valorCentavos: number,
  motivo: string,
  tipo: 'total' | 'parcial',
): Promise<void> {
  const agora = new Date();
  await db.insert(reembolsos).values({
    id: reembolsoId,
    lojistaId,
    faturaId: fat.id,
    faturaNumero: fat.numero,
    clienteNome: fat.clienteNome,
    metodoLabel: fat.metodoLabel.replace(/ · .+$/, ''),
    valorCentavos,
    motivo,
    tipo,
    status: 'concluido',
    dataLabel: dataLabel(agora),
    criadoEm: agora.toISOString(),
  });
  const totalReembolsado = fat.valorReembolsadoCentavos + valorCentavos;
  await db
    .update(faturas)
    .set({ valorReembolsadoCentavos: totalReembolsado })
    .where(eq(faturas.id, fat.id));
  if (totalReembolsado >= fat.valorPagoCentavos) {
    // Tudo o que foi pago voltou: as parcelas futuras deixam de ser cobráveis.
    await db
      .update(parcelas)
      .set({ status: 'cancelada' })
      .where(and(eq(parcelas.faturaId, fat.id), eq(parcelas.status, 'pendente')));
  }
  await recalcularFatura(db, fat.id);
  await registrarEvento(db, {
    lojistaId,
    tipo: 'reembolso',
    acao: `Reembolso ${tipo}`,
    alvo: fat.numero,
    detalhes: { valorCentavos, motivo, reembolsoId },
  });
}
