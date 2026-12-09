import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

export function renderConfiguracoesPage(lojista: LojistaContext, appUrl: string): string {
  const t = lojista.taxas;
  const chavesHtml = lojista.chaves
    .map(
      (k) =>
        `<div class="key-row" data-key-id="${esc(k.id)}">` +
        `<div><strong>${esc(k.nome)}</strong><br><span class="key-val" data-key-val>${esc(k.masked)}</span></div>` +
        `<div class="flex flex-wrap">` +
        `<button type="button" class="btn btn-ghost btn-sm" data-rev="${esc(k.id)}">Revelar</button>` +
        `<button type="button" class="btn btn-dark btn-sm" data-cp="${esc(k.id)}">Copiar</button>` +
        `<button type="button" class="btn btn-ghost btn-sm" data-rot="${esc(k.id)}">Rotacionar</button>` +
        `</div></div>`,
    )
    .join('');

  const fmt2 = (v: number) =>
    v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const content = `
    <section class="card">
      <div class="card-head">
        <h3>Ambiente e guard de produção</h3>
        <span class="tag tag-warn" data-mode-label>Modo teste</span>
      </div>
      <div class="flex-between flex-wrap">
        <div style="max-width:620px">
          <p class="muted">No modo <strong style="color:var(--text)">teste</strong>, todas as cobranças usam o sandbox da Stripe e do Mercado Pago. Em <strong style="color:var(--text)">produção</strong>, o guard do servidor bloqueia qualquer cobrança ou reembolso fora de <code class="mono">APP_ENV=test</code>.</p>
        </div>
        <div class="mode-switch" role="group" aria-label="Alternar ambiente">
          <button type="button" class="mode-test" data-mode="teste" aria-pressed="true">TESTE</button>
          <button type="button" class="mode-prod" data-mode="producao" aria-pressed="false">PRODUÇÃO</button>
        </div>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>Chaves de API — modo teste</h3>
        <span class="chip">valores de exemplo</span>
      </div>
      <p class="small muted mb16">Chaves fictícias usadas apenas para demonstração. Nenhuma credencial real aparece aqui.</p>
      <div id="chaves-teste">${chavesHtml}</div>
    </section>

    <section class="card locked-card mt16">
      <div class="card-head">
        <h3>Chaves de produção</h3>
        <span class="tag tag-bad">Trancado</span>
      </div>
      <div class="flex-between flex-wrap">
        <p class="muted" style="max-width:620px">As chaves de produção nunca aparecem no navegador. Elas ficam restritas a variáveis secretas do servidor (Cloudflare Workers Secrets), protegidas pelo guard de ambiente.</p>
        <button type="button" class="btn btn-dark" disabled>Gerenciar chaves de produção</button>
      </div>
    </section>

    <div class="grid grid-2 mt16">
      <section class="card">
        <div class="card-head">
          <h3>Webhooks (sandbox)</h3>
          <a href="/webhooks" class="small" style="color:var(--mint)">Ver eventos →</a>
        </div>
        <div class="field">
          <label for="cfg-wh-stripe">Stripe · URL de webhook</label>
          <div class="flex">
            <input id="cfg-wh-stripe" readonly value="${esc(appUrl)}/webhooks/stripe" style="font-family:var(--mono);font-size:var(--t-2)">
            <button type="button" class="btn btn-dark btn-sm" data-copy="${esc(appUrl)}/webhooks/stripe" data-msg="URL Stripe copiada.">Copiar</button>
          </div>
          <p class="hint">Segredo: <span class="mono">whsec_exemplo••••</span></p>
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="cfg-wh-mp">Mercado Pago · URL de webhook</label>
          <div class="flex">
            <input id="cfg-wh-mp" readonly value="${esc(appUrl)}/webhooks/mercadopago" style="font-family:var(--mono);font-size:var(--t-2)">
            <button type="button" class="btn btn-dark btn-sm" data-copy="${esc(appUrl)}/webhooks/mercadopago" data-msg="URL Mercado Pago copiada.">Copiar</button>
          </div>
          <p class="hint">Segredo: <span class="mono">mp_whsec_exemplo••••</span></p>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <h3>Conta de recebimento</h3>
          <span class="chip">fictícia</span>
        </div>
        <div class="kv"><span>Instituição</span><b>Banco Exemplo S.A.</b></div>
        <div class="kv"><span>Agência</span><b class="mono">0001</b></div>
        <div class="kv"><span>Conta corrente</span><b class="mono">••••6789</b></div>
        <div class="kv"><span>Titular</span><b>${esc(lojista.nomeLoja)} Ltda.</b></div>
        <div class="kv"><span>Repasse automático</span><b style="color:var(--mint)">Ativo (D+2)</b></div>
        <p class="small muted mt16">Dados bancários fictícios apenas para demonstração. Nenhuma transferência real é feita.</p>
      </section>
    </div>

    <section class="card mt16">
      <div class="card-head">
        <h3>Taxas configuradas</h3>
        <span class="info"><button type="button" aria-label="Sobre as taxas">i</button><span class="pop">Estas taxas são usadas pela Fita para separar o bruto do líquido no painel de receitas e nos recibos, persistidas no banco D1.</span></span>
      </div>
      <form id="form-config">
        <div class="input-row">
          <div class="field">
            <label for="tx-cartao-pct">Cartão · Stripe (%)</label>
            <input id="tx-cartao-pct" type="number" step="0.01" min="0" value="${t.cartaoPct.toFixed(2)}">
            <p class="hint">Percentual por venda no cartão (padrão demo: 2,99%).</p>
          </div>
          <div class="field">
            <label for="tx-cartao-fixa">Cartão · Stripe (taxa fixa R$)</label>
            <input id="tx-cartao-fixa" type="number" step="0.01" min="0" value="${(t.cartaoFixaCentavos / 100).toFixed(2)}">
            <p class="hint">Tarifa fixa por transação (padrão demo: R$ 0,39).</p>
          </div>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="tx-pix">Pix · Mercado Pago (%)</label>
            <input id="tx-pix" type="number" step="0.01" min="0" value="${t.pixPct.toFixed(2)}">
            <p class="hint">Taxa do provedor para Pix (padrão demo: 3,99%).</p>
          </div>
          <div class="field">
            <label for="tx-boleto">Boleto · Mercado Pago (%)</label>
            <input id="tx-boleto" type="number" step="0.01" min="0" value="${t.boletoPct.toFixed(2)}">
            <p class="hint">Taxa por boleto compensado (padrão demo: 3,00%).</p>
          </div>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="tx-desc-pix">Desconto Pix no checkout (%)</label>
            <input id="tx-desc-pix" type="number" step="0.5" min="0" max="50" value="${t.descontoPixPct}">
            <p class="hint">Desconto exibido para o cliente ao pagar no Pix (padrão demo: 5%).</p>
          </div>
          <div class="field" style="display:flex;align-items:flex-end">
            <p class="small muted" style="padding-bottom:12px">Resumo atual: cartão <b style="color:var(--text)" id="res-cartao">${fmt2(t.cartaoPct)}% + R$ ${fmt2(t.cartaoFixaCentavos / 100)}</b> · Pix <b style="color:var(--text)" id="res-pix">${fmt2(t.pixPct)}%</b> · boleto <b style="color:var(--text)" id="res-bol">${fmt2(t.boletoPct)}%</b> · desconto Pix <b style="color:var(--mint)" id="res-desc">${t.descontoPixPct}%</b>.</p>
          </div>
        </div>
        <div class="hr-perf"></div>
        <div class="flex-between flex-wrap">
          <span class="small muted">As taxas salvas passam a valer imediatamente nos novos cálculos da loja.</span>
          <button type="submit" class="btn btn-primary" id="btn-salvar-taxas">Salvar configurações <span class="arrow">→</span></button>
        </div>
      </form>
    </section>`;

  return renderAppShell({
    title: 'Configurações',
    active: 'configuracoes',
    nomeLoja: lojista.nomeLoja,
    authenticated: lojista.authenticated,
    sidebarNote: 'Todas as chaves e contas abaixo são fictícias (exemplo).',
    topbarTitle: 'Configurações',
    topbarSub: `Ambiente, chaves de API de teste, webhooks, conta de recebimento e taxas da ${esc(lojista.nomeLoja)}.`,
    guardMessage:
      'O guard bloqueia qualquer cobrança real, e as chaves de produção permanecem trancadas.',
    content,
    bootstrapJson: JSON.stringify({ page: 'configuracoes', chaves: lojista.chaves }),
    scripts: ['/js/app-pages.js'],
  });
}
