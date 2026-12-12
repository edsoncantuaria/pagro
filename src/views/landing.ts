import { FAVICON } from './layout';

const ROTA: Array<{ n: string; titulo: string; texto: string; onde: string }> = [
  {
    n: '01',
    titulo: 'Checkout',
    texto:
      'O preço vem do produto no banco. Cartão abre a página hospedada do provedor; Pix e boleto saem do Mercado Pago.',
    onde: 'POST /api/checkout',
  },
  {
    n: '02',
    titulo: 'Provedor',
    texto:
      'Stripe cobra cartão e assinaturas. Mercado Pago gera Pix e boleto. Um adaptador por provedor, mesmo modelo por dentro.',
    onde: 'src/billing/gateways/',
  },
  {
    n: '03',
    titulo: 'Webhook assinado',
    texto:
      'Nada vira pago sem assinatura verificada (HMAC, comparação em tempo constante) ou consulta direta ao provedor.',
    onde: 'POST /webhooks/stripe · /webhooks/mercadopago',
  },
  {
    n: '04',
    titulo: 'Livro de parcelas',
    texto:
      'Cada parcela é uma cobrança real. Fatura e venda recalculam o status a partir delas, com idempotência por evento.',
    onde: 'src/billing/ledger.ts',
  },
  {
    n: '05',
    titulo: 'Conciliação',
    texto:
      'Compara o que a base registrou com o extrato de cada provedor no mês. Divergência exige motivo e nunca sobrescreve valor.',
    onde: 'src/conciliacao/',
  },
];

const ENTREGA: Array<[string, string, string]> = [
  [
    'Checkout',
    '/checkout',
    'Cartão à vista, parcelado em 2–12× sem juros ou 50% agora + 50% em 30 dias; Pix com QR e copia e cola; boleto com linha digitável.',
  ],
  [
    'Assinaturas',
    '/planos',
    'Planos mensais no Stripe Checkout: pausa, nova tentativa, reativação e cancelamento no fim do ciclo.',
  ],
  [
    'Faturas e recibos',
    '/faturas',
    'Fatura numerada por venda, recibo em texto e exportação em CSV.',
  ],
  [
    'Reembolsos',
    '/reembolso',
    'Total ou parcial, motivo obrigatório, distribuído pelas parcelas pagas via API do provedor.',
  ],
  [
    'Conciliação',
    '/conciliacao',
    'Extrato do provedor contra o livro interno, CSV de conciliação e extrato contábil.',
  ],
  [
    'Webhooks',
    '/webhooks',
    'Entregas com status HTTP, tentativas e reenvio manual dos eventos que falharam.',
  ],
  [
    'Configurações',
    '/configuracoes',
    'Taxas por método, desconto do Pix e estado das integrações, sem expor segredo.',
  ],
];

const ESTADOS: Array<[string, string, string]> = [
  [
    'stamp',
    'Pago',
    'O provedor confirmou, por webhook assinado ou por consulta direta. Só então a parcela baixa.',
  ],
  [
    'stamp amber',
    'Pendente',
    'Pix gerado ou boleto emitido e ainda não compensado. Aparece como divergência na conciliação até compensar.',
  ],
  [
    'stamp red',
    'Falhou',
    'Cobrança recusada ou vencida, ou entrega de webhook com erro (HTTP 500). O motivo fica registrado e a entrega pode ser reenviada.',
  ],
];

const VARIAVEIS = `APP_URL=
CARD_PROVIDER=            # stripe (padrão) ou mercadopago
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
MP_ACCESS_TOKEN=
MP_WEBHOOK_SECRET=
SMTP_HOST=  SMTP_PORT=  SMTP_USER=  SMTP_PASS=  SMTP_FROM=`;

function renderRota(): string {
  return ROTA.map(
    (e) =>
      `<li class="rota-etapa"><span class="n">${e.n}</span><h3>${e.titulo}</h3><p>${e.texto}</p><code>${e.onde}</code></li>`,
  ).join('');
}

function renderEntrega(): string {
  return ENTREGA.map(
    ([nome, rota, texto]) =>
      `<tr><td data-label="Módulo"><strong>${nome}</strong></td><td data-label="Rota" class="mono small">${rota}</td><td data-label="O que faz">${texto}</td></tr>`,
  ).join('');
}

function renderEstados(): string {
  return ESTADOS.map(
    ([cls, nome, texto]) =>
      `<div class="estado"><span class="${cls}">${nome}</span><p>${texto}</p></div>`,
  ).join('');
}

export function renderLandingPage(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pagro — Starter de pagamentos para Cloudflare Workers + D1</title>
<meta name="description" content="Pagro é um starter reutilizável de pagamentos: Stripe (cartão e assinaturas) e Mercado Pago (Pix e boleto) com checkout, webhook assinado, faturas, reembolso e conciliação em Cloudflare Workers + D1.">
<link rel="icon" href="${FAVICON}">
<meta property="og:type" content="website">
<meta property="og:title" content="Pagro — Starter de pagamentos">
<meta property="og:description" content="Stripe e Mercado Pago numa base só, em Cloudflare Workers + D1: checkout, webhook assinado, faturas, reembolso e conciliação.">
<meta property="og:image" content="/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#B7791F">
<link rel="stylesheet" href="/css/pagro.css">
</head>
<body class="landing">
<header class="landing-head">
  <div class="wrap">
    <a href="/" class="flex" style="gap:12px" aria-label="Pagro, início">
      <span class="brand-mark">P</span>
      <span><span class="brand-name">PAGRO</span><br><span class="brand-sub">Starter de pagamentos</span></span>
    </a>
    <nav class="flex flex-wrap" style="gap:20px;font-size:var(--t-1);font-weight:700">
      <a href="#rota">Rota do pagamento</a>
      <a href="#entrega">O que entrega</a>
      <a href="#reaproveitar">Reaproveitar</a>
      <a href="/login">Entrar</a>
      <a href="/cadastro" class="btn btn-dark btn-sm">Criar conta</a>
    </nav>
  </div>
</header>

<main>
  <section class="hero">
    <div class="wrap">
      <p class="eyebrow">Cloudflare Workers + D1 · Hono · Drizzle</p>
      <h1>Stripe e Mercado Pago <em>numa base só.</em></h1>
      <p class="lead">Um starter de pagamentos para você reaproveitar: checkout com cartão, Pix e boleto, assinaturas, faturas, reembolso, webhook assinado e conciliação. Clone, preencha as variáveis e siga a rota do pagamento.</p>
      <div class="hero-cta">
        <a href="/cadastro" class="btn btn-primary">Abrir o painel <span class="arrow">→</span></a>
        <a href="#rota" class="btn btn-ghost">Ver a rota do pagamento</a>
      </div>
      <div class="hero-facts"><span>Cartão, Pix e boleto</span><span>Parcelas de 2 a 12×</span><span>Webhooks assinados</span><span>Conciliação em CSV</span></div>
    </div>
  </section>

  <section class="section" id="rota" style="padding-top:8px">
    <div class="wrap">
      <div class="card rota">
        <div class="card-head"><h3>Rota do pagamento</h3></div>
        <ol class="rota-lista">${renderRota()}</ol>
      </div>
    </div>
  </section>

  <section class="section" id="entrega" style="padding-top:24px">
    <div class="wrap">
      <p class="eyebrow">O que a base entrega</p>
      <h2 data-rev>Cada módulo tem rota, tela e teste.</h2>
      <div class="card sheet mt24">
        <div class="table-wrap">
          <table class="t-stack">
            <thead><tr><th>Módulo</th><th>Rota</th><th>O que faz</th></tr></thead>
            <tbody>${renderEntrega()}</tbody>
          </table>
        </div>
      </div>
    </div>
  </section>

  <section class="section" style="padding-top:24px">
    <div class="wrap">
      <p class="eyebrow">Três estados, sempre com ícone e rótulo</p>
      <h2 data-rev>Pago, pendente ou falhou.<br>Sem meio-termo escondido.</h2>
      <div class="card estados mt24">${renderEstados()}</div>
    </div>
  </section>

  <section class="section" id="reaproveitar" style="padding-top:24px">
    <div class="wrap">
      <p class="eyebrow">Como reaproveitar</p>
      <h2 data-rev>Configuração por variáveis de ambiente.</h2>
      <p class="sec-sub">As credenciais entram no Worker por variável (<code>.dev.vars</code> localmente, <code>wrangler secret put</code> em produção). Sem as variáveis de um provedor, o que depende dele responde 503 dizendo quais faltam; nada simula cobrança.</p>
      <div class="split mt24">
        <div class="card">
          <div class="card-head"><h3>Variáveis</h3></div>
          <pre class="json-box" style="margin-top:0">${VARIAVEIS}</pre>
        </div>
        <div class="card">
          <div class="card-head"><h3>Passos</h3></div>
          <ol class="passos">
            <li><code>npm ci</code> e copie <code>.dev.vars.example</code> para <code>.dev.vars</code>.</li>
            <li><code>npx wrangler d1 create pagro-db</code> e cole o <code>database_id</code> em <code>wrangler.jsonc</code>.</li>
            <li><code>npm run db:migrate:local</code>, depois <code>npm run dev</code>.</li>
            <li>Ajuste taxas em <code>config/taxas.json</code>; cadastre produtos e planos em <code>/planos</code>.</li>
            <li>Registre as duas URLs de webhook nos painéis dos provedores e confira <code>/health</code>.</li>
          </ol>
        </div>
      </div>
    </div>
  </section>

  <section class="section" style="padding-top:24px">
    <div class="wrap">
      <div class="card limites" id="limites">
        <div class="card-head"><h3>Limites</h3></div>
        <p>Não é ERP contábil, não emite nota fiscal (NF-e/NFS-e), não faz split de marketplace e nunca vê nem guarda número de cartão: o cartão é pago na página hospedada do provedor. Pix exige chave Pix cadastrada na conta Mercado Pago dona do token.</p>
        <div class="hero-cta">
          <a href="/cadastro" class="btn btn-primary">Abrir o painel <span class="arrow">→</span></a>
          <a href="/login" class="btn btn-ghost">Entrar</a>
        </div>
      </div>
    </div>
  </section>
</main>

<footer class="footer">
  <div class="wrap">
    <span><strong>PAGRO</strong> — starter de pagamentos · Stripe + Mercado Pago · licença MIT.</span>
    <span class="mono">Cloudflare Workers + D1</span>
  </div>
</footer>
<script src="/js/ui-select.js"></script>
<script src="/js/pagro.js"></script>
</body>
</html>`;
}
