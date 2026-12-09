export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL?: string;
  APP_ENV?: string;
  STRIPE_MODE?: string;
  MP_MODE?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  MP_ACCESS_TOKEN?: string;
  MP_WEBHOOK_SECRET?: string;
}

export interface TaxasConfig {
  cartaoPct: number;
  cartaoFixaCentavos: number;
  pixPct: number;
  boletoPct: number;
  descontoPixPct: number;
}

export interface ChaveExemplo {
  id: 'stripe-pk' | 'stripe-sk' | 'mp-token';
  nome: string;
  masked: string;
  full: string;
  ver: number;
}

export interface LojistaContext {
  id: string;
  nomeLoja: string;
  email: string;
  planoId: string;
  assinaturaStatus: string;
  proximaCobranca: string;
  cartaoResumo: string;
  taxas: TaxasConfig;
  chaves: ChaveExemplo[];
  isDemo: boolean;
  authenticated: boolean;
}
