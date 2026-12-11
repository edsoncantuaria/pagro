export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL?: string;
  CARD_PROVIDER?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_API_BASE?: string;
  MP_ACCESS_TOKEN?: string;
  MP_WEBHOOK_SECRET?: string;
  MP_API_BASE?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
}

export interface TaxasConfig {
  cartaoPct: number;
  cartaoFixaCentavos: number;
  pixPct: number;
  boletoPct: number;
  descontoPixPct: number;
}

export interface LojistaContext {
  id: string;
  nomeLoja: string;
  email: string;
  taxas: TaxasConfig;
  ambiente: { rotulo: string; tom: 'ok' | 'warn' | 'bad' };
}

export type Metodo = 'cartao' | 'pix' | 'boleto';
export type ProviderNome = 'Stripe' | 'Mercado Pago';

/** Tipo único do Hono: bindings do Worker e o lojista autenticado nas páginas protegidas. */
export type AppEnv = { Bindings: Env; Variables: { loj: LojistaContext } };
