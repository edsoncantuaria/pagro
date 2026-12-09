import { eq } from 'drizzle-orm';
import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, parcelas, vendas } from '../db/schema';
import { gerarBoleto, gerarPixEmv, gerarQrSvg } from '../mp/pix-boleto';
import type { Env, LojistaContext } from '../types';
import { registrarEvento } from './audit';
import { enforceTestGuard } from './guard';
import {
  calcularDescontoPix,
  calcularParcelas,
  calcularTaxaCentavos,
  somarDiasDataBr,
  validarCartao,
} from './money';
import { getPaymentProvider } from './provider';
import { processarWebhookIdempotente } from './webhooks';

export interface CheckoutRequest {
  metodo: 'cartao' | 'pix' | 'boleto';
  produtoId?: string;
  itemNome?: string;
  valorCentavos: number;
  clienteNome: string;
  numeroCartao?: string;
  validade?: string;
  cvc?: string;
  parcelasOpcao?: string;
  clientMode?: string;
}

export interface CheckoutResponse {
  ok: boolean;
  recusado?: boolean;
  erro?: string;
  campo?: string;
  vendaId?: string;
  faturaNumero?: string;
  status?: string;
  valorCobradoCentavos?: number;
  valorHojeCentavos?: number;
  descontoCentavos?: number;
  taxaCentavos?: number;
  provedor?: string;
  modoLabel?: string;
  pixEmv?: string;
  pixQrSvg?: string;
  linhaDigitavel?: string;
  vencimentoBr?: string;
  parcelasResumo?: string;
}

export async function executarCheckout(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  req: CheckoutRequest,
): Promise<CheckoutResponse> {
  await enforceTestGuard(db, env, lojista.id, 'esta compra', req.clientMode);

  if (!Number.isInteger(req.valorCentavos) || req.valorCentavos <= 0) {
    return { ok: false, erro: 'Valor inválido para cobrança.' };
  }

  const cliente = req.clienteNome.trim() || 'Mariana Lopes';
  const itemNome = req.itemNome?.trim() || 'Kit Escritório Aurora';
  const produtoId = req.produtoId || 'prd_kit';

  let valorTotalCentavos = req.valorCentavos;
  let descontoCentavos = 0;
  let parcelasModo: 'avista' | 'parcelado' | 'metade' = 'avista';
  let parcelasQtd = 1;
  let metodoLabel = 'Cartão';

  if (req.metodo === 'cartao') {
    const errCartao = validarCartao({
      numero: req.numeroCartao ?? '',
      validade: req.validade ?? '',
      cvc: req.cvc ?? '',
      nome: cliente,
    });
    if (errCartao) {
      return { ok: false, erro: errCartao, campo: 'card-num' };
    }
    const op = req.parcelasOpcao ?? '1';
    if (op === 'metade') {
      parcelasModo = 'metade';
      parcelasQtd = 2;
      metodoLabel = 'Cartão · 50%+50%';
    } else {
      const n = Number(op);
      if (Number.isInteger(n) && n >= 2 && n <= 12) {
        parcelasModo = 'parcelado';
        parcelasQtd = n;
        metodoLabel = `Cartão · ${n}×`;
      } else {
        metodoLabel = 'Cartão';
      }
    }
  } else if (req.metodo === 'pix') {
    const pixCalc = calcularDescontoPix(req.valorCentavos, lojista.taxas.descontoPixPct);
    descontoCentavos = pixCalc.descontoCentavos;
    valorTotalCentavos = pixCalc.totalCentavos;
    metodoLabel = 'Pix';
  } else {
    metodoLabel = 'Boleto';
  }

  const provider = getPaymentProvider(env);
  const result = await provider.criarPagamento({
    valorCentavos: valorTotalCentavos,
    metodo: req.metodo,
    descricao: itemNome,
    clienteNome: cliente,
    numeroCartao: req.numeroCartao,
    parcelas: parcelasQtd,
  });

  if (result.recusado) {
    await registrarEvento(db, {
      lojistaId: lojista.id,
      tipo: 'checkout',
      acao: 'Pagamento recusado',
      alvo: itemNome,
      detalhes: { metodo: req.metodo, providerRef: result.providerRef },
    });
    return {
      ok: false,
      recusado: true,
      erro: result.mensagemErro ?? 'Pagamento recusado pelo emissor de teste.',
    };
  }

  const taxaCentavos = calcularTaxaCentavos(req.metodo, valorTotalCentavos, lojista.taxas);
  const now = new Date();
  const nowIso = now.toISOString();
  const vendaId = `vnd_${createId('v').slice(-4)}`;
  const existingFaturas = await db
    .select({ id: faturas.id })
    .from(faturas)
    .where(eq(faturas.lojistaId, lojista.id));
  const seq = 1201 + existingFaturas.length;
  const faturaNumero = `INV-2026-${seq}`;
  const faturaId = createId('fat');

  const statusVenda = req.metodo === 'boleto' ? 'pendente' : 'aprovado';
  const statusFatura = req.metodo === 'boleto' ? 'pendente' : 'paga';
  const provNome = req.metodo === 'cartao' ? 'Stripe' : 'Mercado Pago';

  await db.insert(vendas).values({
    id: vendaId,
    lojistaId: lojista.id,
    produtoId,
    clienteNome: cliente,
    itemNome,
    valorCentavos: valorTotalCentavos,
    taxaCentavos,
    metodo: req.metodo,
    metodoLabel,
    status: statusVenda,
    parcelas: parcelasQtd,
    provider: provNome,
    providerRef: result.providerRef,
    horaLabel: '09/dez · agora',
    criadoEm: nowIso,
  });

  const boleto =
    req.metodo === 'boleto'
      ? gerarBoleto({ valorCentavos: valorTotalCentavos, nossoNumero: String(seq) })
      : null;

  await db.insert(faturas).values({
    id: faturaId,
    lojistaId: lojista.id,
    numero: faturaNumero,
    vendaId,
    clienteNome: cliente,
    itemNome: parcelasQtd > 1 ? `${itemNome} · ${parcelasQtd}×` : itemNome,
    metodoLabel,
    valorCentavos: valorTotalCentavos,
    valorReembolsadoCentavos: 0,
    status: statusFatura,
    vencimento: boleto ? boleto.vencimentoBr : '09/12/2026',
    dataLabel: '09/dez',
    criadoEm: nowIso,
  });

  const planoParcelas =
    req.metodo === 'cartao'
      ? calcularParcelas(valorTotalCentavos, parcelasModo, parcelasQtd)
      : [
          {
            numero: 1,
            total: 1,
            valorCentavos: valorTotalCentavos,
            pagaAgora: req.metodo !== 'boleto',
            diasVencimento: req.metodo === 'boleto' ? 3 : 0,
          },
        ];

  for (const p of planoParcelas) {
    await db.insert(parcelas).values({
      id: createId('prc'),
      lojistaId: lojista.id,
      vendaId,
      faturaId,
      numero: p.numero,
      total: p.total,
      valorCentavos: p.valorCentavos,
      vencimento: somarDiasDataBr(now, p.diasVencimento),
      status: p.pagaAgora ? 'paga' : 'pendente',
      pagoEm: p.pagaAgora ? nowIso : null,
    });
  }

  let pixEmv: string | undefined;
  let pixQrSvg: string | undefined;
  if (req.metodo === 'pix') {
    pixEmv = gerarPixEmv({
      chave: 'fita-demo-pix-exemplo@papelaria-aurora.exemplo',
      nomeRecebedor: lojista.nomeLoja,
      cidade: 'SAO PAULO',
      valorCentavos: valorTotalCentavos,
      txid: `FITA${seq}`,
    });
    pixQrSvg = gerarQrSvg(pixEmv);
    await processarWebhookIdempotente(db, {
      lojistaId: lojista.id,
      eventoExternoId: createId('evt'),
      origem: 'Mercado Pago',
      tipo: 'payment.updated',
      payload: {
        action: 'payment.updated',
        live_mode: false,
        data: {
          id: result.providerRef,
          payment_method_id: 'pix',
          transaction_amount: valorTotalCentavos / 100,
          status: 'approved',
          external_reference: faturaNumero,
        },
      },
    });
  } else if (req.metodo === 'cartao') {
    await processarWebhookIdempotente(db, {
      lojistaId: lojista.id,
      eventoExternoId: createId('evt'),
      origem: 'Stripe',
      tipo: 'payment_intent.succeeded',
      payload: {
        type: 'payment_intent.succeeded',
        livemode: false,
        data: {
          object: {
            id: result.providerRef,
            amount: valorTotalCentavos,
            currency: 'brl',
            status: 'succeeded',
            number: faturaNumero,
          },
        },
      },
    });
  }

  const valorHojeCentavos = planoParcelas[0]?.valorCentavos ?? valorTotalCentavos;

  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'checkout',
    acao: req.metodo === 'boleto' ? 'Boleto gerado' : 'Pagamento aprovado',
    alvo: `${faturaNumero} (${metodoLabel})`,
    detalhes: { valorCentavos: valorTotalCentavos, modo: result.modoLabel },
  });

  return {
    ok: true,
    vendaId,
    faturaNumero,
    status: statusVenda,
    valorCobradoCentavos: valorTotalCentavos,
    valorHojeCentavos,
    descontoCentavos,
    taxaCentavos,
    provedor: `${provNome} · ${req.metodo === 'cartao' ? 'Cartão' : req.metodo === 'pix' ? 'Pix' : 'Boleto'}`,
    modoLabel: result.modoLabel,
    pixEmv,
    pixQrSvg,
    linhaDigitavel: boleto?.linhaDigitavel,
    vencimentoBr: boleto?.vencimentoBr,
  };
}
