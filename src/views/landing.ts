import { FAVICON } from './layout';

const LINHAS_EXTRATO: Array<{
  metodo: string;
  detalhe: string;
  valor: string;
  estado: 'pago' | 'pendente' | 'falhou';
  rotuloEstado: string;
}> = [
  {
    metodo: 'Cartão 3×',
    detalhe: '1–12× sem juros · Stripe Checkout · exemplo',
    valor: '3× R$ 80,00',
    estado: 'pago',
    rotuloEstado: 'Pago',
  },
  {
    metodo: 'Parcial 50+50%',
    detalhe: '50% agora + 50% em 30d · carnê · exemplo',
    valor: 'R$ 120 / R$ 240',
    estado: 'pendente',
    rotuloEstado: 'Pendente',
  },
  {
    metodo: 'Assinatura',
    detalhe: 'Plano mensal · pausa e retentativa · exemplo',
    valor: 'R$ 79,00/mês',
    estado: 'pago',
    rotuloEstado: 'Pago',
  },
  {
    metodo: 'Boleto',
    detalhe: 'Linha digitável · Mercado Pago · vencido · exemplo',
    valor: 'R$ 150,00',
    estado: 'falhou',
    rotuloEstado: 'Falhou',
  },
];

const CONCILIACAO_LINHAS: Array<[string, string]> = [
  ['Livro interno (parcelas baixadas · exemplo)', 'R$ 589,00'],
  ['Extrato Stripe + Mercado Pago (exemplo)', 'R$ 589,00'],
  ['Divergências abertas (exemplo)', '0'],
  ['Exportação contábil', 'CSV · /conciliacao'],
];

const VARIAVEIS_ENV = `APP_URL=
CARD_PROVIDER=stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
MP_ACCESS_TOKEN=
MP_WEBHOOK_SECRET=
SMTP_HOST= SMTP_PORT= SMTP_USER= SMTP_PASS= SMTP_FROM=`;

function renderLinhasExtrato(): string {
  return LINHAS_EXTRATO.map((item) => {
    const cls =
      item.estado === 'pago'
        ? 'bobina-stamp bobina-stamp-sm'
        : item.estado === 'pendente'
          ? 'bobina-stamp bobina-stamp-sm amber'
          : 'bobina-stamp bobina-stamp-sm red';
    return `<li class="fita-row">
      <div class="fita-row-main">
        <span class="fita-item"><strong>${item.metodo}</strong><small>${item.detalhe}</small></span>
        <span class="fita-dots" aria-hidden="true"></span>
        <span class="fita-val mono num">${item.valor}</span>
      </div>
      <span class="${cls}">${item.rotuloEstado}</span>
    </li>`;
  }).join('');
}

function renderConciliacaoLinhas(): string {
  return CONCILIACAO_LINHAS.map(
    ([label, val]) =>
      `<div class="fita-kv"><span>${label}</span><span class="fita-dots" aria-hidden="true"></span><b class="mono num">${val}</b></div>`,
  ).join('');
}

export function renderLandingPage(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pagro — Bobina de cobranças para Stripe + Mercado Pago</title>
<meta name="description" content="Pagro unifica Stripe (cartão e assinaturas) e Mercado Pago (Pix e boleto) em Cloudflare Workers + D1: checkout, webhook assinado, faturas, reembolso e conciliação.">
<link rel="icon" href="${FAVICON}">
<meta property="og:type" content="website">
<meta property="og:title" content="Pagro — Starter de pagamentos Stripe + Mercado Pago">
<meta property="og:description" content="Cobrança na fita, baixa no webhook assinado. Cartão 1–12×, parcial 50+50%, Pix, boleto, assinaturas e conciliação em Workers + D1.">
<meta property="og:image" content="/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#B7791F">
<link rel="stylesheet" href="/css/pagro.css">
</head>
<body class="landing">
<header class="ocre-bar">
  <div class="ocre-bar-inner">
    <a href="/" class="ocre-brand" aria-label="Pagro, início">
      <span class="brand-mark">P</span>
      <span class="ocre-brand-name">PAGRO</span>
    </a>
    <a href="/login" class="ocre-login">Entrar</a>
  </div>
</header>

<div class="bobina-stage">
  <aside class="ocre-index" aria-label="Índice da fita">
    <p class="ocre-index-title">Na fita</p>
    <nav>
      <a href="#cobrancas" class="ocre-index-link">01 · Cobranças</a>
      <a href="#webhooks" class="ocre-index-link">02 · Webhooks</a>
      <a href="#conciliacao" class="ocre-index-link">03 · Conciliação</a>
    </nav>
    <p class="ocre-index-meta mono">Workers + D1<br>Stripe · MP</p>
  </aside>

  <main class="fita-wrap">
    <article class="fita" aria-label="Bobina de cobranças Pagro">
      <header class="fita-head">
        <div class="fita-store-meta mono">
          <span>PAGRO · STARTER DE PAGAMENTOS</span>
          <span>WORKERS + D1</span>
        </div>
        <h1>Cobrança na fita.<br>Baixa no webhook.</h1>
        <p class="fita-lead">Stripe e Mercado Pago numa base só: cartão, Pix, boleto e assinaturas com baixa exclusiva por evento assinado.</p>
        <div class="fita-cta-row">
          <a href="/cadastro" class="btn btn-primary fita-cta">Criar cobrança <span class="arrow" aria-hidden="true">→</span></a>
          <span class="info info-down fita-info" id="info-stack">
            <button type="button" aria-label="Detalhes técnicos e limites do starter" aria-expanded="false">i</button>
            <div class="pop" role="dialog" aria-label="Variáveis e limites">
              <strong>Configuração e limites</strong>
              <p class="pop-note" style="border-top:0;padding-top:4px;margin-top:0">Sem as variáveis de um provedor, a rota responde 503 listando o que falta. Não é ERP, não emite NF-e/NFS-e e nunca guarda número de cartão.</p>
              <pre class="fita-env mono">${VARIAVEIS_ENV}</pre>
            </div>
          </span>
        </div>
      </header>

      <div class="fita-cut" aria-hidden="true"></div>

      <section class="fita-sec" id="cobrancas" aria-labelledby="t-cobrancas">
        <div class="fita-sec-head">
          <h2 id="t-cobrancas">01 · Cobranças</h2>
          <span class="fita-badge mono">Exemplo interativo</span>
        </div>
        <p class="fita-sec-sub">Escolha um método para lançar uma linha pendente e confirme o webhook assinado.</p>

        <div class="demo-controls" role="group" aria-label="Escolher método de cobrança de exemplo">
          <button type="button" class="demo-btn active" data-demo-method="pix" aria-pressed="true" aria-label="Simular cobrança Pix de exemplo">Pix</button>
          <button type="button" class="demo-btn" data-demo-method="boleto" aria-pressed="false" aria-label="Simular cobrança Boleto de exemplo">Boleto</button>
          <button type="button" class="demo-btn" data-demo-method="cartao" aria-pressed="false" aria-label="Simular cobrança Cartão de exemplo">Cartão 3×</button>
        </div>

        <div class="demo-line" id="demo-line" data-state="pago" aria-live="polite">
          <div class="demo-line-top">
            <div class="fita-row-main">
              <span class="fita-item">
                <strong id="demo-titulo">Pix · QR e copia e cola</strong>
                <small id="demo-detalhe">Mercado Pago · recebimento na hora · exemplo</small>
              </span>
              <span class="fita-dots" aria-hidden="true"></span>
              <span class="fita-val mono num" id="demo-valor">R$ 190,00</span>
            </div>
            <div class="demo-stamp-slot">
              <span class="bobina-stamp" id="demo-stamp">Pago</span>
            </div>
          </div>

          <div class="demo-wh-bar">
            <span class="demo-wh-route mono" id="demo-wh-route">POST /webhooks/mercadopago · x-signature HMAC</span>
            <button type="button" class="demo-wh-btn" id="demo-wh-trigger" aria-label="Disparar confirmação por webhook assinado" data-state="pago">
              Reverter pendente
            </button>
          </div>
        </div>

        <ul class="fita-list" aria-label="Fluxos reais suportados na base">
          ${renderLinhasExtrato()}
        </ul>
      </section>

      <div class="fita-cut" aria-hidden="true"></div>

      <section class="fita-sec" id="webhooks" aria-labelledby="t-webhooks">
        <div class="fita-sec-head">
          <h2 id="t-webhooks">02 · Webhooks assinados</h2>
          <span class="info info-down" id="info-wh">
            <button type="button" aria-label="Como a assinatura do webhook é verificada" aria-expanded="false">i</button>
            <div class="pop" role="dialog" aria-label="Verificação de webhook">
              <strong>Assinatura e idempotência</strong>
              <p class="pop-note" style="border-top:0;padding-top:4px;margin-top:0">Cada entrega valida HMAC em tempo constante (<code class="mono">Stripe-Signature</code> com janela de 5 min ou <code class="mono">x-signature</code> do Mercado Pago). Reenvios repetidos viram no-op no livro de parcelas.</p>
            </div>
          </span>
        </div>
        <p class="fita-sec-sub">A parcela só baixa com assinatura verificada ou consulta direta ao provedor.</p>

        <div class="wh-endpoints mono">
          <div class="fita-kv">
            <span>Stripe (cartão · assinaturas)</span>
            <span class="fita-dots" aria-hidden="true"></span>
            <a href="/webhooks" class="wh-link">POST /webhooks/stripe</a>
          </div>
          <div class="fita-kv">
            <span>Mercado Pago (Pix · boleto)</span>
            <span class="fita-dots" aria-hidden="true"></span>
            <a href="/webhooks" class="wh-link">POST /webhooks/mercadopago</a>
          </div>
        </div>

        <div class="fita-estados" aria-label="Estados possíveis de uma cobrança">
          <div class="fita-estado-item">
            <span class="bobina-stamp bobina-stamp-sm">Pago</span>
            <span>Confirmado por webhook assinado ou consulta ao provedor.</span>
          </div>
          <div class="fita-estado-item">
            <span class="bobina-stamp bobina-stamp-sm amber">Pendente</span>
            <span>Aguardando compensação; entra como aberto na conciliação.</span>
          </div>
          <div class="fita-estado-item">
            <span class="bobina-stamp bobina-stamp-sm red">Falhou</span>
            <span>Recusado, vencido ou entrega HTTP 500 com reenvio manual.</span>
          </div>
        </div>
      </section>

      <div class="fita-cut" aria-hidden="true"></div>

      <section class="fita-sec fita-conc" id="conciliacao" aria-labelledby="t-conciliacao">
        <div class="fita-sec-head">
          <h2 id="t-conciliacao">03 · Conciliação e extrato</h2>
          <span class="fita-badge mono">Fechamento</span>
        </div>
        <p class="fita-sec-sub">Compara o livro de parcelas com o extrato mensal de cada provedor sem sobrescrever valores.</p>

        <div class="fita-conc-rows">
          ${renderConciliacaoLinhas()}
        </div>

        <div class="fita-total">
          <span>TOTAL CONCILIADO (EXEMPLO)</span>
          <span class="mono num">R$ 589,00</span>
        </div>

        <p class="fita-tear-label mono" aria-hidden="true">✂ · · · · · CORTE DA BOBINA · · · · · ✂</p>
      </section>
    </article>
  </main>
</div>

<nav class="mobile-fita-bar" aria-label="Seções da fita">
  <a href="#cobrancas">Cobranças</a>
  <a href="#webhooks">Webhooks</a>
  <a href="#conciliacao">Conciliação</a>
</nav>

<footer class="ocre-footer">
  <div class="ocre-footer-inner">
    <span><strong>PAGRO</strong> · Stripe + Mercado Pago · Licença MIT</span>
    <span class="mono">Cloudflare Workers + D1</span>
  </div>
</footer>

<script src="/js/ui-select.js"></script>
<script src="/js/pagro.js"></script>
</body>
</html>`;
}
