import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { DEMO_LOJISTA_ID, resolveLojista } from '../auth';
import {
  processarWebhookIdempotente,
  verifyMercadoPagoSignature,
  verifyStripeSignature,
} from '../billing/webhooks';
import { getDb } from '../db/client';
import { webhookEvents } from '../db/schema';
import type { Env } from '../types';

export const webhookRoutes = new Hono<{ Bindings: Env }>();

webhookRoutes.post('/webhooks/stripe', async (c) => {
  const rawBody = await c.req.text();
  const sig = c.req.header('stripe-signature') ?? '';
  const secret = (c.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_exemplo').trim();

  const valid = await verifyStripeSignature(rawBody, sig, secret);
  if (!valid) {
    return c.json({ ok: false, erro: 'Assinatura Stripe-Signature inválida ou expirada.' }, 400);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return c.json({ ok: false, erro: 'JSON inválido.' }, 400);
  }

  const eventId = String(parsed.id ?? '');
  const eventType = String(parsed.type ?? '');
  if (!eventId || !eventType) {
    return c.json({ ok: false, erro: 'Evento Stripe sem id ou type.' }, 400);
  }

  const db = getDb(c.env.DB);
  const res = await processarWebhookIdempotente(db, {
    lojistaId: DEMO_LOJISTA_ID,
    eventoExternoId: eventId,
    origem: 'Stripe',
    tipo: eventType,
    payload: parsed,
  });

  return c.json({ ok: true, ...res });
});

webhookRoutes.post('/webhooks/mercadopago', async (c) => {
  const rawBody = await c.req.text();
  const xSignature = c.req.header('x-signature') ?? '';
  const xRequestId = c.req.header('x-request-id') ?? '';
  const secret = (c.env.MP_WEBHOOK_SECRET ?? 'mp_whsec_exemplo').trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return c.json({ ok: false, erro: 'JSON inválido.' }, 400);
  }

  const data = (parsed.data ?? {}) as Record<string, unknown>;
  const dataId = String(data.id ?? c.req.query('data.id') ?? '');
  const valid = await verifyMercadoPagoSignature({
    xSignature,
    xRequestId,
    dataId,
    webhookSecret: secret,
  });
  if (!valid) {
    return c.json({ ok: false, erro: 'Assinatura x-signature do Mercado Pago inválida.' }, 400);
  }

  const eventId = String(parsed.id ?? dataId);
  const eventType = String(parsed.action ?? parsed.type ?? 'payment.updated');
  const db = getDb(c.env.DB);
  const res = await processarWebhookIdempotente(db, {
    lojistaId: DEMO_LOJISTA_ID,
    eventoExternoId: eventId,
    origem: 'Mercado Pago',
    tipo: eventType,
    payload: parsed,
  });

  return c.json({ ok: true, ...res });
});

webhookRoutes.post('/api/webhooks/:id/reenviar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const id = c.req.param('id');
  const rows = await db
    .select()
    .from(webhookEvents)
    .where(and(eq(webhookEvents.eventoExternoId, id), eq(webhookEvents.lojistaId, loj.id)))
    .limit(1);
  let ev = rows[0];
  if (!ev) {
    const byId = await db
      .select()
      .from(webhookEvents)
      .where(and(eq(webhookEvents.id, id), eq(webhookEvents.lojistaId, loj.id)))
      .limit(1);
    ev = byId[0];
  }
  if (!ev) return c.json({ ok: false, erro: 'Evento não encontrado.' }, 404);

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(ev.payloadJson) as Record<string, unknown>;
  } catch {
    payload = { id: ev.eventoExternoId, type: ev.tipo };
  }

  const res = await processarWebhookIdempotente(db, {
    lojistaId: loj.id,
    eventoExternoId: ev.eventoExternoId,
    origem: ev.origem === 'Mercado Pago' ? 'Mercado Pago' : 'Stripe',
    tipo: ev.tipo,
    payload,
  });

  return c.json({
    ok: true,
    eventoExternoId: ev.eventoExternoId,
    statusHttp: res.statusHttp,
    tentativas: res.tentativas,
    duplicado: res.duplicado,
    mensagem: `Evento ${ev.eventoExternoId} reenviado — resposta ${res.statusHttp} OK.`,
  });
});
