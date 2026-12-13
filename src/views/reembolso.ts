import { formatBrlCentavos } from '../billing/money';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderCombobox, renderMetodoBadge } from './layout';

export interface FaturaElegivelItem {
  numero: string;
  clienteNome: string;
  itemNome: string;
  metodoLabel: string;
  valorCentavos: number;
  valorReembolsadoCentavos: number;
  dataLabel: string;
}

export interface ReembolsoHistItem {
  id: string;
  faturaNumero: string;
  clienteNome: string;
  metodoLabel: string;
  motivo: string;
  dataLabel: string;
  valorCentavos: number;
}

export function renderReembolsoPage(
  lojista: LojistaContext,
  faturasPagas: FaturaElegivelItem[],
  historico: ReembolsoHistItem[],
): string {
  const totalHist = historico.reduce((acc, r) => acc + r.valorCentavos, 0);
  const primeira = faturasPagas[0];

  const faturaOptions = faturasPagas.map((f) => {
    const disp = f.valorCentavos - f.valorReembolsadoCentavos;
    return {
      value: f.numero,
      label: `${f.numero} · ${f.clienteNome} · ${formatBrlCentavos(disp)} (${f.metodoLabel})`,
    };
  });

  const histRows = historico
    .map(
      (r) =>
        `<tr><td data-label="Cliente"><strong>${esc(r.clienteNome)}</strong></td>` +
        `<td class="mono small" data-label="Fatura">${esc(r.faturaNumero)}</td>` +
        `<td data-label="Método">${renderMetodoBadge(r.metodoLabel)}</td>` +
        `<td data-label="Motivo">${esc(r.motivo)}</td>` +
        `<td class="muted" data-label="Data">${esc(r.dataLabel)}</td>` +
        `<td class="num" data-label="Valor estornado"><strong style="color:var(--falhou)">− ${esc(formatBrlCentavos(r.valorCentavos))}</strong></td></tr>`,
    )
    .join('');

  const formSection =
    faturasPagas.length > 0
      ? `<div class="grid grid-main">
          <section class="card">
            <div class="card-head">
              <h3>Emitir reembolso</h3>
              <span class="info"><button type="button" aria-label="Como funciona o estorno">i</button><span class="pop">Pix devolve na hora na conta de origem. Cartão leva até 10 dias úteis para aparecer na fatura do cliente. O valor sai do líquido do mês.</span></span>
            </div>

            <form id="form-reembolso" novalidate>
              <div class="field" id="f-fatura">
                <label for="sel-fatura">1. Fatura paga</label>
                ${renderCombobox({
                  id: 'sel-fatura',
                  ariaLabel: 'Fatura paga',
                  options: faturaOptions,
                })}
                <p class="hint" id="fatura-detalhe">${primeira ? `${esc(primeira.itemNome)} · paga em ${esc(primeira.dataLabel)} via ${esc(primeira.metodoLabel)} · limite ${esc(formatBrlCentavos(primeira.valorCentavos - primeira.valorReembolsadoCentavos))}` : ''}</p>
                <p class="err-msg">Escolha uma fatura paga para reembolsar.</p>
              </div>

              <div class="field">
                <label>2. Tipo de estorno</label>
                <div class="pill-toggle" role="group" aria-label="Tipo de reembolso">
                  <button type="button" class="chip on" data-tipo="total">Total</button>
                  <button type="button" class="chip" data-tipo="parcial">Parcial</button>
                </div>
              </div>

              <div class="field" id="f-valor">
                <label for="inp-valor">Valor a estornar (R$)</label>
                <input id="inp-valor" type="number" step="0.01" min="0.01" inputmode="decimal" readonly value="${primeira ? ((primeira.valorCentavos - primeira.valorReembolsadoCentavos) / 100).toFixed(2) : '0.00'}">
                <p class="hint" id="valor-hint">Reembolso total da fatura selecionada.</p>
                <p class="err-msg" id="valor-err">Informe um valor maior que R$ 0,00 e menor ou igual ao total da fatura.</p>
              </div>

              <div class="field" id="f-motivo">
                <label for="sel-motivo">3. Motivo (obrigatório)</label>
                ${renderCombobox({
                  id: 'sel-motivo',
                  ariaLabel: 'Motivo do reembolso',
                  options: [
                    { value: '', label: 'Selecione um motivo…' },
                    { value: 'Arrependimento', label: 'Arrependimento' },
                    { value: 'Produto com defeito', label: 'Produto com defeito' },
                    { value: 'Cobrança duplicada', label: 'Cobrança duplicada' },
                    { value: 'Outro', label: 'Outro' },
                  ],
                })}
                <p class="err-msg">Escolha o motivo do reembolso para registrar no extrato.</p>
              </div>

              <div class="field" id="f-outro" hidden>
                <label for="txt-outro">Descreva o motivo</label>
                <textarea id="txt-outro" rows="3" placeholder="Ex.: cliente pediu troca de item após o envio"></textarea>
                <p class="err-msg">Escreva o motivo quando selecionar "Outro".</p>
              </div>

              <div class="hr-perf"></div>
              <button type="submit" class="btn btn-danger btn-block" id="btn-emitir">Revisar e emitir reembolso →</button>
              <p class="center small muted mt8">O estorno pede confirmação antes de sair do saldo disponível.</p>
            </form>
          </section>

          <section>
            <div class="receipt" id="recibo-reemb">
              <h4 id="r-titulo">${primeira ? `Fatura ${esc(primeira.numero)}` : ''}</h4>
              <div class="r-dash"></div>
              <div id="r-linhas">
                ${
                  primeira
                    ? `<div class="r-line"><span>Cliente</span><span>${esc(primeira.clienteNome)}</span></div>
                       <div class="r-line"><span>Item</span><span>${esc(primeira.itemNome)}</span></div>
                       <div class="r-line"><span>Método</span><span>${esc(primeira.metodoLabel)}</span></div>
                       <div class="r-line"><span>Data</span><span>${esc(primeira.dataLabel)}</span></div>`
                    : ''
                }
              </div>
              <div class="r-dash"></div>
              <div class="r-total"><span id="r-total-lbl">Total da fatura</span><span id="r-total-val">${primeira ? esc(formatBrlCentavos(primeira.valorCentavos)) : 'R$ 0,00'}</span></div>
              <div class="r-dash"></div>
              <p class="r-center" id="r-meta">Elegível para estorno parcial ou total · ${esc(lojista.nomeLoja)}</p>
              <p class="center mt16"><span class="stamp" id="r-stamp">Paga</span></p>
            </div>
          </section>
        </div>`
      : '';

  const historicoSection = `
    <section class="card${faturasPagas.length > 0 ? ' mt16' : ''}" id="sec-historico"${historico.length === 0 ? ' hidden' : ''}>
      <div class="card-head">
        <h3>Histórico de reembolsos</h3>
        <span class="chip" id="hist-resumo">${historico.length} reembolsos · ${esc(formatBrlCentavos(totalHist))}</span>
      </div>
      <div class="table-wrap">
        <table class="t-stack">
          <thead><tr><th>Cliente</th><th>Fatura</th><th>Método</th><th>Motivo</th><th>Data</th><th class="num">Valor estornado</th></tr></thead>
          <tbody id="hist-body">${histRows}</tbody>
          <tfoot><tr><td colspan="5"><strong>Total reembolsado no mês</strong></td><td class="num" data-label="Total"><strong id="hist-total">${esc(formatBrlCentavos(totalHist))}</strong></td></tr></tfoot>
        </table>
      </div>
    </section>`;

  const content =
    faturasPagas.length === 0 && historico.length === 0
      ? `<section class="card empty-state" id="reembolso-vazio">
          <div>
            <h3>Nenhuma fatura paga para reembolsar</h3>
            <p>Assim que uma cobrança for confirmada, ela aparece aqui para estorno total ou parcial com motivo registrado.</p>
          </div>
          <a href="/checkout" class="btn btn-primary">Nova cobrança</a>
        </section>`
      : `${formSection}${historicoSection}`;

  const topbarExtra =
    faturasPagas.length === 0
      ? `<a href="/checkout" class="btn btn-primary">Nova cobrança</a>`
      : '';

  const extraModals = `
    <div class="modal-backdrop" id="modal-confirmar" role="dialog" aria-modal="true" aria-labelledby="mcr-t">
      <div class="modal">
        <h3 id="mcr-t" style="color:var(--falhou)">Confirmar reembolso?</h3>
        <p class="muted" id="mcr-resumo"></p>
        <div class="danger-box">
          <strong>O que acontece ao confirmar:</strong>
          <ul>
            <li id="mcr-prazo">No Pix, o estorno cai na conta do cliente em instantes.</li>
            <li>No cartão, o crédito aparece em até 10 dias úteis na fatura.</li>
            <li>Esta venda sai do líquido do mês e do saldo disponível.</li>
          </ul>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Voltar</button>
          <button type="button" class="btn btn-danger" id="btn-confirmar-reemb">Confirmar reembolso</button>
        </div>
      </div>
    </div>`;

  return renderAppShell({
    title: 'Reembolsos',
    active: 'reembolso',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    topbarTitle: 'Reembolsos',
    topbarSub:
      historico.length === 0 && faturasPagas.length === 0
        ? 'Estornos parciais ou totais executados direto no provedor.'
        : `${historico.length} reembolso(s) · ${esc(formatBrlCentavos(totalHist))} estornados no mês.`,
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({
      page: 'reembolso',
      nomeLoja: lojista.nomeLoja,
      faturasPagas,
      historico,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
