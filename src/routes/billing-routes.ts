import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { checkRateLimit, resolveLojista } from '../auth';
import { executarCheckout } from '../billing/checkout-service';
import { ProductionGuardError } from '../billing/guard';
import { gerarReciboTexto } from '../billing/receipt';
import { emitirReembolso } from '../billing/refund-service';
import { gerarCsvFaturas } from '../conciliacao/service';
import { getDb } from '../db/client';
import { faturas } from '../db/schema';
import type { Env } from '../types';

export const billingRoutes = new Hono<{ Bindings: Env }>();

billingRoutes.post('/api/checkout', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const okRate = await checkRateLimit(db, `checkout:${ip}`, 40, 60_000);
  if (!okRate) return c.json({ ok: false, erro: 'Limite de tentativas excedido.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const metodoRaw = String(body.metodo ?? 'cartao');
  const metodo = metodoRaw === 'pix' || metodoRaw === 'boleto' ? metodoRaw : 'cartao';

  try {
    const res = await executarCheckout(db, c.env, loj, {
      metodo,
      produtoId: typeof body.produtoId === 'string' ? body.produtoId : undefined,
      itemNome: typeof body.itemNome === 'string' ? body.itemNome : undefined,
      valorCentavos: Number(body.valorCentavos ?? 14990),
      clienteNome: String(body.clienteNome ?? 'Mariana Lopes'),
      numeroCartao: typeof body.numeroCartao === 'string' ? body.numeroCartao : undefined,
      validade: typeof body.validade === 'string' ? body.validade : undefined,
      cvc: typeof body.cvc === 'string' ? body.cvc : undefined,
      parcelasOpcao: typeof body.parcelasOpcao === 'string' ? body.parcelasOpcao : '1',
      clientMode: typeof body.clientMode === 'string' ? body.clientMode : 'teste',
    });
    return c.json(res, res.ok ? 200 : res.recusado ? 402 : 400);
  } catch (err) {
    if (err instanceof ProductionGuardError) {
      return c.json({ ok: false, guardBlocked: true, erro: err.message }, 403);
    }
    throw err;
  }
});

billingRoutes.post('/api/reembolsos', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const res = await emitirReembolso(db, c.env, loj, {
      faturaNumero: String(body.faturaNumero ?? ''),
      tipo: body.tipo === 'parcial' ? 'parcial' : 'total',
      valorCentavos: Math.round(Number(body.valorCentavos ?? 0)),
      motivo: String(body.motivo ?? ''),
      motivoOutro: typeof body.motivoOutro === 'string' ? body.motivoOutro : undefined,
      clientMode: typeof body.clientMode === 'string' ? body.clientMode : 'teste',
    });
    return c.json(res, res.ok ? 200 : 400);
  } catch (err) {
    if (err instanceof ProductionGuardError) {
      return c.json({ ok: false, guardBlocked: true, erro: err.message }, 403);
    }
    throw err;
  }
});

billingRoutes.get('/api/faturas/:numero/recibo.txt', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.text('Não autorizado', 401);

  const numero = c.req.param('numero');
  const txt = await gerarReciboTexto(db, loj.id, numero, loj.nomeLoja);
  if (!txt) return c.text('Recibo não encontrado', 404);

  const safe = numero.replace(/[^A-Za-z0-9_-]+/g, '-');
  return new Response(txt, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'content-disposition': `attachment; filename="recibo-${safe}.txt"`,
    },
  });
});

billingRoutes.get('/api/faturas/export.csv', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.text('Não autorizado', 401);

  const lista = await db
    .select()
    .from(faturas)
    .where(eq(faturas.lojistaId, loj.id))
    .orderBy(desc(faturas.criadoEm));

  const csv = gerarCsvFaturas(lista);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="faturas-dezembro-2026.csv"',
    },
  });
});
