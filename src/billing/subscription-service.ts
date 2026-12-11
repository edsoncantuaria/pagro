import { and, eq } from 'drizzle-orm';
import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { assinaturas, parcelas, produtos, vendas } from '../db/schema';
import { RequestError } from '../errors';
import type { Env, LojistaContext } from '../types';
import { registrarEvento } from './audit';
import type { Cliente } from './cliente';
import { dataBr, mesAnoLabel } from './dates';
import { stripeGateway } from './gateways/stripe';
import { confirmarPagamentoParcela } from './ledger';
import { criarVenda } from './orders';

export type AcaoAssinatura = 'pausar' | 'retentar' | 'reativar' | 'cancelar';

export async function criarAssinatura(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  input: { produtoId: string; cliente: Cliente; origem: string },
): Promise<{ assinaturaId: string; redirectUrl: string }> {
  const [produto] = await db
    .select()
    .from(produtos)
    .where(and(eq(produtos.id, input.produtoId), eq(produtos.lojistaId, lojista.id)))
    .limit(1);
  if (!produto) throw new RequestError('Produto não encontrado para esta loja.', 'produtoId', 404);
  if (produto.ciclo === 'único') {
    throw new RequestError('Este produto é de compra única; use o checkout.', 'produtoId');
  }

  const assinaturaId = createId('sub');
  const sessao = await stripeGateway(env).criarCheckoutAssinatura({
    nome: produto.nome,
    precoCentavos: produto.precoCentavos,
    email: input.cliente.email,
    successUrl: `${input.origem}/planos`,
    cancelUrl: `${input.origem}/planos`,
    metadata: { assinatura: assinaturaId, lojista: lojista.id },
  });
  const agora = new Date();
  await db.insert(assinaturas).values({
    id: assinaturaId,
    lojistaId: lojista.id,
    planoId: produto.id,
    clienteRef: sessao.sessionId,
    clienteNome: input.cliente.nome,
    desdeLabel: mesAnoLabel(agora),
    proximoCiclo: '—',
    precoCentavos: produto.precoCentavos,
    status: 'pendente',
    providerRef: sessao.sessionId,
    criadoEm: agora.toISOString(),
  });
  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'assinatura',
    acao: 'Assinatura iniciada',
    alvo: produto.nome,
    detalhes: { assinaturaId },
  });
  return { assinaturaId, redirectUrl: sessao.url };
}

const NOVO_STATUS: Record<AcaoAssinatura, string> = {
  pausar: 'pausada',
  retentar: 'ativa',
  reativar: 'ativa',
  cancelar: 'cancelada_fim_ciclo',
};

/** Aplica a ação na Stripe e só então grava o novo estado local. */
export async function executarAcaoAssinatura(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  assinaturaId: string,
  acao: AcaoAssinatura,
): Promise<{ status: string; clienteNome: string }> {
  const [sub] = await db
    .select()
    .from(assinaturas)
    .where(and(eq(assinaturas.id, assinaturaId), eq(assinaturas.lojistaId, lojista.id)))
    .limit(1);
  if (!sub) throw new RequestError('Assinatura não encontrada.', undefined, 404);
  if (!sub.providerRef?.startsWith('sub_')) {
    throw new RequestError('Assinatura ainda não confirmada pela Stripe.', undefined, 409);
  }

  const stripe = stripeGateway(env);
  if (acao === 'pausar') await stripe.pausar(sub.providerRef);
  else if (acao === 'retentar') await stripe.retentarCobranca(sub.providerRef);
  else if (acao === 'reativar') await stripe.reativar(sub.providerRef);
  else await stripe.cancelarNoFimDoCiclo(sub.providerRef);

  const status = NOVO_STATUS[acao];
  await db.update(assinaturas).set({ status }).where(eq(assinaturas.id, sub.id));
  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'assinatura',
    acao: `Assinatura: ${acao}`,
    alvo: sub.clienteNome,
    detalhes: { assinaturaId: sub.id },
  });
  return { status, clienteNome: sub.clienteNome };
}

type AssinaturaRow = typeof assinaturas.$inferSelect;

/** Registra a cobrança de um ciclo (invoice.paid) como venda paga, uma única vez por fatura Stripe. */
export async function registrarCobrancaDoCiclo(
  db: AppDb,
  assinatura: AssinaturaRow,
  fatura: {
    id: string;
    subscriptionId: string;
    valorCentavos: number;
    paymentIntentId: string | null;
    fimDoPeriodoSeg: number | null;
  },
): Promise<void> {
  const existente = await db
    .select({ id: vendas.id })
    .from(vendas)
    .where(and(eq(vendas.lojistaId, assinatura.lojistaId), eq(vendas.providerRef, fatura.id)))
    .limit(1);
  if (!existente[0] && fatura.valorCentavos > 0) {
    const [produto] = await db
      .select({ nome: produtos.nome })
      .from(produtos)
      .where(eq(produtos.id, assinatura.planoId))
      .limit(1);
    const venda = await criarVenda(db, {
      lojistaId: assinatura.lojistaId,
      produtoId: assinatura.planoId,
      clienteNome: assinatura.clienteNome,
      itemNome: `Assinatura ${produto?.nome ?? ''}`.trim(),
      metodo: 'cartao',
      metodoLabel: 'Cartão',
      provider: 'Stripe',
      totalCentavos: fatura.valorCentavos,
      parcelas: [
        {
          numero: 1,
          total: 1,
          valorCentavos: fatura.valorCentavos,
          pagaAgora: true,
          diasVencimento: 0,
        },
      ],
      agora: new Date(),
    });
    const parcela = venda.parcelas[0];
    if (parcela) {
      await db.update(vendas).set({ providerRef: fatura.id }).where(eq(vendas.id, venda.vendaId));
      await db.update(parcelas).set({ providerRef: fatura.id }).where(eq(parcelas.id, parcela.id));
      const [linha] = await db.select().from(parcelas).where(eq(parcelas.id, parcela.id)).limit(1);
      if (linha) await confirmarPagamentoParcela(db, linha, fatura.paymentIntentId);
    }
  }
  await db
    .update(assinaturas)
    .set({
      status: 'ativa',
      providerRef: fatura.subscriptionId || assinatura.providerRef,
      proximoCiclo: fatura.fimDoPeriodoSeg
        ? dataBr(new Date(fatura.fimDoPeriodoSeg * 1000))
        : assinatura.proximoCiclo,
    })
    .where(eq(assinaturas.id, assinatura.id));
}
