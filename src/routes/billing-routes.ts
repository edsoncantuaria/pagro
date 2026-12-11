import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { checkRateLimit, resolveLojista } from '../auth';
import { iniciarCompra, pagarParcela } from '../billing/checkout-service';
import { lerCliente } from '../billing/cliente';
import { parcelaPorId } from '../billing/ledger';
import { gerarReciboTexto } from '../billing/receipt';
import { emitirReembolso } from '../billing/refund-service';
import { sincronizarParcela } from '../billing/sync';
import { origemPublica } from '../config';
import { gerarCsvFaturas } from '../conciliacao/service';
import { getDb } from '../db/client';
import { faturas } from '../db/schema';
import { RequestError } from '../errors';
import type { Metodo, AppEnv } from '../types';

export const billingRoutes = new Hono<AppEnv>();

function lerMetodo(valor: unknown): Metodo {
  if (valor === 'cartao' || valor === 'pix' || valor === 'boleto') return valor;
  throw new RequestError('Escolha cartão, Pix ou boleto.', 'metodo');
}

billingRoutes.post('/api/checkout', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  if (!(await checkRateLimit(db, `checkout:${ip}`, 40, 60_000))) {
    return c.json({ ok: false, erro: 'Limite de tentativas excedido.' }, 429);
  }

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const metodo = lerMetodo(body.metodo);
  const cliente = lerCliente(body, metodo);
  const origem = origemPublica(c.env, c.req.url);

  if (typeof body.parcelaId === 'string' && body.parcelaId) {
    return c.json(
      await pagarParcela(db, c.env, loj, { parcelaId: body.parcelaId, metodo, cliente, origem }),
    );
  }
  return c.json(
    await iniciarCompra(db, c.env, loj, {
      produtoId: typeof body.produtoId === 'string' ? body.produtoId : '',
      metodo,
      opcaoParcelas: typeof body.parcelasOpcao === 'string' ? body.parcelasOpcao : '1',
      cliente,
      origem,
    }),
  );
});

billingRoutes.get('/api/parcelas/:id/status', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);
  if (!(await checkRateLimit(db, `status:${loj.id}`, 60, 60_000))) {
    return c.json({ ok: false, erro: 'Muitas consultas. Aguarde um instante.' }, 429);
  }

  let parcela = await parcelaPorId(db, loj.id, c.req.param('id'));
  if (!parcela) return c.json({ ok: false, erro: 'Parcela não encontrada.' }, 404);
  if (parcela.status === 'pendente') {
    await sincronizarParcela(db, c.env, parcela);
    parcela = (await parcelaPorId(db, loj.id, parcela.id)) ?? parcela;
  }
  return c.json({ ok: true, status: parcela.status });
});

billingRoutes.post('/api/reembolsos', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const res = await emitirReembolso(db, c.env, loj, {
    faturaNumero: String(body.faturaNumero ?? ''),
    tipo: body.tipo === 'parcial' ? 'parcial' : 'total',
    valorCentavos: Math.round(Number(body.valorCentavos ?? 0)),
    motivo: String(body.motivo ?? ''),
    motivoOutro: typeof body.motivoOutro === 'string' ? body.motivoOutro : undefined,
  });
  return c.json(res);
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
  return new Response(gerarCsvFaturas(lista), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="faturas-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
