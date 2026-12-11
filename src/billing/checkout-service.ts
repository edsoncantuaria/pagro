import { and, eq } from 'drizzle-orm';
import { provedorCartao } from '../config';
import type { AppDb } from '../db/client';
import { faturas, parcelas, produtos, vendas } from '../db/schema';
import { ProviderError, RequestError } from '../errors';
import { gerarQrSvg, validarPixEmv } from '../mp/pix-boleto';
import type { Env, LojistaContext, Metodo, ProviderNome } from '../types';
import { registrarEvento } from './audit';
import { type CobrancaIniciada, iniciarCobranca } from './charge';
import type { Cliente } from './cliente';
import { dataBr } from './dates';
import { criarVenda, removerVenda } from './orders';
import { descreverParcela, planejarCobranca } from './plano-cobranca';

export interface CheckoutResposta {
  ok: true;
  vendaId: string;
  faturaNumero: string;
  parcelaId: string;
  status: 'pendente';
  valorTotalCentavos: number;
  valorHojeCentavos: number;
  descontoCentavos: number;
  provedor: string;
  redirectUrl?: string;
  pixEmv?: string;
  pixQrSvg?: string;
  linhaDigitavel?: string;
  boletoUrl?: string;
  vencimentoBr?: string;
}

export interface CompraInput {
  produtoId: string;
  metodo: Metodo;
  opcaoParcelas: string;
  cliente: Cliente;
  origem: string;
}

export interface PagarParcelaInput {
  parcelaId: string;
  metodo: Metodo;
  cliente: Cliente;
  origem: string;
}

function providerDoMetodo(env: Env, metodo: Metodo): ProviderNome {
  return metodo === 'cartao' ? provedorCartao(env) : 'Mercado Pago';
}

/** Cria venda, fatura e parcelas pendentes e inicia a cobrança da 1ª parcela no provedor. */
export async function iniciarCompra(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  input: CompraInput,
): Promise<CheckoutResposta> {
  const [produto] = await db
    .select()
    .from(produtos)
    .where(and(eq(produtos.id, input.produtoId), eq(produtos.lojistaId, lojista.id)))
    .limit(1);
  if (!produto) throw new RequestError('Produto não encontrado para esta loja.', 'produtoId', 404);
  if (produto.ciclo !== 'único') {
    throw new RequestError(
      'Produtos recorrentes são contratados em Produtos e planos.',
      'produtoId',
    );
  }

  const plano = planejarCobranca({
    metodo: input.metodo,
    precoCentavos: produto.precoCentavos,
    opcaoParcelas: input.opcaoParcelas,
    descontoPixPct: lojista.taxas.descontoPixPct,
  });
  const provider = providerDoMetodo(env, input.metodo);
  const venda = await criarVenda(db, {
    lojistaId: lojista.id,
    produtoId: produto.id,
    clienteNome: input.cliente.nome,
    itemNome: produto.nome,
    metodo: input.metodo,
    metodoLabel: plano.metodoLabel,
    provider,
    totalCentavos: plano.totalCentavos,
    parcelas: plano.parcelas,
    agora: new Date(),
  });
  const { vendaId, faturaNumero } = venda;
  const primeira = venda.parcelas[0];
  if (!primeira) throw new RequestError('Não foi possível montar as parcelas da compra.');
  try {
    const cobranca = await cobrar(db, env, {
      parcelaId: primeira.id,
      lojistaId: lojista.id,
      faturaNumero,
      descricao: descricaoCobranca(
        produto.nome,
        primeira.numero,
        primeira.total,
        primeira.valorCentavos,
      ),
      valorCentavos: primeira.valorCentavos,
      metodo: input.metodo,
      cliente: input.cliente,
      origem: input.origem,
    });
    await db
      .update(vendas)
      .set({ providerRef: cobranca.providerRef, provider: cobranca.provider })
      .where(eq(vendas.id, vendaId));
    await registrarEvento(db, {
      lojistaId: lojista.id,
      tipo: 'checkout',
      acao: 'Cobrança criada',
      alvo: `${faturaNumero} (${plano.metodoLabel})`,
      detalhes: { valorCentavos: plano.totalCentavos, provider: cobranca.provider },
    });
    return montarResposta({
      cobranca,
      vendaId,
      faturaNumero,
      parcelaId: primeira.id,
      valorTotalCentavos: plano.totalCentavos,
      valorHojeCentavos: primeira.valorCentavos,
      descontoCentavos: plano.descontoCentavos,
    });
  } catch (err) {
    // Nenhuma cobrança nasceu no provedor: remove o rascunho para não deixar fatura fantasma.
    await removerVenda(db, venda);
    throw err;
  }
}

/** Gera uma nova cobrança para uma parcela pendente ou vencida (pagamento do restante). */
export async function pagarParcela(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  input: PagarParcelaInput,
): Promise<CheckoutResposta> {
  const [parcela] = await db
    .select()
    .from(parcelas)
    .where(and(eq(parcelas.id, input.parcelaId), eq(parcelas.lojistaId, lojista.id)))
    .limit(1);
  if (!parcela) throw new RequestError('Parcela não encontrada para esta loja.', 'parcelaId', 404);
  if (parcela.status !== 'pendente' && parcela.status !== 'vencida') {
    throw new RequestError('Esta parcela não está em aberto.', 'parcelaId', 409);
  }
  const [fatura] = await db.select().from(faturas).where(eq(faturas.id, parcela.faturaId)).limit(1);
  if (!fatura) throw new RequestError('Fatura da parcela não encontrada.', 'parcelaId', 404);

  const cobranca = await cobrar(db, env, {
    parcelaId: parcela.id,
    lojistaId: lojista.id,
    faturaNumero: fatura.numero,
    descricao: descricaoCobranca(
      fatura.itemNome,
      parcela.numero,
      parcela.total,
      parcela.valorCentavos,
    ),
    valorCentavos: parcela.valorCentavos,
    metodo: input.metodo,
    cliente: input.cliente,
    origem: input.origem,
  });
  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'checkout',
    acao: 'Cobrança da parcela criada',
    alvo: `${fatura.numero} · ${parcela.numero}/${parcela.total}`,
    detalhes: { parcelaId: parcela.id, provider: cobranca.provider },
  });
  return montarResposta({
    cobranca,
    vendaId: parcela.vendaId,
    faturaNumero: fatura.numero,
    parcelaId: parcela.id,
    valorTotalCentavos: fatura.valorCentavos,
    valorHojeCentavos: parcela.valorCentavos,
    descontoCentavos: 0,
  });
}

function descricaoCobranca(nome: string, numero: number, total: number, valor: number): string {
  return total > 1 ? `${nome} — ${descreverParcela(valor, numero, total)}` : nome;
}

async function cobrar(
  db: AppDb,
  env: Env,
  pedido: Parameters<typeof iniciarCobranca>[1],
): Promise<CobrancaIniciada> {
  const cobranca = await iniciarCobranca(env, pedido);
  if (
    pedido.metodo === 'pix' &&
    !(cobranca.pixCopiaECola && validarPixEmv(cobranca.pixCopiaECola))
  ) {
    throw new ProviderError(
      'Mercado Pago não devolveu um Pix copia e cola válido.',
      'Mercado Pago',
    );
  }
  if (pedido.metodo === 'boleto' && !cobranca.boleto) {
    throw new ProviderError('Mercado Pago não devolveu o código do boleto.', 'Mercado Pago');
  }
  await db
    .update(parcelas)
    .set({
      metodo: pedido.metodo,
      provider: cobranca.provider,
      providerRef: cobranca.providerRef,
      providerPaymentRef: cobranca.providerPaymentRef ?? null,
      status: 'pendente',
    })
    .where(eq(parcelas.id, pedido.parcelaId));
  return cobranca;
}

function montarResposta(params: {
  cobranca: CobrancaIniciada;
  vendaId: string;
  faturaNumero: string;
  parcelaId: string;
  valorTotalCentavos: number;
  valorHojeCentavos: number;
  descontoCentavos: number;
}): CheckoutResposta {
  const { cobranca } = params;
  return {
    ok: true,
    vendaId: params.vendaId,
    faturaNumero: params.faturaNumero,
    parcelaId: params.parcelaId,
    status: 'pendente',
    valorTotalCentavos: params.valorTotalCentavos,
    valorHojeCentavos: params.valorHojeCentavos,
    descontoCentavos: params.descontoCentavos,
    provedor: cobranca.provider,
    redirectUrl: cobranca.redirectUrl,
    pixEmv: cobranca.pixCopiaECola,
    pixQrSvg: cobranca.pixCopiaECola ? gerarQrSvg(cobranca.pixCopiaECola) : undefined,
    linhaDigitavel: cobranca.boleto?.codigo,
    boletoUrl: cobranca.boleto?.url,
    vencimentoBr: cobranca.boleto?.vencimentoIso
      ? dataBr(new Date(cobranca.boleto.vencimentoIso))
      : undefined,
  };
}
