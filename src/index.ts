import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { DEMO_LOJISTA_ID, resolveLojista } from './auth';
import { getPaymentProvider } from './billing/provider';
import { getDb } from './db/client';
import {
  assinaturas,
  extratos,
  faturas,
  produtos,
  reembolsos,
  vendas,
  webhookEvents,
} from './db/schema';
import { authRoutes } from './routes/auth-routes';
import { billingRoutes } from './routes/billing-routes';
import { conciliacaoRoutes } from './routes/conciliacao-routes';
import { planosConfigRoutes } from './routes/planos-config-routes';
import { webhookRoutes } from './routes/webhook-routes';
import type { Env } from './types';
import {
  render404Page,
  renderCadastroPage,
  renderLoginPage,
  renderRecuperarPage,
  renderRedefinirPage,
} from './views/auth-pages';
import { renderCheckoutPage } from './views/checkout';
import { renderConciliacaoPage } from './views/conciliacao';
import { renderConfiguracoesPage } from './views/configuracoes';
import { renderDashboardPage } from './views/dashboard';
import { renderEstadosPage } from './views/estados';
import { renderFaturasPage } from './views/faturas';
import { renderLandingPage } from './views/landing';
import { renderPlanosPage } from './views/planos';
import { renderReembolsoPage } from './views/reembolso';
import { renderWebhooksPage } from './views/webhooks';

const app = new Hono<{ Bindings: Env }>();

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: 'fita',
    appEnv: c.env.APP_ENV ?? 'test',
    timestamp: new Date().toISOString(),
  }),
);

app.route('/', authRoutes);
app.route('/', billingRoutes);
app.route('/', planosConfigRoutes);
app.route('/', webhookRoutes);
app.route('/', conciliacaoRoutes);

app.get('/', async (c) => {
  const db = getDb(c.env.DB);
  const lista = await db
    .select()
    .from(vendas)
    .where(eq(vendas.lojistaId, DEMO_LOJISTA_ID))
    .orderBy(desc(vendas.criadoEm))
    .limit(10);
  const hoje = lista.filter((v) => v.horaLabel.startsWith('09/dez')).slice(0, 4);
  return c.html(renderLandingPage(hoje));
});

app.get('/login', (c) => c.html(renderLoginPage()));
app.get('/cadastro', (c) => c.html(renderCadastroPage()));
app.get('/recuperar', (c) => c.html(renderRecuperarPage()));
app.get('/redefinir', (c) => c.html(renderRedefinirPage(c.req.query('token') ?? '')));

app.get('/dashboard', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');

  const [vendasLista, reembLista] = await Promise.all([
    db.select().from(vendas).where(eq(vendas.lojistaId, loj.id)).orderBy(desc(vendas.criadoEm)),
    db.select().from(reembolsos).where(eq(reembolsos.lojistaId, loj.id)),
  ]);

  const seedIds = new Set(['vnd_9f31', 'vnd_9f30', 'vnd_9f2f', 'vnd_9f2e', 'vnd_9f2d', 'vnd_9f2c']);
  const extras = vendasLista.filter((v) => !seedIds.has(v.id) && v.status === 'aprovado');
  const extraVendasCentavos = extras.reduce((a, v) => a + v.valorCentavos, 0);
  const extraTaxasCentavos = extras.reduce((a, v) => a + v.taxaCentavos, 0);
  const reembolsosCentavos = reembLista.reduce((a, r) => a + r.valorCentavos, 0);

  return c.html(
    renderDashboardPage({
      lojista: loj,
      vendasRecentes: vendasLista.slice(0, 12),
      reembolsosQtd: reembLista.length,
      reembolsosCentavos,
      extraVendasCentavos,
      extraVendasQtd: extras.length,
      extraTaxasCentavos,
    }),
  );
});

app.get('/checkout', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const provider = getPaymentProvider(c.env);
  return c.html(
    renderCheckoutPage({
      lojista: loj,
      produtoNome: 'Kit Escritório Aurora',
      produtoDesc: 'Caderno A5 + canetas + organizador de mesa',
      precoCentavos: 14990,
      modoLabel: provider.modoLabel,
    }),
  );
});

app.get('/planos', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const [prods, subs] = await Promise.all([
    db.select().from(produtos).where(eq(produtos.lojistaId, loj.id)),
    db.select().from(assinaturas).where(eq(assinaturas.lojistaId, loj.id)),
  ]);
  return c.html(renderPlanosPage(loj, prods, subs));
});

app.get('/faturas', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const lista = await db
    .select()
    .from(faturas)
    .where(eq(faturas.lojistaId, loj.id))
    .orderBy(desc(faturas.criadoEm));
  return c.html(renderFaturasPage(loj, lista));
});

app.get('/reembolso', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const [fats, hist] = await Promise.all([
    db.select().from(faturas).where(eq(faturas.lojistaId, loj.id)).orderBy(desc(faturas.criadoEm)),
    db
      .select()
      .from(reembolsos)
      .where(eq(reembolsos.lojistaId, loj.id))
      .orderBy(desc(reembolsos.criadoEm)),
  ]);
  const elegiveis = fats.filter(
    (f) => f.status === 'paga' && f.valorCentavos > f.valorReembolsadoCentavos,
  );
  return c.html(renderReembolsoPage(loj, elegiveis, hist));
});

app.get('/conciliacao', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const linhas = await db.select().from(extratos).where(eq(extratos.lojistaId, loj.id));
  return c.html(renderConciliacaoPage(loj, linhas));
});

app.get('/webhooks', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  const evs = await db
    .select()
    .from(webhookEvents)
    .where(eq(webhookEvents.lojistaId, loj.id))
    .orderBy(desc(webhookEvents.criadoEm));
  return c.html(renderWebhooksPage(loj, evs, c.env.APP_URL ?? 'http://127.0.0.1:8788'));
});

app.get('/configuracoes', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  return c.html(renderConfiguracoesPage(loj, c.env.APP_URL ?? 'http://127.0.0.1:8788'));
});

app.get('/estados', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.redirect('/login');
  return c.html(renderEstadosPage(loj));
});

app.notFound((c) => c.html(render404Page(), 404));

export default app;
