import { formatBrlCentavos } from '../billing/money';
import { FAVICON, esc } from './layout';

export interface VendaHeroItem {
  clienteNome: string;
  itemNome: string;
  metodoLabel: string;
  valorCentavos: number;
}

export function renderLandingPage(vendasHoje: VendaHeroItem[]): string {
  const somaHoje = vendasHoje.reduce((acc, v) => acc + v.valorCentavos, 0);
  const linhasTape = vendasHoje
    .map((v) => {
      const nome = `${v.clienteNome} — ${v.itemNome
        .replace('Assinatura ', '')
        .replace('Escritório Aurora', 'Escritório')}`;
      return `<div class="ht-row"><span>${esc(nome)}</span><b>${esc(v.metodoLabel.replace(' · ', ' '))} · ${esc(formatBrlCentavos(v.valorCentavos))}</b></div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Fita — Eu recebo, concilio e comprovo. Starter de pagamentos.</title>
<meta name="description" content="Fita é o starter reutilizável de pagamentos: Stripe + Mercado Pago, checkout, assinaturas, faturas, reembolso e conciliação — com guard de modo teste.">
<link rel="icon" href="${FAVICON}">
<meta property="og:type" content="website">
<meta property="og:title" content="Fita — Eu recebo, concilio e comprovo.">
<meta property="og:description" content="Starter de pagamentos com Stripe e Mercado Pago: checkout, assinaturas, faturas, reembolso e conciliação em modo teste/sandbox.">
<meta property="og:image" content="/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ECE5D1">
<link rel="stylesheet" href="/css/fita.css">
</head>
<body>
<header class="landing-head">
  <div class="wrap">
    <a href="/" class="flex" style="gap:12px">
      <span class="brand-mark">F</span>
      <span><span class="brand-name">FITA</span><br><span class="brand-sub">Starter de pagamentos</span></span>
    </a>
    <nav class="flex flex-wrap" style="gap:20px;font-size:var(--t-1);font-weight:600">
      <a href="#como-funciona" class="muted">Como funciona</a>
      <a href="#recursos" class="muted">Recursos</a>
      <a href="#preco" class="muted">Preço</a>
      <a href="/login" class="muted">Entrar</a>
      <a href="/dashboard" class="btn btn-dark btn-sm">Ver o painel demo</a>
      <a href="/checkout" class="btn btn-primary btn-sm">Testar o checkout <span class="arrow">→</span></a>
    </nav>
  </div>
</header>

<main>
  <section class="hero">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow">Stripe + Mercado Pago · um só starter</p>
        <h1>Eu recebo.<br>Eu concilio.<br><em>Eu comprovo.</em></h1>
        <p class="lead">A Fita é a base de pagamentos que eu reaproveito em todos os meus sistemas: checkout em cartão, Pix e boleto, assinaturas, faturas, reembolso e conciliação — sem planilha e sem cobrança real escapando do modo teste.</p>
        <div class="hero-cta">
          <a href="/checkout" class="btn btn-primary">Pagar R$ 149,90 no checkout demo <span class="arrow">→</span></a>
          <a href="/dashboard" class="btn btn-ghost">Ver minhas receitas de dezembro</a>
        </div>
        <div class="hero-facts"><span>Cartão, Pix e boleto</span><span>Guard de produção</span><span>Conciliação em CSV</span></div>
      </div>

      <div class="printer" aria-label="Fita ao vivo e recibo de exemplo">
        <div class="hero-tape">
          <div class="ht-head"><span><span class="led">●</span> FITA AO VIVO — MODO TESTE</span><span>09/dez · 14:32</span></div>
          <div class="ht-body" id="hero-tape">${linhasTape}</div>
          <div class="ht-head ht-foot">
            <span id="hero-hoje">HOJE: <b style="color:var(--mint)">${esc(formatBrlCentavos(somaHoje))}</b> · ${vendasHoje.length} VENDAS</span>
            <span class="led">● CONCILIADO</span>
          </div>
        </div>
        <div class="slot" aria-hidden="true"></div>
        <div class="receipt" id="hero-receipt">
          <h4>Papelaria Aurora — Recibo</h4>
          <div class="r-dash"></div>
          <div class="r-line print-line" style="animation-delay:120ms"><span>Kit Escritório Aurora</span><span>R$ 149,90</span></div>
          <div class="r-line print-line" style="animation-delay:200ms"><span>Desconto Pix (5%)</span><span>− R$ 7,49</span></div>
          <div class="r-line print-line" style="animation-delay:280ms"><span>Taxa Mercado Pago</span><span>− R$ 5,68</span></div>
          <div class="r-dash"></div>
          <div class="r-total print-line" style="animation-delay:360ms"><span>Você recebe</span><span>R$ 136,73</span></div>
          <div class="r-dash"></div>
          <p class="r-center">Pix aprovado em 4 segundos<br>09/dez/2026 · 14:32 · id vnd_9f31</p>
          <p class="center mt16"><span class="stamp animate">Aprovado</span></p>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="como-funciona">
    <div class="wrap">
      <p class="eyebrow">O ciclo fecha</p>
      <h2 data-rev>Da venda ao extrato,<br>sem nada pela metade.</h2>
      <p class="sec-sub">Cada cobrança nasce no checkout, vira fatura e recibo, pode ser reembolsada com motivo e aparece na conciliação. Se um número não bate, a Fita mostra onde.</p>
      <div class="steps">
        <div class="card step" data-rev><h3>Eu vendo</h3><p>Checkout com cartão (à vista, parcelado em 2–12× sem juros ou 50% agora + 50% em 30 dias), Pix com QR e copia e cola, e boleto com linha digitável. Tudo em modo teste primeiro.</p></div>
        <div class="card step" data-rev><h3>Eu acompanho</h3><p>Painel de receitas, faturas e assinaturas. Cada venda tem recibo, cada assinatura tem ciclo, cada falha tem motivo e tentativa de novo.</p></div>
        <div class="card step" data-rev><h3>Eu fecho o mês</h3><p>Conciliação Stripe × Mercado Pago × extrato, com divergência marcada e exportação em CSV. Reembolso com motivo e estorno registrado.</p></div>
      </div>
    </div>
  </section>

  <section class="section" id="recursos" style="padding-top:0">
    <div class="wrap">
      <p class="eyebrow">O que vem dentro</p>
      <h2 data-rev>Tudo que billing precisa.<br>Nada que ele não precisa.</h2>
      <div class="receipt sheet">
        <h4>Fita — itens do starter</h4>
        <div class="r-dash"></div>
        <div class="item-grid">
          <div class="item"><span class="n">01</span><div><h3>Checkout triplo</h3><p>Cartão, Pix e boleto no mesmo fluxo, com parcelamento, 50% + 50% e desconto no Pix. Cartão de teste oficial da Stripe incluído.</p></div></div>
          <div class="item"><span class="n">02</span><div><h3>Assinaturas</h3><p>Planos mensais com upgrade, downgrade, pausa e cancelamento — com pró-rata e aviso antes da próxima cobrança.</p></div></div>
          <div class="item"><span class="n">03</span><div><h3>Faturas e recibos</h3><p>Fatura numerada por venda, recibo que imprime linha a linha e download em texto. Nada de comprovante improvisado.</p></div></div>
          <div class="item"><span class="n">04</span><div><h3>Reembolso com motivo</h3><p>Parcial ou total, com motivo obrigatório e registro no extrato. O cliente vê o estorno no mesmo lugar onde pagou.</p></div></div>
          <div class="item"><span class="n">05</span><div><h3>Conciliação</h3><p>Stripe e Mercado Pago lado a lado com o extrato. Divergência de centavo aparece — e some quando eu resolvo.</p></div></div>
          <div class="item"><span class="n">06</span><div><h3>Webhooks à prova</h3><p>Eventos com entrega, tentativa e reenvio. Assinatura verificada em HMAC-SHA256, idempotência e fila de reprocessamento.</p></div></div>
          <div class="item"><span class="n">07</span><div><h3>Guard de produção</h3><p>Chave de produção nunca processa cobrança em teste — o guard trava qualquer tentativa fora de APP_ENV=test.</p></div></div>
          <div class="item"><span class="n">08</span><div><h3>Dois provedores, um só modelo</h3><p>Stripe e Mercado Pago falam a mesma língua dentro da Fita: mesma venda, mesma fatura, mesmo recibo.</p></div></div>
          <div class="item"><span class="n">09</span><div><h3>Exportação real</h3><p>CSV de conciliação, de faturas e extrato contábil pronto para o contador, com os mesmos números da tela.</p></div></div>
        </div>
        <div class="r-total"><span>9 itens</span><span>tudo no mesmo modelo</span></div>
      </div>

      <div class="price-note" id="nao-faz" data-rev>
        <strong style="color:var(--text)">O que a Fita não faz.</strong>
        Não é ERP contábil, não emite nota fiscal (NF-e/NFS-e), não faz split de marketplace e não processa cobranças reais sem configuração explícita de chaves de produção fora deste modo piloto.
      </div>

      <div class="price-note" id="preco" data-rev>
        <strong style="color:var(--text)">Preço — demonstração (piloto).</strong>
        Os valores desta página (R$ 149,90 do kit, R$ 49,00 do Clube Aurora, 5% de desconto no Pix) são valores de demonstração da loja fictícia Papelaria Aurora, configuráveis em <code class="mono">config/planos.json</code>. Os preços definitivos do starter serão definidos antes do lançamento comercial.
      </div>
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="wrap">
      <p class="eyebrow">Dúvidas de quem vai usar</p>
      <h2 data-rev>Perguntas diretas, respostas diretas.</h2>
      <div class="faq mt24">
        <details class="faq-item"><summary>Posso cobrar de verdade com a Fita?</summary><p>Em modo teste/sandbox, não: o guard bloqueia qualquer cobrança real e recusa chaves <code class="mono">sk_live_</code> ou <code class="mono">APP_USR-</code>. Para operar em produção no futuro, é preciso liberar o guard e configurar segredos no Cloudflare Workers.</p></details>
        <details class="faq-item"><summary>E se o cliente pagar metade agora e metade depois?</summary><p>O checkout oferece 50%+50%: a primeira metade entra na hora e a segunda vira uma parcela com vencimento em 30 dias e baixa própria na fatura.</p></details>
        <details class="faq-item"><summary>O que acontece se um webhook falhar?</summary><p>A entrega fica marcada como HTTP 500 com o número de tentativas. Eu reenvio com um clique até o 200 OK — e a idempotência garante que nada é duplicado.</p></details>
        <details class="faq-item"><summary>Pix, boleto e cartão caem na mesma conciliação?</summary><p>Sim. A conciliação compara o que a Fita registrou com o que Stripe e Mercado Pago liberaram, por método. Boleto não compensado aparece como divergência até compensar.</p></details>
        <details class="faq-item"><summary>Serve para os meus outros sistemas?</summary><p>É para isso que ela existe: a Fita é a base de billing reutilizável com presets por loja em <code class="mono">config/planos.json</code> e <code class="mono">config/taxas.json</code>.</p></details>
      </div>
      <div class="hero-cta mt32">
        <a href="/checkout" class="btn btn-primary">Testar o checkout demo <span class="arrow">→</span></a>
        <a href="/dashboard" class="btn btn-ghost">Abrir o painel demo</a>
      </div>
    </div>
  </section>
</main>

<footer class="footer">
  <div class="wrap">
    <span><strong style="color:var(--text)">FITA</strong> — starter de pagamentos · Stripe + Mercado Pago · licença MIT · modo teste/sandbox.</span>
    <span class="mono">Edson Cantuaria · dezembro/2026</span>
  </div>
</footer>
<script src="/js/fita.js"></script>
</body>
</html>`;
}
