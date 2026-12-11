import { provedorCartao } from '../config';
import type { Env, Metodo, ProviderNome } from '../types';
import type { Cliente } from './cliente';
import { mercadoPagoGateway } from './gateways/mercadopago';
import { stripeGateway } from './gateways/stripe';

const EXPIRA_PIX_MS = 30 * 60_000;
const EXPIRA_BOLETO_MS = 3 * 86_400_000;

export interface PedidoCobranca {
  parcelaId: string;
  valorCentavos: number;
  descricao: string;
  metodo: Metodo;
  cliente: Cliente;
  origem: string;
  faturaNumero: string;
  lojistaId: string;
}

export interface CobrancaIniciada {
  provider: ProviderNome;
  providerRef: string;
  /** Presente quando o provedor já devolve o id do pagamento (Pix e boleto). */
  providerPaymentRef?: string;
  redirectUrl?: string;
  pixCopiaECola?: string;
  boleto?: { codigo: string; url?: string; vencimentoIso?: string };
}

/** Cria a cobrança real no provedor escolhido pela configuração; nada é simulado. */
export async function iniciarCobranca(env: Env, pedido: PedidoCobranca): Promise<CobrancaIniciada> {
  const { origem, parcelaId } = pedido;
  const retornoUrl = `${origem}/checkout/retorno?parcela=${encodeURIComponent(parcelaId)}`;
  const cancelUrl = `${origem}/checkout?parcela=${encodeURIComponent(parcelaId)}`;
  const notificationUrl = `${origem}/webhooks/mercadopago`;

  if (pedido.metodo === 'cartao') {
    if (provedorCartao(env) === 'Stripe') {
      const sessao = await stripeGateway(env).criarCheckoutPagamento({
        valorCentavos: pedido.valorCentavos,
        descricao: pedido.descricao,
        email: pedido.cliente.email,
        successUrl: retornoUrl,
        cancelUrl,
        referencia: parcelaId,
        metadata: {
          parcela: parcelaId,
          fatura: pedido.faturaNumero,
          lojista: pedido.lojistaId,
        },
      });
      return { provider: 'Stripe', providerRef: sessao.sessionId, redirectUrl: sessao.url };
    }
    const preferencia = await mercadoPagoGateway(env).criarPreferenciaCartao({
      valorCentavos: pedido.valorCentavos,
      descricao: pedido.descricao,
      email: pedido.cliente.email,
      referencia: parcelaId,
      notificationUrl,
      retornoUrl,
    });
    return { provider: 'Mercado Pago', providerRef: preferencia.id, redirectUrl: preferencia.url };
  }

  const expira = Date.now() + (pedido.metodo === 'pix' ? EXPIRA_PIX_MS : EXPIRA_BOLETO_MS);
  const pagamento = await mercadoPagoGateway(env).criarPagamento({
    metodo: pedido.metodo,
    valorCentavos: pedido.valorCentavos,
    descricao: pedido.descricao,
    referencia: parcelaId,
    notificationUrl,
    expiraEm: new Date(expira),
    pagador: {
      email: pedido.cliente.email,
      nome: pedido.cliente.nome,
      cpf: pedido.cliente.cpf,
      endereco: pedido.cliente.endereco,
    },
  });
  return {
    provider: 'Mercado Pago',
    providerRef: pagamento.id,
    providerPaymentRef: pagamento.id,
    pixCopiaECola: pagamento.pixCopiaECola,
    boleto: pagamento.boletoCodigo
      ? {
          codigo: pagamento.boletoCodigo,
          url: pagamento.boletoUrl,
          vencimentoIso: pagamento.vencimentoIso,
        }
      : undefined,
  };
}
