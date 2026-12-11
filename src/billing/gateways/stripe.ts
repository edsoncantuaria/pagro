import Stripe from 'stripe';
import { type StripeConfig, stripeConfig } from '../../config';
import { ProviderError } from '../../errors';
import type { Env } from '../../types';

export interface CheckoutCriado {
  sessionId: string;
  url: string;
}

export interface SessaoStripe {
  pago: boolean;
  expirada: boolean;
  paymentIntentId: string | null;
}

export interface CheckoutPagamentoInput {
  valorCentavos: number;
  descricao: string;
  email?: string;
  successUrl: string;
  cancelUrl: string;
  referencia: string;
  metadata: Record<string, string>;
}

export interface CheckoutAssinaturaInput {
  nome: string;
  precoCentavos: number;
  email?: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}

const LIMITE_LISTAGEM = 5000;

async function chamar<T>(operacao: () => Promise<T>): Promise<T> {
  try {
    return await operacao();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'falha desconhecida';
    throw new ProviderError(`Stripe: ${msg}`, 'Stripe');
  }
}

export class StripeGateway {
  private readonly client: Stripe;

  constructor(config: StripeConfig) {
    const base = new URL(config.apiBase);
    this.client = new Stripe(config.secretKey, {
      host: base.hostname,
      port: base.port || (base.protocol === 'https:' ? '443' : '80'),
      protocol: base.protocol === 'https:' ? 'https' : 'http',
      httpClient: Stripe.createFetchHttpClient(),
      maxNetworkRetries: 1,
    });
  }

  async criarCheckoutPagamento(input: CheckoutPagamentoInput): Promise<CheckoutCriado> {
    const sessao = await chamar(() =>
      this.client.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        client_reference_id: input.referencia,
        customer_email: input.email,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: input.metadata,
        payment_intent_data: { description: input.descricao, metadata: input.metadata },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'brl',
              unit_amount: input.valorCentavos,
              product_data: { name: input.descricao },
            },
          },
        ],
      }),
    );
    return { sessionId: sessao.id, url: urlDaSessao(sessao) };
  }

  async criarCheckoutAssinatura(input: CheckoutAssinaturaInput): Promise<CheckoutCriado> {
    const sessao = await chamar(() =>
      this.client.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        customer_email: input.email,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: input.metadata,
        subscription_data: { metadata: input.metadata },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'brl',
              unit_amount: input.precoCentavos,
              recurring: { interval: 'month' },
              product_data: { name: input.nome },
            },
          },
        ],
      }),
    );
    return { sessionId: sessao.id, url: urlDaSessao(sessao) };
  }

  async buscarSessao(sessionId: string): Promise<SessaoStripe> {
    const sessao = await chamar(() => this.client.checkout.sessions.retrieve(sessionId));
    const intent = sessao.payment_intent;
    return {
      pago: sessao.payment_status === 'paid',
      expirada: sessao.status === 'expired',
      paymentIntentId: typeof intent === 'string' ? intent : (intent?.id ?? null),
    };
  }

  async reembolsar(params: {
    paymentIntentId: string;
    valorCentavos: number;
    motivo: string;
    idempotencyKey: string;
  }): Promise<{ refundId: string }> {
    const refund = await chamar(() =>
      this.client.refunds.create(
        {
          payment_intent: params.paymentIntentId,
          amount: params.valorCentavos,
          metadata: { motivo: params.motivo.slice(0, 480) },
        },
        { idempotencyKey: params.idempotencyKey },
      ),
    );
    return { refundId: refund.id };
  }

  async cancelarNoFimDoCiclo(subscriptionId: string): Promise<void> {
    await chamar(() =>
      this.client.subscriptions.update(subscriptionId, { cancel_at_period_end: true }),
    );
  }

  async pausar(subscriptionId: string): Promise<void> {
    await chamar(() =>
      this.client.subscriptions.update(subscriptionId, { pause_collection: { behavior: 'void' } }),
    );
  }

  async reativar(subscriptionId: string): Promise<void> {
    await chamar(() =>
      this.client.subscriptions.update(subscriptionId, {
        cancel_at_period_end: false,
        pause_collection: '',
      }),
    );
  }

  async retentarCobranca(subscriptionId: string): Promise<void> {
    const sub = await chamar(() => this.client.subscriptions.retrieve(subscriptionId));
    const fatura = sub.latest_invoice;
    const faturaId = typeof fatura === 'string' ? fatura : fatura?.id;
    if (!faturaId) throw new ProviderError('Stripe: assinatura sem fatura para cobrar.', 'Stripe');
    await chamar(() => this.client.invoices.pay(faturaId));
  }

  /** Soma bruta (centavos) dos pagamentos com cartão confirmados no intervalo, em segundos Unix. */
  async somarRecebimentos(inicio: number, fim: number): Promise<number> {
    return chamar(async () => {
      let total = 0;
      let lidos = 0;
      const lista = this.client.paymentIntents.list({
        created: { gte: inicio, lte: fim },
        limit: 100,
      });
      for await (const pi of lista) {
        if (pi.status === 'succeeded') total += pi.amount_received;
        lidos += 1;
        if (lidos >= LIMITE_LISTAGEM) break;
      }
      return total;
    });
  }
}

function urlDaSessao(sessao: Stripe.Checkout.Session): string {
  if (!sessao.url) throw new ProviderError('Stripe: sessão de checkout sem URL.', 'Stripe');
  return sessao.url;
}

export function stripeGateway(env: Env): StripeGateway {
  return new StripeGateway(stripeConfig(env));
}
