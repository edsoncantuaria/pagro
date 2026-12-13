import { and, asc, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { resolveLojista } from '../auth';
import { parcelaPorId } from '../billing/ledger';
import { sincronizarParcela } from '../billing/sync';
import { origemPublica, provedorCartao, statusIntegracoes } from '../config';
import { getDb } from '../db/client';
import { calcularEstatisticas } from '../dashboard/stats';
import {
  assinaturas,
  extratos,
  faturas,
  parcelas,
  produtos,
  reembolsos,
  webhookEvents,
} from '../db/schema';
import type { AppEnv } from '../types';
import { renderCheckoutPage } from '../views/checkout';
import { renderConciliacaoPage } from '../views/conciliacao';
import { renderConfiguracoesPage } from '../views/configuracoes';
import { renderDashboardPage } from '../views/dashboard';
import { renderFaturasPage } from '../views/faturas';
import { renderPlanosPage } from '../views/planos';
import { renderReembolsoPage } from '../views/reembolso';
import { renderWebhooksPage } from '../views/webhooks';

export const pageRoutes = new Hono<AppEnv>();

const PAGINAS_PROTEGIDAS = [
  '/dashboard',
  '/checkout',
  '/checkout/retorno',
  '/planos',
  '/faturas',
  '/reembolso',
  '/conciliacao',
  '/webhooks',
  '/configuracoes',
];

for (const caminho of PAGINAS_PROTEGIDAS) {
  pageRoutes.use(caminho, async (c, next) => {
    const loj = await resolveLojista(c, getDb(c.env.DB));
    if (!loj) return c.redirect('/login');
    c.set('loj', loj);
    return next();
  });
}

pageRoutes.get('/dashboard', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const [stats, prods, whs] = await Promise.all([
    calcularEstatisticas(db, loj.id),
    db.select({ id: produtos.id }).from(produtos).where(eq(produtos.lojistaId, loj.id)).limit(1),
    db
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(eq(webhookEvents.lojistaId, loj.id))
      .limit(1),
  ]);
  return c.html(
    renderDashboardPage({
      lojista: loj,
      stats,
      ativacao: {
        provedorConfigurado: loj.ambiente.tom !== 'bad',
        temProduto: prods.length > 0,
        temVenda: stats.vendasRecentes.length > 0 || stats.vendasQtd > 0,
        temWebhook: whs.length > 0,
      },
    }),
  );
});

pageRoutes.get('/checkout', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const parcelaId = c.req.query('parcela');
  if (parcelaId) {
    const parcela = await parcelaPorId(db, loj.id, parcelaId);
    const [fatura] = parcela
      ? await db.select().from(faturas).where(eq(faturas.id, parcela.faturaId)).limit(1)
      : [];
    if (parcela && fatura && parcela.status !== 'paga') {
      return c.html(
        renderCheckoutPage({ lojista: loj, modo: { tipo: 'parcela', parcela, fatura } }),
      );
    }
  }
  const unicos = await db
    .select()
    .from(produtos)
    .where(and(eq(produtos.lojistaId, loj.id), eq(produtos.ciclo, 'único')))
    .orderBy(asc(produtos.criadoEm));
  const produto = unicos.find((p) => p.slug === c.req.query('produto')) ?? unicos[0] ?? null;
  return c.html(renderCheckoutPage({ lojista: loj, modo: { tipo: 'produto', produto } }));
});

pageRoutes.get('/checkout/retorno', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const parcela = await parcelaPorId(db, loj.id, c.req.query('parcela') ?? '');
  if (parcela) await sincronizarParcela(db, c.env, parcela);
  return c.redirect('/faturas');
});

pageRoutes.get('/planos', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const [prods, subs] = await Promise.all([
    db
      .select()
      .from(produtos)
      .where(eq(produtos.lojistaId, loj.id))
      .orderBy(asc(produtos.criadoEm)),
    db.select().from(assinaturas).where(eq(assinaturas.lojistaId, loj.id)),
  ]);
  return c.html(renderPlanosPage(loj, prods, subs));
});

pageRoutes.get('/faturas', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const [lista, todasParcelas] = await Promise.all([
    db.select().from(faturas).where(eq(faturas.lojistaId, loj.id)).orderBy(desc(faturas.criadoEm)),
    db.select().from(parcelas).where(eq(parcelas.lojistaId, loj.id)),
  ]);
  return c.html(renderFaturasPage(loj, lista, todasParcelas));
});

pageRoutes.get('/reembolso', async (c) => {
  const loj = c.get('loj');
  const db = getDb(c.env.DB);
  const [fats, hist] = await Promise.all([
    db.select().from(faturas).where(eq(faturas.lojistaId, loj.id)).orderBy(desc(faturas.criadoEm)),
    db
      .select()
      .from(reembolsos)
      .where(eq(reembolsos.lojistaId, loj.id))
      .orderBy(desc(reembolsos.criadoEm)),
  ]);
  const elegiveis = fats.filter(
    (f) =>
      (f.status === 'paga' || f.status === 'parcial') &&
      f.valorPagoCentavos > f.valorReembolsadoCentavos,
  );
  // A base do estorno é o que foi efetivamente pago, não o total da fatura.
  const base = elegiveis.map((f) => ({ ...f, valorCentavos: f.valorPagoCentavos }));
  return c.html(renderReembolsoPage(loj, base, hist));
});

pageRoutes.get('/conciliacao', async (c) => {
  const loj = c.get('loj');
  const linhas = await getDb(c.env.DB)
    .select()
    .from(extratos)
    .where(eq(extratos.lojistaId, loj.id));
  return c.html(renderConciliacaoPage(loj, linhas));
});

pageRoutes.get('/webhooks', async (c) => {
  const loj = c.get('loj');
  const evs = await getDb(c.env.DB)
    .select()
    .from(webhookEvents)
    .where(eq(webhookEvents.lojistaId, loj.id))
    .orderBy(desc(webhookEvents.criadoEm));
  return c.html(renderWebhooksPage(loj, evs, origemPublica(c.env, c.req.url)));
});

pageRoutes.get('/configuracoes', (c) =>
  c.html(
    renderConfiguracoesPage(c.get('loj'), origemPublica(c.env, c.req.url), {
      integracoes: statusIntegracoes(c.env),
      provedorCartao: provedorCartao(c.env),
    }),
  ),
);
