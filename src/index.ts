import { Hono } from 'hono';
import { statusIntegracoes } from './config';
import { ConfigError, ProviderError, RequestError } from './errors';
import { authRoutes } from './routes/auth-routes';
import { billingRoutes } from './routes/billing-routes';
import { conciliacaoRoutes } from './routes/conciliacao-routes';
import { pageRoutes } from './routes/page-routes';
import { planosConfigRoutes } from './routes/planos-config-routes';
import { webhookRoutes } from './routes/webhook-routes';
import type { AppEnv } from './types';
import {
  render404Page,
  renderCadastroPage,
  renderLoginPage,
  renderRecuperarPage,
  renderRedefinirPage,
} from './views/auth-pages';
import { renderLandingPage } from './views/landing';

const app = new Hono<AppEnv>();

app.get('/health', (c) =>
  c.json({
    ok: true,
    service: 'pagro',
    integracoes: statusIntegracoes(c.env),
    timestamp: new Date().toISOString(),
  }),
);

app.route('/', authRoutes);
app.route('/', billingRoutes);
app.route('/', planosConfigRoutes);
app.route('/', webhookRoutes);
app.route('/', conciliacaoRoutes);
app.route('/', pageRoutes);

app.get('/', (c) => c.html(renderLandingPage()));
app.get('/login', (c) => c.html(renderLoginPage()));
app.get('/cadastro', (c) => c.html(renderCadastroPage()));
app.get('/recuperar', (c) => c.html(renderRecuperarPage()));
app.get('/redefinir', (c) => c.html(renderRedefinirPage(c.req.query('token') ?? '')));

app.notFound((c) => c.html(render404Page(), 404));

app.onError((err, c) => {
  if (err instanceof RequestError) {
    return c.json({ ok: false, erro: err.message, campo: err.campo }, err.status);
  }
  if (err instanceof ConfigError) {
    console.error(`[pagro] ${err.message}`);
    return c.json(
      { ok: false, erro: err.message, configuracao: true, faltando: err.faltando },
      503,
    );
  }
  if (err instanceof ProviderError) {
    console.error(`[pagro] ${err.message}`);
    return c.json(
      {
        ok: false,
        erro: `Não foi possível concluir com ${err.provedor}. Tente novamente em instantes.`,
      },
      502,
    );
  }
  console.error(
    `[pagro] erro inesperado: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
  );
  return c.json({ ok: false, erro: 'Erro interno. Tente novamente.' }, 500);
});

export default app;
