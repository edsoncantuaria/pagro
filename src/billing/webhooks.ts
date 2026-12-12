import { eq } from 'drizzle-orm';
import { createId, timingSafeEqual } from '../auth';
import type { AppDb } from '../db/client';
import { webhookEvents } from '../db/schema';
import { horaLabel } from './dates';

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Valida o cabeçalho `Stripe-Signature` (t=…,v1=…) contra o corpo bruto e a janela de tolerância. */
export async function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string,
  toleranceSeconds = 300,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;
  let timestamp = '';
  const signatures: string[] = [];

  for (const part of signatureHeader.split(',').map((p) => p.trim())) {
    const [k, v] = part.split('=');
    if (k === 't' && v) timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > toleranceSeconds) {
    return false;
  }
  const expected = await hmacSha256Hex(webhookSecret, `${timestamp}.${rawBody}`);
  return signatures.some((sig) => timingSafeEqual(sig, expected));
}

/** Valida `x-signature` do Mercado Pago: manifesto `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`. */
export async function verifyMercadoPagoSignature(params: {
  xSignature: string;
  xRequestId: string;
  dataId: string;
  webhookSecret: string;
}): Promise<boolean> {
  if (!params.xSignature || !params.webhookSecret || !params.dataId) return false;
  let ts = '';
  let v1 = '';
  for (const part of params.xSignature.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 'ts' && v) ts = v;
    if (k === 'v1' && v) v1 = v;
  }
  if (!ts || !v1) return false;
  const dataId = /^[A-Za-z0-9]+$/.test(params.dataId) ? params.dataId.toLowerCase() : params.dataId;
  const manifest = `id:${dataId};request-id:${params.xRequestId};ts:${ts};`;
  const expected = await hmacSha256Hex(params.webhookSecret, manifest);
  return timingSafeEqual(v1, expected);
}

export interface ProcessarWebhookResultado {
  duplicado: boolean;
  eventoId: string;
  statusHttp: 200 | 500;
  tentativas: number;
  efeitoAplicado: boolean;
}

/**
 * Registra o evento e aplica o efeito uma única vez.
 * Evento já entregue com 200 vira no-op; evento que falhou (500) é reprocessado e conta tentativa.
 */
export async function processarWebhookIdempotente(
  db: AppDb,
  params: {
    lojistaId: string;
    eventoExternoId: string;
    origem: 'Stripe' | 'Mercado Pago';
    tipo: string;
    payload: Record<string, unknown>;
    aplicar: () => Promise<void>;
  },
): Promise<ProcessarWebhookResultado> {
  const idempotencyKey = `${params.origem.toLowerCase()}:${params.eventoExternoId}`;
  const buscar = async () =>
    (
      await db
        .select()
        .from(webhookEvents)
        .where(eq(webhookEvents.idempotencyKey, idempotencyKey))
        .limit(1)
    )[0];

  let atual = await buscar();
  if (atual?.statusHttp === 200) {
    return {
      duplicado: true,
      eventoId: atual.id,
      statusHttp: 200,
      tentativas: atual.tentativas,
      efeitoAplicado: false,
    };
  }

  const agora = new Date();
  if (!atual) {
    await db
      .insert(webhookEvents)
      .values({
        id: createId('whk'),
        lojistaId: params.lojistaId,
        eventoExternoId: params.eventoExternoId,
        origem: params.origem,
        tipo: params.tipo,
        payloadJson: JSON.stringify(params.payload),
        statusHttp: 500,
        tentativas: 0,
        idempotencyKey,
        horaLabel: horaLabel(agora),
        processadoEm: null,
        criadoEm: agora.toISOString(),
      })
      .onConflictDoNothing();
    atual = await buscar();
  }
  if (!atual) throw new Error('Falha ao registrar o evento de webhook.');
  if (atual.statusHttp === 200) {
    return {
      duplicado: true,
      eventoId: atual.id,
      statusHttp: 200,
      tentativas: atual.tentativas,
      efeitoAplicado: false,
    };
  }

  const tentativas = atual.tentativas + 1;
  let statusHttp: 200 | 500 = 200;
  try {
    await params.aplicar();
  } catch (err) {
    statusHttp = 500;
    console.error(
      `[pagro] webhook ${idempotencyKey} falhou: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  await db
    .update(webhookEvents)
    .set({
      statusHttp,
      tentativas,
      horaLabel: horaLabel(agora),
      processadoEm: statusHttp === 200 ? agora.toISOString() : null,
    })
    .where(eq(webhookEvents.id, atual.id));

  return {
    duplicado: false,
    eventoId: atual.id,
    statusHttp,
    tentativas,
    efeitoAplicado: statusHttp === 200,
  };
}
