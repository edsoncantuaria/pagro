import { calcularDescontoPix, formatBrlCentavos } from '../billing/money';
import { gerarBoleto, gerarPixEmv, gerarQrSvg } from '../mp/pix-boleto';
import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

export interface CheckoutViewData {
  lojista: LojistaContext;
  produtoNome: string;
  produtoDesc: string;
  precoCentavos: number;
  modoLabel: string;
}

export function renderCheckoutPage(data: CheckoutViewData): string {
  const preco = data.precoCentavos;
  const pixCalc = calcularDescontoPix(preco, data.lojista.taxas.descontoPixPct);
  const pixEmv = gerarPixEmv({
    chave: 'fita-demo-pix-exemplo@papelaria-aurora.exemplo',
    nomeRecebedor: data.lojista.nomeLoja,
    cidade: 'SAO PAULO',
    valorCentavos: pixCalc.totalCentavos,
    txid: 'FITA1042',
  });
  const qrSvg = gerarQrSvg(pixEmv);
  const boleto = gerarBoleto({ valorCentavos: preco, nossoNumero: '00001042' });

  let barcodeHtml = '';
  let seed = 77;
  for (let i = 0; i < 60; i += 1) {
    seed = (seed * 9301 + 49297) % 233280;
    const w = 1 + Math.floor((seed / 233280) * 4);
    barcodeHtml += `<i style="flex:${w}"></i>`;
  }

  const content = `
    <div class="grid grid-main">
      <section>
        <div class="card term">
          <div class="card-head"><h3>Terminal de pagamento</h3><span class="chip">Pedido #1042 · ${esc(data.modoLabel)}</span></div>

          <div class="pay-tabs" role="tablist" aria-label="Método de pagamento">
            <button type="button" class="pay-tab" role="tab" aria-selected="true" data-tab="cartao"><div class="pt-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="1.5"/><path d="M2.5 10h19M6 15h4"/></svg></div><div class="pt-name">Cartão</div><div class="pt-sub">À vista ou parcelado</div></button>
            <button type="button" class="pay-tab" role="tab" aria-selected="false" data-tab="pix"><div class="pt-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z"/><path d="M12 8l4 4-4 4-4-4z"/></svg></div><div class="pt-name">Pix</div><div class="pt-sub">${data.lojista.taxas.descontoPixPct}% de desconto · na hora</div></button>
            <button type="button" class="pay-tab" role="tab" aria-selected="false" data-tab="boleto"><div class="pt-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="1.5"/><path d="M6 8v8M9 8v8M12.5 8v8M15 8v8M18 8v8"/></svg></div><div class="pt-name">Boleto</div><div class="pt-sub">Compensa em 1–3 dias úteis</div></button>
          </div>

          <div class="pay-panel active" id="panel-cartao" role="tabpanel">
            <div class="field" id="f-numero">
              <label for="card-num">Número do cartão</label>
              <input id="card-num" data-mask="card" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" value="4242 4242 4242 4242">
              <p class="hint">Teste: 4242… aprova · 4000 0000 0000 0002 recusa (cartões oficiais de teste da Stripe).</p>
              <p class="err-msg" id="err-numero">Confira o número: são 16 dígitos.</p>
            </div>
            <div class="input-row">
              <div class="field" id="f-exp"><label for="card-exp">Validade</label><input id="card-exp" data-mask="exp" inputmode="numeric" placeholder="MM/AA" value="12/28"><p class="err-msg">Validade futura no formato MM/AA.</p></div>
              <div class="field" id="f-cvc"><label for="card-cvc">CVC</label><input id="card-cvc" inputmode="numeric" maxlength="4" placeholder="123" value="123"><p class="err-msg">Informe 3 ou 4 dígitos.</p></div>
            </div>
            <div class="field" id="f-nome"><label for="card-nome">Nome impresso no cartão</label><input id="card-nome" autocomplete="cc-name" placeholder="Como está no cartão" value="Mariana Lopes"><p class="err-msg">Informe o nome impresso no cartão.</p></div>
            <div class="field">
              <label for="parcelas">Como pagar no cartão</label>
              <select id="parcelas">
                <optgroup label="À vista">
                  <option value="1">À vista — ${esc(formatBrlCentavos(preco))}</option>
                </optgroup>
                <optgroup label="Parcelado em 2–12× sem juros">
                  <option value="2">2× de R$ 74,95 — sem juros</option>
                  <option value="3">3× de R$ 49,96 — sem juros</option>
                  <option value="6">6× de R$ 24,98 — sem juros</option>
                  <option value="12">12× de R$ 12,49 — sem juros</option>
                </optgroup>
                <optgroup label="50% agora + 50% em 30 dias">
                  <option value="metade">50% agora (R$ 74,95) + 50% em 30 dias (R$ 74,95)</option>
                </optgroup>
              </select>
              <p class="hint" id="parcela-hint">Total: ${esc(formatBrlCentavos(preco))} · sem juros · última parcela ajusta os centavos.</p>
            </div>
          </div>

          <div class="pay-panel" id="panel-pix" role="tabpanel">
            <p class="muted mb16">Pix com <strong style="color:var(--text)">${data.lojista.taxas.descontoPixPct}% de desconto</strong>: você paga <strong style="color:var(--mint)" id="pix-valor">${esc(formatBrlCentavos(pixCalc.totalCentavos))}</strong> e eu recebo na hora, sem taxa de parcelamento.</p>
            <div id="pix-live">
              <div class="qr" id="qr-box" aria-label="QR Code Pix de demonstração">${qrSvg}</div>
              <p class="center small muted mt16">QR Code EMV de demonstração — não pague de verdade.</p>
              <div class="field mt16">
                <label for="pix-copia">Pix copia e cola</label>
                <div class="flex">
                  <input id="pix-copia" readonly value="${esc(pixEmv)}" style="font-family:var(--mono);font-size:var(--t-2)">
                  <button type="button" class="btn btn-dark btn-sm" id="copiar-pix">Copiar</button>
                </div>
              </div>
              <div class="flex mt16"><span class="tag tag-warn">Aguardando pagamento</span><span class="small muted">expira em 30:00</span></div>
            </div>
            <div id="pix-ok" hidden><span class="tag tag-ok">Pix aprovado</span><p class="small muted mt8">Pagamento de ${esc(formatBrlCentavos(pixCalc.totalCentavos))} confirmado via webhook em modo teste. O QR Code e a contagem de expiração foram encerrados.</p></div>
          </div>

          <div class="pay-panel" id="panel-boleto" role="tabpanel">
            <p class="muted mb16">Boleto de <strong style="color:var(--text)">${esc(formatBrlCentavos(preco))}</strong>, vencimento em 3 dias úteis (${esc(boleto.vencimentoBr)}). A venda só entra como aprovada quando o boleto compensar.</p>
            <div class="barcode" id="barcode" aria-hidden="true">${barcodeHtml}</div>
            <div class="field mt16">
              <label for="linha-digitavel">Linha digitável</label>
              <div class="flex">
                <input id="linha-digitavel" readonly value="${esc(boleto.linhaDigitavel)}" style="font-family:var(--mono);font-size:var(--t-2)">
                <button type="button" class="btn btn-dark btn-sm" id="copiar-boleto">Copiar</button>
              </div>
            </div>
            <p class="small muted">Linha digitável com dígitos verificadores módulo 10/11 válidos — exemplo em modo teste, sem cobrança real.</p>
          </div>

          <div class="hr-perf"></div>
          <div id="pay-ok" hidden><span class="tag tag-ok">Pagamento aprovado</span><p class="small muted mt8">Cobrança confirmada em modo teste. O recibo foi impresso na fita ao lado.</p></div>
          <button type="button" class="btn btn-primary btn-block" id="btn-pagar">Pagar ${esc(formatBrlCentavos(preco))} <span class="arrow">→</span></button>
          <p class="center small muted mt8">Ambiente de teste · processado pela Stripe (cartão) ou Mercado Pago (Pix/boleto) em sandbox.</p>
          <div id="pay-error" class="guard-banner" style="margin:16px 0 0" role="alert">
            <span class="ic ic-x"></span>
            <div><b>Pagamento recusado.</b><br><span class="muted" id="pay-error-msg" style="font-size:var(--t-1)">O cartão 4000 0000 0000 0002 é recusado de propósito nos testes da Stripe. Troque o número por 4242 4242 4242 4242 e tente de novo — nada foi cobrado.</span></div>
          </div>
        </div>
      </section>

      <section>
        <div class="receipt" id="receipt" data-state="previa">
          <h4 id="rc-titulo">${esc(data.lojista.nomeLoja)} — Prévia da fita</h4>
          <p class="r-center mt8" id="rc-pedido">Pedido #1042 · ainda não impresso</p>
          <div class="r-dash"></div>
          <div class="r-item">
            <div class="r-ico"><svg viewBox="0 0 32 32" fill="none" stroke="#0B0F14" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="16" height="23" rx="1.5"/><path d="M9.5 4v23M13 10h5M13 14h5"/><path d="M20.5 23.5l6.5-11.5 3 1.7-6.5 11.5-3.8 1z" fill="#14663D"/></svg></div>
            <div><strong>${esc(data.produtoNome)}</strong><small>${esc(data.produtoDesc)}</small></div>
            <b>${esc(formatBrlCentavos(preco))}</b>
          </div>
          <div id="rc-lines">
            <div class="r-line"><span>Subtotal</span><span>${esc(formatBrlCentavos(preco))}</span></div>
            <div class="r-line"><span>Frete</span><span>Grátis</span></div>
          </div>
          <div class="r-dash"></div>
          <div class="r-total"><span id="rc-total-lbl">Total</span><span id="resumo-total">${esc(formatBrlCentavos(preco))}</span></div>
          <p class="r-center mt8" id="resumo-parcela">À vista no cartão · sem juros.</p>
          <p class="r-center small" id="dica-pix">No Pix sai por ${esc(formatBrlCentavos(pixCalc.totalCentavos))}</p>
          <div class="r-dash"></div>
          <p class="r-center" id="receipt-meta">Papel em branco: a fita imprime quando o pagamento for aprovado.</p>
          <p class="center mt16"><span class="stamp ghost" id="receipt-stamp">Aguardando</span></p>
          <p class="r-center prn" id="rc-prn">aguardando impressão</p>
          <div class="r-actions" id="rc-actions" hidden>
            <a href="#" class="btn btn-dark btn-sm" id="btn-baixar-recibo">Baixar recibo (.txt)</a>
            <a href="/faturas" class="btn btn-ghost btn-sm">Ver na fatura →</a>
          </div>
        </div>
        <p class="small muted mt24 center" id="receipt-hint">Esta é a prévia: o recibo definitivo sai impresso linha a linha, como na fita.</p>
      </section>
    </div>`;

  return renderAppShell({
    title: 'Checkout',
    active: 'checkout',
    nomeLoja: data.lojista.nomeLoja,
    authenticated: data.lojista.authenticated,
    sidebarNote: 'Cartão de teste Stripe: 4242 4242 4242 4242. Para recusar: 4000 0000 0000 0002.',
    topbarTitle: 'Checkout',
    topbarSub: 'Compra de demonstração — nenhum valor real sai da conta de ninguém.',
    guardMessage:
      'O botão de pagar está travado pelo guard. Volte para o modo teste para simular a compra.',
    content,
    bootstrapJson: JSON.stringify({
      page: 'checkout',
      nomeLoja: data.lojista.nomeLoja,
      produtoNome: data.produtoNome,
      precoCentavos: preco,
      taxas: data.lojista.taxas,
      vencimentoBr: boleto.vencimentoBr,
    }),
    scripts: ['/js/checkout.js'],
  });
}
