import { ConfigError } from './errors';
import type { Env } from './types';

export const STRIPE_API_PADRAO = 'https://api.stripe.com';
export const MP_API_PADRAO = 'https://api.mercadopago.com';

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  apiBase: string;
}

export interface MercadoPagoConfig {
  accessToken: string;
  webhookSecret: string;
  apiBase: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export type ProvedorCartao = 'Stripe' | 'Mercado Pago';

function valor(env: Env, nome: keyof Env): string {
  const v = env[nome];
  return typeof v === 'string' ? v.trim() : '';
}

function exigir(env: Env, integracao: string, nomes: Array<keyof Env>): void {
  const faltando = nomes.filter((n) => !valor(env, n)).map(String);
  if (faltando.length > 0) {
    throw new ConfigError(
      `${integracao} não está configurado: defina ${faltando.join(', ')} no ambiente do servidor.`,
      faltando,
    );
  }
}

export function stripeConfig(env: Env): StripeConfig {
  exigir(env, 'Stripe', ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']);
  const secretKey = valor(env, 'STRIPE_SECRET_KEY');
  if (!/^(sk|rk)_(test|live)_/.test(secretKey)) {
    throw new ConfigError(
      'STRIPE_SECRET_KEY inválida: use uma chave secreta ou restrita da Stripe (sk_… ou rk_…).',
      ['STRIPE_SECRET_KEY'],
    );
  }
  return {
    secretKey,
    webhookSecret: valor(env, 'STRIPE_WEBHOOK_SECRET'),
    apiBase: valor(env, 'STRIPE_API_BASE') || STRIPE_API_PADRAO,
  };
}

export function mercadoPagoConfig(env: Env): MercadoPagoConfig {
  exigir(env, 'Mercado Pago', ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET']);
  return {
    accessToken: valor(env, 'MP_ACCESS_TOKEN'),
    webhookSecret: valor(env, 'MP_WEBHOOK_SECRET'),
    apiBase: valor(env, 'MP_API_BASE') || MP_API_PADRAO,
  };
}

export function smtpConfig(env: Env): SmtpConfig {
  exigir(env, 'SMTP', ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']);
  const port = Number(valor(env, 'SMTP_PORT'));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new ConfigError('SMTP_PORT inválida: informe um número de porta entre 1 e 65535.', [
      'SMTP_PORT',
    ]);
  }
  return {
    host: valor(env, 'SMTP_HOST'),
    port,
    user: valor(env, 'SMTP_USER'),
    pass: valor(env, 'SMTP_PASS'),
    from: valor(env, 'SMTP_FROM'),
  };
}

export function provedorCartao(env: Env): ProvedorCartao {
  const v = valor(env, 'CARD_PROVIDER').toLowerCase();
  if (v === '' || v === 'stripe') return 'Stripe';
  if (v === 'mercadopago') return 'Mercado Pago';
  throw new ConfigError('CARD_PROVIDER inválido: use "stripe" ou "mercadopago".', [
    'CARD_PROVIDER',
  ]);
}

/** Origem pública usada em URLs de retorno: APP_URL quando definida, senão a origem da requisição. */
export function origemPublica(env: Env, requestUrl: string): string {
  const configurada = valor(env, 'APP_URL').replace(/\/+$/, '');
  return configurada || new URL(requestUrl).origin;
}

export interface StatusIntegracao {
  configurado: boolean;
  modo: 'teste' | 'producao' | null;
}

function status(fn: () => unknown, modo: () => StatusIntegracao['modo']): StatusIntegracao {
  try {
    fn();
    return { configurado: true, modo: modo() };
  } catch (err) {
    if (err instanceof ConfigError) return { configurado: false, modo: null };
    throw err;
  }
}

/** Resumo sem segredos: vai para /health e para a tela de configurações. */
export function statusIntegracoes(env: Env): {
  stripe: StatusIntegracao;
  mercadopago: StatusIntegracao;
  smtp: StatusIntegracao;
} {
  return {
    stripe: status(
      () => stripeConfig(env),
      () => (valor(env, 'STRIPE_SECRET_KEY').includes('_live_') ? 'producao' : 'teste'),
    ),
    mercadopago: status(
      () => mercadoPagoConfig(env),
      () => (valor(env, 'MP_ACCESS_TOKEN').startsWith('TEST-') ? 'teste' : 'producao'),
    ),
    smtp: status(
      () => smtpConfig(env),
      () => null,
    ),
  };
}

export interface EtiquetaAmbiente {
  rotulo: string;
  tom: 'ok' | 'warn' | 'bad';
}

/** Selo da barra lateral: reflete as chaves realmente configuradas, nunca um modo escolhido na tela. */
export function etiquetaAmbiente(env: Env): EtiquetaAmbiente {
  const { stripe, mercadopago } = statusIntegracoes(env);
  const configurados = [stripe, mercadopago].filter((s) => s.configurado);
  if (configurados.length === 0) return { rotulo: 'Sem provedor', tom: 'bad' };
  if (configurados.some((s) => s.modo === 'producao')) return { rotulo: 'Produção', tom: 'ok' };
  return { rotulo: 'Chaves de teste', tom: 'warn' };
}
