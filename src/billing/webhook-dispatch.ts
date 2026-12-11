import type { AppDb } from '../db/client';
import type { Env } from '../types';
import { type EventoStripe, resolverEventoStripe } from './webhook-stripe';
import { type EventoResolvido, resolverEventoMercadoPago } from './webhook-mp';

export type OrigemWebhook = 'Stripe' | 'Mercado Pago';

/** Id do pagamento numa notificação do Mercado Pago (corpo JSON; a query `data.id` tem prioridade). */
export function idPagamentoMp(payload: Record<string, unknown>, query?: string): string {
  const data = payload.data as { id?: unknown } | undefined;
  return query || (data?.id !== undefined ? String(data.id) : '');
}

export async function resolverEvento(
  db: AppDb,
  env: Env,
  origem: OrigemWebhook,
  payload: Record<string, unknown>,
  dataIdQuery?: string,
): Promise<EventoResolvido | null> {
  if (origem === 'Stripe') return resolverEventoStripe(db, payload as unknown as EventoStripe);
  const paymentId = idPagamentoMp(payload, dataIdQuery);
  return paymentId ? resolverEventoMercadoPago(db, env, paymentId) : null;
}
