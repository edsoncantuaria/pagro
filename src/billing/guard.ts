import type { AppDb } from '../db/client';
import type { Env } from '../types';
import { registrarEvento } from './audit';

export class ProductionGuardError extends Error {
  readonly code = 'FITA-GUARD-PROD';
  constructor(message: string) {
    super(message);
    this.name = 'ProductionGuardError';
  }
}

export interface AmbienteBilling {
  stripeMode: 'live-test-api' | 'simulator';
  mercadoPagoMode: 'live-sandbox-api' | 'simulator';
  appEnv: 'test';
}

export function assertTestModeBilling(
  env: Pick<Env, 'APP_ENV' | 'STRIPE_MODE' | 'MP_MODE' | 'STRIPE_SECRET_KEY' | 'MP_ACCESS_TOKEN'>,
  clientMode?: string,
): AmbienteBilling {
  const appEnv = (env.APP_ENV ?? '').trim().toLowerCase();
  const stripeEnvMode = (env.STRIPE_MODE ?? 'test').trim().toLowerCase();
  const mpEnvMode = (env.MP_MODE ?? 'test').trim().toLowerCase();
  const reqMode = (clientMode ?? 'teste').trim().toLowerCase();

  if (appEnv !== 'test') {
    throw new ProductionGuardError(
      'Guard de produção ativo: cobranças e reembolsos só são permitidos com APP_ENV=test explícito.',
    );
  }
  if (stripeEnvMode === 'production' || mpEnvMode === 'production' || reqMode === 'producao') {
    throw new ProductionGuardError(
      'Guard de produção ativo: nenhuma cobrança real é processada neste ambiente. Volte para o modo teste.',
    );
  }

  const stripeKey = (env.STRIPE_SECRET_KEY ?? '').trim();
  const mpToken = (env.MP_ACCESS_TOKEN ?? '').trim();

  if (stripeKey && !stripeKey.includes('exemplo')) {
    if (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('rk_live_')) {
      throw new ProductionGuardError(
        'Chave Stripe de produção (sk_live_/rk_live_) bloqueada pelo guard da Fita.',
      );
    }
    if (!stripeKey.startsWith('sk_test_') && !stripeKey.startsWith('rk_test_')) {
      throw new ProductionGuardError(
        'Chave Stripe inválida: utilize apenas chave de teste iniciando com sk_test_.',
      );
    }
  }

  if (mpToken && !mpToken.includes('exemplo')) {
    if (mpToken.startsWith('APP_USR-')) {
      throw new ProductionGuardError(
        'Token Mercado Pago de produção (APP_USR-) bloqueado pelo guard da Fita.',
      );
    }
    if (!mpToken.startsWith('TEST-')) {
      throw new ProductionGuardError(
        'Token Mercado Pago inválido: utilize apenas credencial sandbox iniciando com TEST-.',
      );
    }
  }

  const hasRealTestStripe = Boolean(stripeKey) && !stripeKey.includes('exemplo');
  const hasRealTestMp = Boolean(mpToken) && !mpToken.includes('exemplo');

  return {
    stripeMode: hasRealTestStripe ? 'live-test-api' : 'simulator',
    mercadoPagoMode: hasRealTestMp ? 'live-sandbox-api' : 'simulator',
    appEnv: 'test',
  };
}

export async function enforceTestGuard(
  db: AppDb,
  env: Env,
  lojistaId: string,
  acao: string,
  clientMode?: string,
): Promise<AmbienteBilling> {
  try {
    return assertTestModeBilling(env, clientMode);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Bloqueado pelo guard de produção.';
    await registrarEvento(db, {
      lojistaId,
      tipo: 'guard',
      acao: `Bloqueio de produção: ${acao}`,
      alvo: clientMode ?? env.APP_ENV ?? 'desconhecido',
      detalhes: { motivo: msg },
    });
    throw err;
  }
}
