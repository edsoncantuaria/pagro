import { calcularDescontoPix, formatBrlCentavos } from '../billing/money';
import type { faturas, parcelas, produtos } from '../db/schema';
import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

export type ModoCheckout =
  | { tipo: 'produto'; produto: typeof produtos.$inferSelect | null }
  | { tipo: 'parcela'; parcela: typeof parcelas.$inferSelect; fatura: typeof faturas.$inferSelect };

export interface CheckoutViewData {
  lojista: LojistaContext;
  modo: ModoCheckout;
}

const ICONE = (corpo: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;

function campo(id: string, rotulo: string, extra = ''): string {
  return `<div class="field" id="f-${id}"><label for="cli-${id}">${rotulo}</label><input id="cli-${id}" ${extra}><p class="err-msg"></p></div>`;
}

function opcoesParcelas(preco: number): string {
  const n = (q: number) => {
    const base = Math.floor(preco / q);
    return `<option value="${q}">${q}× de ${esc(formatBrlCentavos(base))} — sem juros</option>`;
  };
  const metade = Math.floor(preco / 2);
  return `
                <optgroup label="À vista">
                  <option value="1">À vista — ${esc(formatBrlCentavos(preco))}</option>
                </optgroup>
                <optgroup label="Parcelado em 2–12× sem juros">
                  ${[2, 3, 6, 12].map(n).join('\n                  ')}
                </optgroup>
                <optgroup label="50% agora + 50% em 30 dias">
                  <option value="metade">50% agora (${esc(formatBrlCentavos(metade))}) + 50% em 30 dias (${esc(formatBrlCentavos(preco - metade))})</option>
                </optgroup>`;
}

function renderVazio(lojista: LojistaContext): string {
  return renderAppShell({
    title: 'Checkout',
    active: 'checkout',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    sidebarNote: 'Cobranças reais pela Stripe e pelo Mercado Pago.',
    topbarTitle: 'Checkout',
    topbarSub: 'Cadastre um produto de compra única para vender pelo terminal.',
    content: `<section class="card"><div class="card-head"><h3>Nenhum produto cadastrado</h3></div>
      <p class="muted">O checkout cobra o preço de um produto da sua loja. Cadastre o primeiro em Produtos e planos.</p>
      <div class="mt16"><a href="/planos" class="btn btn-primary">Cadastrar produto <span class="arrow">→</span></a></div></section>`,
  });
}

export function renderCheckoutPage(data: CheckoutViewData): string {
  const { lojista, modo } = data;
  if (modo.tipo === 'produto' && !modo.produto) return renderVazio(lojista);

  const porParcela = modo.tipo === 'parcela';
  const preco = porParcela ? modo.parcela.valorCentavos : (modo.produto?.precoCentavos ?? 0);
  const itemNome = porParcela ? modo.fatura.itemNome : (modo.produto?.nome ?? '');
  const itemDesc = porParcela
    ? `Parcela ${modo.parcela.numero}/${modo.parcela.total} da fatura ${modo.fatura.numero}`
    : (modo.produto?.descricao ?? '');
  const pedido = porParcela ? `Fatura ${modo.fatura.numero}` : 'Novo pedido';
  const descPix = lojista.taxas.descontoPixPct;
  const pixTotal = porParcela ? preco : calcularDescontoPix(preco, descPix).totalCentavos;
  const pixSub = porParcela ? 'Na hora' : `${descPix}% de desconto · na hora`;

  const content = `
    <div class="grid grid-main">
      <section>
        <div class="card term">
          <div class="card-head"><h3>Terminal de pagamento</h3><span class="chip">${esc(pedido)}</span></div>

          <div class="pay-tabs" role="tablist" aria-label="Método de pagamento">
            <button type="button" class="pay-tab" role="tab" aria-selected="true" data-tab="cartao"><div class="pt-icon">${ICONE('<rect x="2.5" y="5" width="19" height="14" rx="1.5"/><path d="M2.5 10h19M6 15h4"/>')}</div><div class="pt-name">Cartão</div><div class="pt-sub">${porParcela ? 'Pagamento seguro' : 'À vista ou parcelado'}</div></button>
            <button type="button" class="pay-tab" role="tab" aria-selected="false" data-tab="pix"><div class="pt-icon">${ICONE('<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z"/><path d="M12 8l4 4-4 4-4-4z"/>')}</div><div class="pt-name">Pix</div><div class="pt-sub">${esc(pixSub)}</div></button>
            <button type="button" class="pay-tab" role="tab" aria-selected="false" data-tab="boleto"><div class="pt-icon">${ICONE('<rect x="2.5" y="4" width="19" height="16" rx="1.5"/><path d="M6 8v8M9 8v8M12.5 8v8M15 8v8M18 8v8"/>')}</div><div class="pt-name">Boleto</div><div class="pt-sub">Compensa em 1–3 dias úteis</div></button>
          </div>

          <div class="input-row">
            ${campo('nome', 'Nome do cliente', 'autocomplete="name" placeholder="Nome completo"')}
            ${campo('email', 'E-mail do cliente', 'type="email" autocomplete="email" placeholder="cliente@exemplo.com"')}
          </div>

          <div class="pay-panel active" id="panel-cartao" role="tabpanel">
            <p class="muted mb16">Você digita o cartão no ambiente seguro do provedor; a Pagro nunca recebe nem guarda os dados do cartão.</p>
            <div class="field"${porParcela ? ' hidden' : ''}>
              <label for="parcelas">Como pagar no cartão</label>
              <select id="parcelas">${porParcela ? '<option value="1">À vista</option>' : opcoesParcelas(preco)}</select>
              <p class="hint" id="parcela-hint">Total: ${esc(formatBrlCentavos(preco))} · sem juros · última parcela ajusta os centavos.</p>
            </div>
          </div>

          <div class="pay-panel" id="panel-pix" role="tabpanel">
            <p class="muted mb16">${porParcela ? 'Pix da parcela' : `Pix com <strong style="color:var(--text)">${descPix}% de desconto</strong>`}: você paga <strong style="color:var(--pago)" id="pix-valor">${esc(formatBrlCentavos(pixTotal))}</strong> e eu recebo na hora, sem taxa de parcelamento.</p>
            <div id="pix-live" hidden>
              <div class="qr" id="qr-box" aria-label="QR Code Pix"></div>
              <div class="field mt16">
                <label for="pix-copia">Pix copia e cola</label>
                <div class="flex">
                  <input id="pix-copia" readonly style="font-family:var(--mono);font-size:var(--t-2)">
                  <button type="button" class="btn btn-dark btn-sm" id="copiar-pix">Copiar</button>
                </div>
              </div>
              <div class="flex mt16"><span class="tag tag-warn">Aguardando pagamento</span><span class="small muted">expira em 30 minutos</span></div>
            </div>
            <div id="pix-ok" hidden><span class="tag tag-ok">Pix aprovado</span><p class="small muted mt8">Pagamento de ${esc(formatBrlCentavos(pixTotal))} confirmado pelo Mercado Pago. O QR Code foi encerrado.</p></div>
          </div>

          <div class="pay-panel" id="panel-boleto" role="tabpanel">
            <p class="muted mb16">Boleto de <strong style="color:var(--text)">${esc(formatBrlCentavos(preco))}</strong>, vencimento em 3 dias. A venda só entra como paga quando o boleto compensar. O Mercado Pago exige os dados do pagador:</p>
            <div id="boleto-form">
              <div class="input-row">${campo('cpf', 'CPF', 'inputmode="numeric" placeholder="000.000.000-00"')}${campo('cep', 'CEP', 'inputmode="numeric" placeholder="00000-000"')}</div>
              <div class="input-row">${campo('rua', 'Rua')}${campo('numero', 'Número')}</div>
              <div class="input-row">${campo('bairro', 'Bairro')}${campo('cidade', 'Cidade')}</div>
              ${campo('uf', 'UF', 'maxlength="2" placeholder="SP" style="max-width:96px"')}
            </div>
            <div id="boleto-live" hidden>
              <div class="field mt16">
                <label for="linha-digitavel">Código do boleto</label>
                <div class="flex">
                  <input id="linha-digitavel" readonly style="font-family:var(--mono);font-size:var(--t-2)">
                  <button type="button" class="btn btn-dark btn-sm" id="copiar-boleto">Copiar</button>
                </div>
              </div>
              <p class="small muted"><a href="#" id="boleto-link" target="_blank" rel="noopener" style="color:var(--pago);font-weight:700">Abrir o boleto para imprimir →</a> · vencimento <span id="boleto-venc"></span></p>
            </div>
          </div>

          <div class="hr-perf"></div>
          <div id="pay-ok" hidden><span class="tag tag-ok">Pagamento aprovado</span><p class="small muted mt8">Cobrança confirmada pelo provedor. O recibo foi impresso ao lado.</p></div>
          <button type="button" class="btn btn-primary btn-block" id="btn-pagar">Pagar ${esc(formatBrlCentavos(preco))} <span class="arrow">→</span></button>
          <p class="center small muted mt8">Cartão processado pela Stripe ou Mercado Pago · Pix e boleto pelo Mercado Pago.</p>
          <div id="pay-error" class="guard-banner" style="margin:16px 0 0" role="alert">
            <span class="ic ic-x"></span>
            <div><b>Não foi possível cobrar.</b><br><span class="muted" id="pay-error-msg" style="font-size:var(--t-1)"></span></div>
          </div>
        </div>
      </section>

      <section>
        <div class="receipt" id="receipt" data-state="previa">
          <h4 id="rc-titulo">${esc(lojista.nomeLoja)} — Prévia do recibo</h4>
          <p class="r-center mt8" id="rc-pedido">${esc(pedido)} · ainda não impresso</p>
          <div class="r-dash"></div>
          <div class="r-item">
            <div class="r-ico"><svg viewBox="0 0 32 32" fill="none" stroke="#0B0F14" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="16" height="23" rx="1.5"/><path d="M9.5 4v23M13 10h5M13 14h5"/><path d="M20.5 23.5l6.5-11.5 3 1.7-6.5 11.5-3.8 1z" fill="#14663D"/></svg></div>
            <div><strong>${esc(itemNome)}</strong><small>${esc(itemDesc)}</small></div>
            <b>${esc(formatBrlCentavos(preco))}</b>
          </div>
          <div id="rc-lines">
            <div class="r-line"><span>Subtotal</span><span>${esc(formatBrlCentavos(preco))}</span></div>
          </div>
          <div class="r-dash"></div>
          <div class="r-total"><span id="rc-total-lbl">Total</span><span id="resumo-total">${esc(formatBrlCentavos(preco))}</span></div>
          <p class="r-center mt8" id="resumo-parcela">À vista no cartão · sem juros.</p>
          <p class="r-center small" id="dica-pix"${porParcela ? ' hidden' : ''}>No Pix sai por ${esc(formatBrlCentavos(pixTotal))}</p>
          <div class="r-dash"></div>
          <p class="r-center" id="receipt-meta">Papel em branco: o recibo imprime quando o pagamento for aprovado.</p>
          <p class="center mt16"><span class="stamp ghost" id="receipt-stamp">Aguardando</span></p>
          <p class="r-center prn" id="rc-prn">aguardando impressão</p>
          <div class="r-actions" id="rc-actions" hidden>
            <a href="#" class="btn btn-dark btn-sm" id="btn-baixar-recibo">Baixar recibo (.txt)</a>
            <a href="/faturas" class="btn btn-ghost btn-sm">Ver na fatura →</a>
          </div>
        </div>
        <p class="small muted mt24 center" id="receipt-hint">Esta é a prévia: o recibo definitivo sai impresso linha a linha, como numa bobina.</p>
      </section>
    </div>`;

  return renderAppShell({
    title: 'Checkout',
    active: 'checkout',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    sidebarNote: 'Cobranças reais pela Stripe e pelo Mercado Pago.',
    topbarTitle: 'Checkout',
    topbarSub: porParcela
      ? `Cobrança da parcela ${modo.parcela.numero}/${modo.parcela.total} · ${esc(modo.fatura.clienteNome)}`
      : 'Cobre uma venda pelo cartão, Pix ou boleto.',
    content,
    bootstrapJson: JSON.stringify({
      page: 'checkout',
      nomeLoja: lojista.nomeLoja,
      produtoId: porParcela ? null : (modo.produto?.id ?? null),
      parcelaId: porParcela ? modo.parcela.id : null,
      produtoNome: itemNome,
      precoCentavos: preco,
      cliente: porParcela ? modo.fatura.clienteNome : '',
      taxas: lojista.taxas,
    }),
    scripts: ['/js/checkout.js'],
  });
}
