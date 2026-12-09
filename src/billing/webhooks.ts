import { and, eq } from 'drizzle-orm';
import { createId, timingSafeEqual } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, vendas, webhookEvents } from '../db/schema';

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
  const manifest = `id:${params.dataId};request-id:${params.xRequestId};ts:${ts};`;
  const expected = await hmacSha256Hex(params.webhookSecret, manifest);
  return timingSafeEqual(v1, expected);
}

export interface ProcessarWebhookResultado {
  duplicado: boolean;
  eventoId: string;
  statusHttp: number;
  tentativas: number;
  efeitoAplicado: boolean;
}

export async function processarWebhookIdempotente(
  db: AppDb,
  params: {
    lojistaId: string;
    eventoExternoId: string;
    origem: 'Stripe' | 'Mercado Pago';
    tipo: string;
    payload: Record<string, unknown>;
    simularFalha?: boolean;
  },
): Promise<ProcessarWebhookResultado> {
  const idempotencyKey = `${params.origem.toLowerCase()}:${params.eventoExternoId}`;
  const existentes = await db
    .select()
    .from(webhookEvents)
    .where(eq(webhookEvents.idempotencyKey, idempotencyKey))
    .limit(1);

  const atual = existentes[0];
  if (atual && atual.statusHttp === 200) {
    return {
      duplicado: true,
      eventoId: atual.id,
      statusHttp: 200,
      tentativas: atual.tentativas,
      efeitoAplicado: false,
    };
  }

  const nowIso = new Date().toISOString();
  const statusHttp = params.simularFalha ? 500 : 200;

  if (atual) {
    const novasTentativas = atual.tentativas + 1;
    let payloadAtual = params.payload;
    if (statusHttp === 200) {
      const copy = { ...payloadAtual };
      delete copy.delivery_error;
      copy.redelivered = true;
      payloadAtual = copy;
      await aplicarEfeitoWebhook(db, params.lojistaId, params.tipo, payloadAtual);
    }
    await db
      .update(webhookEvents)
      .set({
        statusHttp,
        tentativas: novasTentativas,
        payloadJson: JSON.stringify(payloadAtual),
        processadoEm: statusHttp === 200 ? nowIso : null,
      })
      .where(and(eq(webhookEvents.id, atual.id), eq(webhookEvents.lojistaId, params.lojistaId)));
    return {
      duplicado: false,
      eventoId: atual.id,
      statusHttp,
      tentativas: novasTentativas,
      efeitoAplicado: statusHttp === 200,
    };
  }

  const id = createId('whk');
  if (statusHttp === 200) {
    await aplicarEfeitoWebhook(db, params.lojistaId, params.tipo, params.payload);
  }
  await db.insert(webhookEvents).values({
    id,
    lojistaId: params.lojistaId,
    eventoExternoId: params.eventoExternoId,
    origem: params.origem,
    tipo: params.tipo,
    payloadJson: JSON.stringify(params.payload),
    statusHttp,
    tentativas: 1,
    idempotencyKey,
    horaLabel: '09/dez · agora',
    processadoEm: statusHttp === 200 ? nowIso : null,
    criadoEm: nowIso,
  });

  return {
    duplicado: false,
    eventoId: id,
    statusHttp,
    tentativas: 1,
    efeitoAplicado: statusHttp === 200,
  };
}

async function aplicarEfeitoWebhook(
  db: AppDb,
  lojistaId: string,
  tipo: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const obj = (data.object ?? data) as Record<string, unknown>;
  const ref = String(obj.external_reference ?? obj.invoice ?? obj.number ?? '').trim();
  if (!ref) return;

  if (
    tipo === 'payment.updated' ||
    tipo === 'payment_intent.succeeded' ||
    tipo === 'invoice.paid'
  ) {
    const fatRows = await db
      .select()
      .from(faturas)
      .where(and(eq(faturas.lojistaId, lojistaId), eq(faturas.numero, ref)))
      .limit(1);
    const fat = fatRows[0];
    if (fat && fat.status !== 'paga' && fat.status !== 'reembolsada') {
      await db.update(faturas).set({ status: 'paga' }).where(eq(faturas.id, fat.id));
      await db.update(vendas).set({ status: 'aprovado' }).where(eq(vendas.id, fat.vendaId));
    }
  }
}
