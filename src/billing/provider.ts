import Stripe from 'stripe';
import { createId } from '../auth';
import type { Env } from '../types';

export interface CriarPagamentoInput {
  valorCentavos: number;
  metodo: 'cartao' | 'pix' | 'boleto';
  descricao: string;
  clienteNome: string;
  numeroCartao?: string;
  parcelas?: number;
}

export interface CriarPagamentoResultado {
  aprovado: boolean;
  recusado?: boolean;
  pendente?: boolean;
  providerRef: string;
  modoLabel: string;
  mensagemErro?: string;
}

export interface ReembolsoInput {
  providerRef: string;
  valorCentavos: number;
  motivo: string;
  metodo: 'cartao' | 'pix' | 'boleto';
}

export interface ReembolsoResultado {
  ok: boolean;
  reembolsoRef: string;
  modoLabel: string;
}

export interface AssinaturaInput {
  planoNome: string;
  clienteNome: string;
  precoCentavos: number;
}

export interface AssinaturaResultado {
  ok: boolean;
  assinaturaRef: string;
  modoLabel: string;
}

export interface PaymentProvider {
  readonly nome: string;
  readonly modoLabel: string;
  criarPagamento(input: CriarPagamentoInput): Promise<CriarPagamentoResultado>;
  reembolsar(input: ReembolsoInput): Promise<ReembolsoResultado>;
  criarAssinatura(input: AssinaturaInput): Promise<AssinaturaResultado>;
  cancelarAssinatura(assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }>;
  pausarAssinatura(assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }>;
}

export class SimuladorProvider implements PaymentProvider {
  readonly nome = 'Simulador';
  readonly modoLabel = 'MODO TESTE / SIMULAÇÃO';

  async criarPagamento(input: CriarPagamentoInput): Promise<CriarPagamentoResultado> {
    const digits = (input.numeroCartao ?? '').replace(/\D/g, '');
    if (input.metodo === 'cartao' && digits === '4000000000000002') {
      return {
        aprovado: false,
        recusado: true,
        providerRef: createId('pi_declined'),
        modoLabel: this.modoLabel,
        mensagemErro:
          'O cartão 4000 0000 0000 0002 é recusado de propósito nos testes da Stripe. Troque o número por 4242 4242 4242 4242 e tente de novo — nada foi cobrado.',
      };
    }
    if (input.metodo === 'boleto') {
      return {
        aprovado: false,
        pendente: true,
        providerRef: createId('mp_bol'),
        modoLabel: this.modoLabel,
      };
    }
    const prefix = input.metodo === 'pix' ? 'mp_pix' : 'pi_sim';
    return {
      aprovado: true,
      providerRef: createId(prefix),
      modoLabel: this.modoLabel,
    };
  }

  async reembolsar(input: ReembolsoInput): Promise<ReembolsoResultado> {
    const prefix = input.metodo === 'pix' ? 'mp_ref' : 're_sim';
    return {
      ok: true,
      reembolsoRef: createId(prefix),
      modoLabel: this.modoLabel,
    };
  }

  async criarAssinatura(_input: AssinaturaInput): Promise<AssinaturaResultado> {
    return {
      ok: true,
      assinaturaRef: createId('sub_sim'),
      modoLabel: this.modoLabel,
    };
  }

  async cancelarAssinatura(_assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }> {
    return { ok: true, modoLabel: this.modoLabel };
  }

  async pausarAssinatura(_assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }> {
    return { ok: true, modoLabel: this.modoLabel };
  }
}

export class StripeProvider implements PaymentProvider {
  readonly nome = 'Stripe';
  readonly modoLabel = 'STRIPE API (MODO TESTE)';
  private readonly client: Stripe;

  constructor(secretKey: string) {
    this.client = new Stripe(secretKey, {
      httpClient: Stripe.createFetchHttpClient(),
    });
  }

  async criarPagamento(input: CriarPagamentoInput): Promise<CriarPagamentoResultado> {
    const digits = (input.numeroCartao ?? '').replace(/\D/g, '');
    if (digits === '4000000000000002') {
      return {
        aprovado: false,
        recusado: true,
        providerRef: createId('pi_declined'),
        modoLabel: this.modoLabel,
        mensagemErro: 'Cartão de teste recusado (4000 0000 0000 0002). Nada foi cobrado.',
      };
    }
    const intent = await this.client.paymentIntents.create({
      amount: input.valorCentavos,
      currency: 'brl',
      description: input.descricao,
      payment_method_types: ['card'],
      metadata: { cliente: input.clienteNome, modo: 'test' },
    });
    return {
      aprovado: true,
      providerRef: intent.id,
      modoLabel: this.modoLabel,
    };
  }

  async reembolsar(input: ReembolsoInput): Promise<ReembolsoResultado> {
    if (input.providerRef.startsWith('pi_') && !input.providerRef.startsWith('pi_sim')) {
      const ref = await this.client.refunds.create({
        payment_intent: input.providerRef,
        amount: input.valorCentavos,
        metadata: { motivo: input.motivo },
      });
      return { ok: true, reembolsoRef: ref.id, modoLabel: this.modoLabel };
    }
    return { ok: true, reembolsoRef: createId('re_test'), modoLabel: this.modoLabel };
  }

  async criarAssinatura(_input: AssinaturaInput): Promise<AssinaturaResultado> {
    return { ok: true, assinaturaRef: createId('sub_test'), modoLabel: this.modoLabel };
  }

  async cancelarAssinatura(assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }> {
    if (assinaturaRef.startsWith('sub_') && !assinaturaRef.startsWith('sub_sim')) {
      await this.client.subscriptions.update(assinaturaRef, { cancel_at_period_end: true });
    }
    return { ok: true, modoLabel: this.modoLabel };
  }

  async pausarAssinatura(assinaturaRef: string): Promise<{ ok: boolean; modoLabel: string }> {
    if (assinaturaRef.startsWith('sub_') && !assinaturaRef.startsWith('sub_sim')) {
      await this.client.subscriptions.update(assinaturaRef, {
        pause_collection: { behavior: 'keep_as_draft' },
      });
    }
    return { ok: true, modoLabel: this.modoLabel };
  }
}

export function getPaymentProvider(env: Pick<Env, 'STRIPE_SECRET_KEY'>): PaymentProvider {
  const key = (env.STRIPE_SECRET_KEY ?? '').trim();
  if (key && key.startsWith('sk_test_') && !key.includes('exemplo')) {
    return new StripeProvider(key);
  }
  return new SimuladorProvider();
}
