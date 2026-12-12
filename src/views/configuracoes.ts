import type { StatusIntegracao } from '../config';
import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

export interface ConfiguracoesViewData {
  integracoes: { stripe: StatusIntegracao; mercadopago: StatusIntegracao; smtp: StatusIntegracao };
  provedorCartao: string;
}

function linhaIntegracao(nome: string, s: StatusIntegracao, variaveis: string): string {
  const tag = s.configurado
    ? `<span class="tag ${s.modo === 'producao' ? 'tag-ok' : 'tag-warn'}">${s.modo === 'producao' ? 'Produção' : s.modo === 'teste' ? 'Chaves de teste' : 'Configurado'}</span>`
    : '<span class="tag tag-warn tag-estado">Não configurado</span>';
  return `<div class="kv kv-int"><span>${esc(nome)}<br><span class="mono small muted">${esc(variaveis)}</span></span><b>${tag}</b></div>`;
}

export function renderConfiguracoesPage(
  lojista: LojistaContext,
  appUrl: string,
  dados: ConfiguracoesViewData,
): string {
  const t = lojista.taxas;
  const { integracoes } = dados;
  const fmt2 = (v: number) =>
    v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const content = `
    <section class="card">
      <div class="card-head">
        <h3>Integrações</h3>
        <span class="tag tag-estado tag-${lojista.ambiente.tom}">${esc(lojista.ambiente.rotulo)}</span>
      </div>
      <p class="small muted mb16">As credenciais ficam só em variáveis secretas do servidor (Cloudflare Workers Secrets) e nunca aparecem no navegador. O cartão é cobrado por <strong style="color:var(--text)">${esc(dados.provedorCartao)}</strong> (variável <span class="mono">CARD_PROVIDER</span>).</p>
      ${linhaIntegracao('Stripe — cartão e assinaturas', integracoes.stripe, 'STRIPE_SECRET_KEY · STRIPE_WEBHOOK_SECRET')}
      ${linhaIntegracao('Mercado Pago — Pix, boleto e cartão', integracoes.mercadopago, 'MP_ACCESS_TOKEN · MP_WEBHOOK_SECRET')}
      ${linhaIntegracao('E-mail (SMTP) — recuperação de senha', integracoes.smtp, 'SMTP_HOST · SMTP_PORT · SMTP_USER · SMTP_PASS · SMTP_FROM')}
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>Webhooks</h3>
        <a href="/webhooks" class="small" style="color:var(--pago)">Ver eventos →</a>
      </div>
      <p class="small muted mb16">Cadastre estas URLs no painel de cada provedor. As assinaturas são verificadas com os segredos acima; eventos sem assinatura válida são recusados.</p>
      <div class="field">
        <label for="cfg-wh-stripe">Stripe · URL de webhook</label>
        <div class="flex">
          <input id="cfg-wh-stripe" readonly value="${esc(appUrl)}/webhooks/stripe" style="font-family:var(--mono);font-size:var(--t-2)">
          <button type="button" class="btn btn-dark btn-sm" data-copy="${esc(appUrl)}/webhooks/stripe" data-msg="URL Stripe copiada.">Copiar</button>
        </div>
        <p class="hint">Eventos: checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated, customer.subscription.deleted.</p>
      </div>
      <div class="field" style="margin-bottom:0">
        <label for="cfg-wh-mp">Mercado Pago · URL de webhook</label>
        <div class="flex">
          <input id="cfg-wh-mp" readonly value="${esc(appUrl)}/webhooks/mercadopago" style="font-family:var(--mono);font-size:var(--t-2)">
          <button type="button" class="btn btn-dark btn-sm" data-copy="${esc(appUrl)}/webhooks/mercadopago" data-msg="URL Mercado Pago copiada.">Copiar</button>
        </div>
        <p class="hint">Tópico: Pagamentos (payment).</p>
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>Taxas configuradas</h3>
        <span class="info"><button type="button" aria-label="Sobre as taxas">i</button><span class="pop">Estas taxas são usadas pela Pagro para separar o bruto do líquido no painel de receitas e nos recibos, persistidas no banco D1.</span></span>
      </div>
      <form id="form-config">
        <div class="input-row">
          <div class="field">
            <label for="tx-cartao-pct">Cartão · Stripe (%)</label>
            <input id="tx-cartao-pct" type="number" step="0.01" min="0" value="${t.cartaoPct.toFixed(2)}">
            <p class="hint">Percentual por venda no cartão (padrão: 2,99%).</p>
          </div>
          <div class="field">
            <label for="tx-cartao-fixa">Cartão · Stripe (taxa fixa R$)</label>
            <input id="tx-cartao-fixa" type="number" step="0.01" min="0" value="${(t.cartaoFixaCentavos / 100).toFixed(2)}">
            <p class="hint">Tarifa fixa por transação (padrão: R$ 0,39).</p>
          </div>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="tx-pix">Pix · Mercado Pago (%)</label>
            <input id="tx-pix" type="number" step="0.01" min="0" value="${t.pixPct.toFixed(2)}">
            <p class="hint">Taxa do provedor para Pix (padrão: 3,99%).</p>
          </div>
          <div class="field">
            <label for="tx-boleto">Boleto · Mercado Pago (%)</label>
            <input id="tx-boleto" type="number" step="0.01" min="0" value="${t.boletoPct.toFixed(2)}">
            <p class="hint">Taxa por boleto compensado (padrão: 3,00%).</p>
          </div>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="tx-desc-pix">Desconto Pix no checkout (%)</label>
            <input id="tx-desc-pix" type="number" step="0.5" min="0" max="50" value="${t.descontoPixPct}">
            <p class="hint">Desconto exibido para o cliente ao pagar no Pix (padrão: 5%).</p>
          </div>
          <div class="field" style="display:flex;align-items:flex-end">
            <p class="small muted" style="padding-bottom:12px">Resumo atual: cartão <b style="color:var(--text)" id="res-cartao">${fmt2(t.cartaoPct)}% + R$ ${fmt2(t.cartaoFixaCentavos / 100)}</b> · Pix <b style="color:var(--text)" id="res-pix">${fmt2(t.pixPct)}%</b> · boleto <b style="color:var(--text)" id="res-bol">${fmt2(t.boletoPct)}%</b> · desconto Pix <b style="color:var(--pago)" id="res-desc">${t.descontoPixPct}%</b>.</p>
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
    ambiente: lojista.ambiente,
    sidebarNote: 'Integrações, webhooks e taxas da loja.',
    topbarTitle: 'Configurações',
    topbarSub: `Integrações, webhooks e taxas da ${esc(lojista.nomeLoja)}.`,
    content,
    scripts: ['/js/app-pages.js'],
    bootstrapJson: JSON.stringify({ page: 'configuracoes' }),
  });
}
