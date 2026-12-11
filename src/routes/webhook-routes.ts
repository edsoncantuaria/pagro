import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { resolveLojista } from '../auth';
import { type OrigemWebhook, idPagamentoMp, resolverEvento } from '../billing/webhook-dispatch';
import {
  processarWebhookIdempotente,
  verifyMercadoPagoSignature,
  verifyStripeSignature,
} from '../billing/webhooks';
import { mercadoPagoConfig, stripeConfig } from '../config';
import { getDb } from '../db/client';
import { webhookEvents } from '../db/schema';
import type { AppEnv } from '../types';

export const webhookRoutes = new Hono<AppEnv>();

function jsonOuNulo(raw: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

webhookRoutes.post('/webhooks/stripe', async (c) => {
  const secret = stripeConfig(c.env).webhookSecret;
  const rawBody = await c.req.text();
  const assinatura = c.req.header('stripe-signature') ?? '';
  if (!(await verifyStripeSignature(rawBody, assinatura, secret))) {
    return c.json({ ok: false, erro: 'Assinatura Stripe-Signature inválida ou expirada.' }, 400);
  }

  const evento = jsonOuNulo(rawBody);
  const id = typeof evento?.id === 'string' ? evento.id : '';
  const tipo = typeof evento?.type === 'string' ? evento.type : '';
  if (!evento || !id || !tipo)
    return c.json({ ok: false, erro: 'Evento Stripe sem id ou type.' }, 400);

  const db = getDb(c.env.DB);
  const resolvido = await resolverEvento(db, c.env, 'Stripe', evento);
  if (!resolvido) return c.json({ ok: true, ignorado: true });

  const res = await processarWebhookIdempotente(db, {
    lojistaId: resolvido.lojistaId,
    eventoExternoId: id,
    origem: 'Stripe',
    tipo,
    payload: evento,
    aplicar: resolvido.aplicar,
  });
  return c.json({ ok: res.statusHttp === 200, ...res }, res.statusHttp);
});

webhookRoutes.post('/webhooks/mercadopago', async (c) => {
  const secret = mercadoPagoConfig(c.env).webhookSecret;
  const rawBody = await c.req.text();
  const payload = jsonOuNulo(rawBody) ?? {};
  const dataId = idPagamentoMp(payload, c.req.query('data.id'));
  const valido = await verifyMercadoPagoSignature({
    xSignature: c.req.header('x-signature') ?? '',
    xRequestId: c.req.header('x-request-id') ?? '',
    dataId,
    webhookSecret: secret,
  });
  if (!valido) {
    return c.json({ ok: false, erro: 'Assinatura x-signature do Mercado Pago inválida.' }, 400);
  }
  const topico = String(payload.type ?? c.req.query('type') ?? 'payment');
  if (topico !== 'payment') return c.json({ ok: true, ignorado: true });

  const db = getDb(c.env.DB);
  const resolvido = await resolverEvento(db, c.env, 'Mercado Pago', payload, dataId);
  if (!resolvido) return c.json({ ok: true, ignorado: true });

  const res = await processarWebhookIdempotente(db, {
    lojistaId: resolvido.lojistaId,
    eventoExternoId: String(payload.id ?? dataId),
    origem: 'Mercado Pago',
    tipo: String(payload.action ?? 'payment.updated'),
    payload,
    aplicar: resolvido.aplicar,
  });
  return c.json({ ok: res.statusHttp === 200, ...res }, res.statusHttp);
});

webhookRoutes.post('/api/webhooks/:id/reenviar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const id = c.req.param('id');
  const [ev] = await db
    .select()
    .from(webhookEvents)
    .where(and(eq(webhookEvents.eventoExternoId, id), eq(webhookEvents.lojistaId, loj.id)))
    .limit(1);
  if (!ev) return c.json({ ok: false, erro: 'Evento não encontrado.' }, 404);

  const payload = jsonOuNulo(ev.payloadJson) ?? {};
  const origem: OrigemWebhook = ev.origem === 'Mercado Pago' ? 'Mercado Pago' : 'Stripe';
  const resolvido = await resolverEvento(db, c.env, origem, payload);
  if (!resolvido || resolvido.lojistaId !== loj.id) {
    return c.json({ ok: false, erro: 'Este evento não tem efeito a reaplicar.' }, 409);
  }
  const res = await processarWebhookIdempotente(db, {
    lojistaId: loj.id,
    eventoExternoId: ev.eventoExternoId,
    origem,
    tipo: ev.tipo,
    payload,
    aplicar: resolvido.aplicar,
  });
  return c.json(
    {
      ok: res.statusHttp === 200,
      eventoExternoId: ev.eventoExternoId,
      statusHttp: res.statusHttp,
      tentativas: res.tentativas,
      duplicado: res.duplicado,
      mensagem:
        res.statusHttp === 200
          ? `Evento ${ev.eventoExternoId} reprocessado com sucesso.`
          : `Evento ${ev.eventoExternoId} falhou de novo; veja o log do servidor.`,
    },
    res.statusHttp === 200 ? 200 : 502,
  );
});
