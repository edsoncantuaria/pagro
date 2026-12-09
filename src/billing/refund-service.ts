import { and, eq } from 'drizzle-orm';
import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, reembolsos, vendas } from '../db/schema';
import type { Env, LojistaContext } from '../types';
import { registrarEvento } from './audit';
import { enforceTestGuard } from './guard';
import { formatBrlCentavos } from './money';
import { getPaymentProvider } from './provider';

export interface EmitirReembolsoInput {
  faturaNumero: string;
  tipo: 'total' | 'parcial';
  valorCentavos: number;
  motivo: string;
  motivoOutro?: string;
  clientMode?: string;
}

export interface EmitirReembolsoResultado {
  ok: boolean;
  erro?: string;
  campo?: string;
  reembolsoId?: string;
  faturaNumero?: string;
  valorCentavos?: number;
  motivoFinal?: string;
  metodoLabel?: string;
  clienteNome?: string;
  modoLabel?: string;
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
    return { erro: 'Escolha o motivo do reembolso para registrar na fita.', campo: 'f-motivo' };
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

export async function emitirReembolso(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  input: EmitirReembolsoInput,
): Promise<EmitirReembolsoResultado> {
  await enforceTestGuard(db, env, lojista.id, 'este reembolso', input.clientMode);

  const fatRows = await db
    .select()
    .from(faturas)
    .where(and(eq(faturas.lojistaId, lojista.id), eq(faturas.numero, input.faturaNumero)))
    .limit(1);
  const fat = fatRows[0];
  if (!fat) {
    return { ok: false, erro: 'Fatura não encontrada para esta loja.', campo: 'f-fatura' };
  }
  if (fat.status !== 'paga') {
    return { ok: false, erro: 'Apenas faturas pagas podem ser reembolsadas.', campo: 'f-fatura' };
  }

  const disponivel = fat.valorCentavos - fat.valorReembolsadoCentavos;
  const valorCentavos = input.tipo === 'total' ? disponivel : input.valorCentavos;
  const validacao = validarReembolsoInput({
    disponivelCentavos: disponivel,
    valorCentavos,
    motivo: input.motivo,
    motivoOutro: input.motivoOutro,
  });
  if (validacao.erro || !validacao.motivoFinal) {
    return { ok: false, erro: validacao.erro, campo: validacao.campo };
  }

  const metodoKind = /^pix/i.test(fat.metodoLabel)
    ? 'pix'
    : /^boleto/i.test(fat.metodoLabel)
      ? 'boleto'
      : 'cartao';
  const provider = getPaymentProvider(env);
  const res = await provider.reembolsar({
    providerRef: fat.vendaId,
    valorCentavos,
    motivo: validacao.motivoFinal,
    metodo: metodoKind,
  });

  const reembolsoId = createId('ref');
  const nowIso = new Date().toISOString();
  await db.insert(reembolsos).values({
    id: reembolsoId,
    lojistaId: lojista.id,
    faturaId: fat.id,
    faturaNumero: fat.numero,
    clienteNome: fat.clienteNome,
    metodoLabel: fat.metodoLabel.replace(/ · \d+×/, ''),
    valorCentavos,
    motivo: validacao.motivoFinal,
    tipo: input.tipo,
    status: 'concluido',
    dataLabel: '09/dez',
    criadoEm: nowIso,
  });

  const novoTotalReembolsado = fat.valorReembolsadoCentavos + valorCentavos;
  const totalmenteReembolsada = novoTotalReembolsado >= fat.valorCentavos;
  await db
    .update(faturas)
    .set({
      valorReembolsadoCentavos: novoTotalReembolsado,
      status: totalmenteReembolsada ? 'reembolsada' : 'paga',
    })
    .where(and(eq(faturas.id, fat.id), eq(faturas.lojistaId, lojista.id)));

  if (totalmenteReembolsada) {
    await db
      .update(vendas)
      .set({ status: 'reembolsado' })
      .where(and(eq(vendas.id, fat.vendaId), eq(vendas.lojistaId, lojista.id)));
  }

  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'reembolso',
    acao: `Reembolso ${input.tipo}`,
    alvo: fat.numero,
    detalhes: {
      valorCentavos,
      motivo: validacao.motivoFinal,
      reembolsoRef: res.reembolsoRef,
      modo: res.modoLabel,
    },
  });

  return {
    ok: true,
    reembolsoId,
    faturaNumero: fat.numero,
    valorCentavos,
    motivoFinal: validacao.motivoFinal,
    metodoLabel: fat.metodoLabel,
    clienteNome: fat.clienteNome,
    modoLabel: res.modoLabel,
  };
}
