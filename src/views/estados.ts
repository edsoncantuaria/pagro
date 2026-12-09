import type { LojistaContext } from '../types';
import { renderAppShell } from './layout';

export function renderEstadosPage(lojista: LojistaContext): string {
  const content = `
    <section class="card">
      <div class="card-head">
        <h3>1. Vazio — lista de faturas sem vendas</h3>
        <button type="button" class="btn btn-dark btn-sm" id="btn-toggle-vazio">Simular lista cheia</button>
      </div>
      <div id="vazio-empty" class="state-box">
        <div class="ascii-art" aria-hidden="true">┌────────────────────┐
│  FITA · SEM REG.   │
│  ----------------  │
│  0 vendas no mês   │
└────────────────────┘</div>
        <h3>Nenhuma venda ainda</h3>
        <p class="muted mt8" style="max-width:420px;margin-left:auto;margin-right:auto">Assim que eu fizer a primeira venda — no cartão, Pix ou boleto — a fatura e o recibo aparecem aqui.</p>
        <div class="mt16"><a href="/checkout" class="btn btn-primary">Fazer uma venda de teste <span class="arrow">→</span></a></div>
      </div>
      <div id="vazio-full" hidden>
        <div class="table-wrap">
          <table class="t-stack">
            <thead><tr><th>Fatura</th><th>Cliente</th><th>Método</th><th>Status</th><th class="num">Valor</th></tr></thead>
            <tbody id="vazio-tbody">
              <tr><td class="mono small" data-label="Fatura">INV-2026-1208</td><td data-label="Cliente"><strong>Mariana Lopes</strong></td><td data-label="Método"><span class="met met-pix"><i></i>Pix</span></td><td data-label="Status"><span class="tag tag-ok">Paga</span></td><td class="num" data-label="Valor"><strong>R$ 142,41</strong></td></tr>
              <tr><td class="mono small" data-label="Fatura">INV-2026-1207</td><td data-label="Cliente"><strong>Carlos Mendes</strong></td><td data-label="Método"><span class="met met-cartao"><i></i>Cartão</span></td><td data-label="Status"><span class="tag tag-ok">Paga</span></td><td class="num" data-label="Valor"><strong>R$ 49,00</strong></td></tr>
              <tr><td class="mono small" data-label="Fatura">INV-2026-1206</td><td data-label="Cliente"><strong>Beatriz Ramos</strong></td><td data-label="Método"><span class="met met-cartao"><i></i>Cartão</span></td><td data-label="Status"><span class="tag tag-ok">Paga</span></td><td class="num" data-label="Valor"><strong>R$ 149,90</strong></td></tr>
              <tr><td class="mono small" data-label="Fatura">INV-2026-1205</td><td data-label="Cliente"><strong>João Pedro Alves</strong></td><td data-label="Método"><span class="met met-boleto"><i></i>Boleto</span></td><td data-label="Status"><span class="tag tag-warn">Pendente</span></td><td class="num" data-label="Valor"><strong>R$ 34,90</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>2. Carregando — skeleton e spinner</h3>
        <button type="button" class="btn btn-dark btn-sm" id="btn-recarregar">Recarregar (~1,5s)</button>
      </div>
      <div id="load-pending">
        <div class="center mb16"><div class="spin" aria-label="Carregando receitas"></div><p class="small muted">Buscando minhas vendas de dezembro…</p></div>
        <div class="skel-row"><div class="skel" style="height:18px;width:72%"></div><div class="skel" style="height:18px;width:55%"></div><div class="skel" style="height:18px;width:100%"></div></div>
        <div class="skel-row"><div class="skel" style="height:18px;width:64%"></div><div class="skel" style="height:18px;width:68%"></div><div class="skel" style="height:18px;width:100%"></div></div>
        <div class="skel-row"><div class="skel" style="height:18px;width:80%"></div><div class="skel" style="height:18px;width:48%"></div><div class="skel" style="height:18px;width:100%"></div></div>
      </div>
      <div id="load-ready" hidden>
        <div class="kv"><span>Receita bruta · dezembro/2026</span><b>R$ 48.230,00</b></div>
        <div class="kv"><span>Líquido após taxas</span><b style="color:var(--mint)">R$ 46.387,90</b></div>
        <div class="kv"><span>Vendas aprovadas · ticket médio</span><b>312 vendas · R$ 154,58</b></div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>3. Erro — falha ao carregar vendas</h3>
        <div class="flex flex-wrap">
          <button type="button" class="chip" id="btn-simular-rede" aria-pressed="false">Simular falha de rede: desligado</button>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-voltar-erro" hidden>Voltar ao estado de erro</button>
        </div>
      </div>
      <div id="erro-box" class="err-box">
        <p style="font-size:var(--t3);color:var(--red);margin-bottom:8px"><span class="ic ic-x"></span></p>
        <h3>Não consegui carregar suas vendas</h3>
        <p class="muted mt8" id="erro-msg" style="max-width:460px;margin-left:auto;margin-right:auto">A conexão com o servidor falhou antes de responder. Nenhuma venda foi perdida — tente de novo.</p>
        <p class="mono small muted mt8">Código de suporte: FITA-NET-503</p>
        <div class="mt16"><button type="button" class="btn btn-primary" id="btn-tentar-novo">Tentar de novo</button></div>
      </div>
      <div id="erro-ok" hidden>
        <div class="flex-between mb16"><span class="tag tag-ok">Carregado</span><span class="small muted">3 últimas vendas da Papelaria Aurora</span></div>
        <div class="kv"><span><strong>Mariana Lopes</strong> · Kit Escritório Aurora (Pix)</span><b>R$ 142,41</b></div>
        <div class="kv"><span><strong>Carlos Mendes</strong> · Assinatura Clube Aurora (Cartão)</span><b>R$ 49,00</b></div>
        <div class="kv"><span><strong>Beatriz Ramos</strong> · Kit Escritório Aurora (Cartão · 3×)</span><b>R$ 149,90</b></div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>4. Offline — dados em cache local</h3>
        <button type="button" class="btn btn-dark btn-sm" id="btn-toggle-offline">Simular reconexão</button>
      </div>
      <div class="offline-banner" id="offline-banner" role="status">
        <span class="ic ic-warn" id="offline-ic"></span>
        <div>
          <strong id="offline-titulo">Você está offline — os dados abaixo são da última sincronização (09/dez · 14:32)</strong>
          <p class="small muted mt8" id="offline-sub">Você pode consultar receitas e faturas já baixadas. Novas cobranças e reembolsos voltam assim que a internet voltar.</p>
        </div>
      </div>
      <div class="kv"><span>Receita bruta (cache)</span><b>R$ 48.230,00</b></div>
      <div class="kv"><span>A receber</span><b>R$ 3.940,00</b></div>
      <div class="kv"><span>MRR · Clube Aurora</span><b>R$ 4.214,00 (86 assinantes)</b></div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>5. Sucesso — recibo impresso e carimbado</h3>
        <button type="button" class="btn btn-dark btn-sm" id="btn-reimprimir">Imprimir de novo</button>
      </div>
      <div style="max-width:390px;margin:8px auto 12px">
        <div class="receipt torn" id="sucesso-receipt">
          <h4>Papelaria Aurora — Recibo</h4>
          <div class="r-dash"></div>
          <div id="sucesso-linhas">
            <div class="r-line print-line"><span>Kit Escritório Aurora</span><span>R$ 149,90</span></div>
            <div class="r-line print-line" style="animation-delay:80ms"><span>Desconto Pix (5%)</span><span>− R$ 7,49</span></div>
            <div class="r-line print-line" style="animation-delay:160ms"><span>Taxa Mercado Pago (3,99%)</span><span>− R$ 5,68</span></div>
          </div>
          <div class="r-dash"></div>
          <div class="r-total"><span>Total pago</span><span>R$ 142,41</span></div>
          <div class="r-dash"></div>
          <p class="r-center">Pix aprovado em 4 segundos<br>Mariana Lopes · 09/dez/2026 · 14:32 · id vnd_9f31</p>
          <p class="center mt16"><span class="stamp animate" id="sucesso-stamp">Aprovado</span></p>
        </div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head"><h3>6. Vazio por filtro — nada encontrado</h3></div>
      <div class="pill-toggle mb16" role="group" aria-label="Filtros ativos" id="filtro-chips"><span class="chip on">Vencidas</span><span class="chip on">Cartão</span></div>
      <div id="filtro-vazio" class="state-box">
        <h3>Nenhuma fatura vencida paga com cartão</h3>
        <p class="muted mt8" style="max-width:460px;margin-left:auto;margin-right:auto">Os filtros “Vencidas” e “Cartão” juntos não têm resultado em dezembro. A única fatura vencida é do boleto.</p>
        <div class="mt16"><button type="button" class="btn btn-ghost" id="btn-limpar-filtros">Limpar filtros</button></div>
      </div>
      <div id="filtro-cheio" hidden>
        <div class="kv"><span><strong>INV-2026-1208</strong> · Mariana Lopes</span><b>R$ 142,41</b></div>
        <div class="kv"><span><strong>INV-2026-1207</strong> · Carlos Mendes</span><b>R$ 49,00</b></div>
        <div class="kv"><span><strong>INV-2026-1206</strong> · Beatriz Ramos</span><b>R$ 149,90</b></div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head"><h3>7. Vazio por conclusão — tudo em dia</h3></div>
      <div class="state-box">
        <p style="font-size:var(--t3);color:var(--mint);margin-bottom:8px"><span class="ic ic-check"></span></p>
        <h3>Nenhuma falha de webhook pendente</h3>
        <p class="muted mt8" style="max-width:460px;margin-left:auto;margin-right:auto">Os 6 eventos recentes foram entregues e conferidos. Quando um evento falhar, ele aparece aqui para reenviar.</p>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head"><h3>8. Parcial — só uma parte falhou</h3></div>
      <div class="grid grid-3">
        <div><p class="kpi-label">Receita bruta</p><p class="kpi-value">R$ 48.230,00</p></div>
        <div><p class="kpi-label">Líquido</p><p class="kpi-value">R$ 46.387,90</p></div>
        <div id="pc-taxas"><p class="kpi-label">Taxas</p><p class="small mt8" style="color:var(--red)">Não consegui carregar as taxas agora. O resto do painel segue valendo.</p><button type="button" class="btn btn-ghost btn-sm mt8" id="btn-pc-retry">Tentar só as taxas</button></div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head"><h3>9. Erro de campo — inline, com a correção</h3></div>
      <div class="field invalid" id="campo-demo" style="max-width:420px;margin-bottom:0">
        <label for="campo-num">Número do cartão</label>
        <input id="campo-num" inputmode="numeric" autocomplete="off" value="4242 4242" data-mask="card" aria-describedby="campo-msg">
        <p class="err-msg" id="campo-msg" role="alert">O número precisa de 16 dígitos — faltam 8. Confira o cartão e digite de novo.</p>
        <p class="hint" id="campo-ok" hidden style="color:var(--mint)">Número completo.</p>
      </div>
    </section>

    <section class="card mt16 locked-card">
      <div class="card-head"><h3>10. Sem permissão — acesso bloqueado</h3></div>
      <div class="state-box" style="background:var(--card-hi)">
        <p style="font-size:var(--t3);margin-bottom:8px"><span class="ic ic-guard"></span></p>
        <h3>Só o titular da conta vê as chaves de produção</h3>
        <p class="muted mt8" style="max-width:460px;margin-left:auto;margin-right:auto">Seu perfil é de operador, e chaves reais ficam restritas ao titular. Peça o acesso ou use as chaves de teste.</p>
        <div class="mt16"><button type="button" class="btn btn-dark" id="btn-pedir-acesso">Pedir acesso ao titular</button></div>
      </div>
    </section>`;

  return renderAppShell({
    title: 'Estados do sistema',
    active: 'estados',
    nomeLoja: lojista.nomeLoja,
    authenticated: lojista.authenticated,
    sidebarNote: 'Vitrine interativa dos estados do sistema Fita.',
    topbarTitle: 'Estados do sistema',
    topbarSub:
      'Como a Fita responde quando não há vendas, nada bate com o filtro, está carregando, falha em parte ou por inteiro, perde a rede, trava um campo, falta permissão ou conclui um pagamento.',
    guardMessage: 'Esta página é uma vitrine de estados; nenhuma cobrança real é feita aqui.',
    content,
    scripts: ['/js/estados.js'],
  });
}
