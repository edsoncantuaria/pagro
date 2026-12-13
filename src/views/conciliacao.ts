import { formatBrlCentavos } from '../billing/money';
import { calcularResumoConciliacao, type LinhaConciliacao } from '../conciliacao/service';
import type { LojistaContext } from '../types';
import {
  esc,
  renderAppShell,
  renderCombobox,
  renderMetodoBadge,
  renderOverflowMenu,
} from './layout';

export function renderConciliacaoPage(lojista: LojistaContext, linhas: LinhaConciliacao[]): string {
  const resumo = calcularResumoConciliacao(linhas);
  const percentual = linhas.length > 0 ? resumo.percentualTexto : '—';
  const conciliado = linhas.length > 0 ? `${percentual} conciliado` : 'Sem extrato';

  const rows = linhas
    .map((c) => {
      const tag =
        c.status === 'bate'
          ? '<span class="tag tag-ok">Bate</span>'
          : c.status === 'resolvido'
            ? '<span class="tag tag-ok">Resolvido</span>'
            : '<span class="tag tag-warn">Diverge</span>';
      const acao =
        c.status === 'diverge'
          ? `<button type="button" class="btn btn-dark btn-sm btn-act" data-resolver-id="${esc(c.id)}">Resolver</button>`
          : '<span class="small muted">—</span>';
      return (
        `<tr data-status="${esc(c.status)}" data-busca="${esc(`${c.fonte} ${c.observacao}`.toLowerCase())}">` +
        `<td data-label="Fonte"><div class="fonte">${renderMetodoBadge(c.fonte, c.metodoKind)}<br><span class="small muted">${esc(c.observacao)}</span></div></td>` +
        `<td class="num" data-label="Sistema">${esc(formatBrlCentavos(c.sistemaCentavos))}</td>` +
        `<td class="num" data-label="Extrato">${esc(formatBrlCentavos(c.extratoCentavos))}</td>` +
        `<td class="num" data-label="Divergência" style="color:${c.divergenciaCentavos > 0 ? 'var(--pend)' : 'var(--muted)'}"><strong>${esc(formatBrlCentavos(c.divergenciaCentavos))}</strong></td>` +
        `<td data-label="Status">${tag}</td>` +
        `<td class="right">${acao}</td></tr>`
      );
    })
    .join('');

  const nota =
    resumo.totalDivergenciaCentavos > 0
      ? `Há ${formatBrlCentavos(resumo.totalDivergenciaCentavos)} de diferença entre a Pagro e os extratos dos provedores; resolva as linhas marcadas com um motivo registrado.`
      : 'Todas as fontes conferem com o extrato dos provedores no mês.';

  const prazosPopover = `<span class="info info-down" id="info-prazos"><button type="button" aria-label="Prazos de liberação" aria-expanded="false">i</button><span class="pop" role="region" aria-label="Prazos de liberação"><strong>Prazos de liberação</strong><span class="pop-list"><span class="pop-row"><span>Pix · Mercado Pago</span><b style="color:var(--pago)">Na hora</b></span><span class="pop-row"><span>Cartão · Stripe</span><b>D+2 (2 dias úteis)</b></span><span class="pop-row"><span>Boleto · Mercado Pago</span><b style="color:var(--pend)">1–3 dias úteis</b></span></span><span class="pop-note">A venda entra na Pagro na confirmação; o valor aparece no extrato quando o repasse compensa.</span></span></span>`;

  const divergeBtnLabel =
    resumo.divergenciasAbertas > 0
      ? `Divergência aberta: ${esc(formatBrlCentavos(resumo.totalDivergenciaCentavos))} (${resumo.divergenciasAbertas})`
      : `Divergência aberta: ${esc(formatBrlCentavos(0))}`;

  const content =
    linhas.length === 0
      ? `<section class="card empty-state" id="conc-vazio">
          <div>
            <h3>Nenhum extrato sincronizado neste mês</h3>
            <p>Busque os lançamentos direto na Stripe e no Mercado Pago para comparar com o livro interno da Pagro.</p>
          </div>
          <button type="button" class="btn btn-primary" data-sync-trigger>Sincronizar extrato</button>
        </section>`
      : `
    <div class="summary-bar" aria-label="Resumo da conciliação">
      <p class="summary-line">
        <span class="muted">Sistema</span>
        <strong class="num" id="k-sistema">${esc(formatBrlCentavos(resumo.totalSistemaCentavos))}</strong>
        <span class="muted">· Extrato</span>
        <strong class="num" id="k-extrato">${esc(formatBrlCentavos(resumo.totalExtratoCentavos))}</strong>
        <span class="muted">· Conciliado</span>
        <strong class="num" id="k-pct">${esc(percentual)}</strong>
      </p>
      <button type="button" class="chip-action${resumo.totalDivergenciaCentavos > 0 ? ' warn' : ' ok'}" id="kpi-filtrar-diverge" aria-pressed="false">
        <span class="status-dot ${resumo.totalDivergenciaCentavos > 0 ? 'warn' : 'ok'}" aria-hidden="true"></span>
        <span id="k-diff">${divergeBtnLabel}</span>
      </button>
    </div>

    <section class="card mt16">
      <div class="toolbar">
        <div class="toolbar-search">
          <input type="search" id="conc-busca" placeholder="Buscar por fonte ou observação…" aria-label="Buscar conciliação">
        </div>
        <div class="toolbar-select">
          ${renderCombobox({
            id: 'conc-status',
            ariaLabel: 'Filtrar por status',
            options: [
              { value: 'todas', label: 'Todos os status' },
              { value: 'bate', label: 'Batem' },
              { value: 'diverge', label: 'Divergem' },
            ],
          })}
        </div>
      </div>
      <div class="active-filters" id="conc-filtros"></div>
      <div class="table-wrap">
        <table class="t-stack">
          <thead><tr><th style="width:38%">Fonte</th><th class="num">Sistema</th><th class="num">Extrato</th><th class="num">Divergência</th><th>Status</th><th style="width:1%"></th></tr></thead>
          <tbody id="conc-body">${rows}</tbody>
          <tfoot>
            <tr>
              <td data-label=""><strong>Totais do mês</strong></td>
              <td class="num" data-label="Sistema"><strong id="t-sistema">${esc(formatBrlCentavos(resumo.totalSistemaCentavos))}</strong></td>
              <td class="num" data-label="Extrato"><strong id="t-extrato">${esc(formatBrlCentavos(resumo.totalExtratoCentavos))}</strong></td>
              <td class="num" data-label="Divergência"><strong id="t-diff">${esc(formatBrlCentavos(resumo.totalDivergenciaCentavos))}</strong></td>
              <td colspan="2"><span class="mono small muted" id="t-pct">${esc(conciliado)}</span></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="small muted mt16" id="conc-nota">${esc(nota)}</p>
    </section>`;

  const topbarExtra =
    `<button type="button" class="btn btn-primary" id="btn-sincronizar">Sincronizar extrato</button>` +
    renderOverflowMenu([
      { label: 'Exportar CSV', href: '/api/conciliacao/export.csv', id: 'btn-csv' },
      { label: 'Extrato contábil (.csv)', href: '/api/conciliacao/extrato-contabil.csv' },
      { label: 'Ver webhooks', href: '/webhooks' },
    ]);

  const extraModals = `
    <div class="modal-backdrop" id="modal-resolver" role="dialog" aria-modal="true" aria-labelledby="mr-t">
      <div class="modal">
        <h3 id="mr-t">Marcar divergência como resolvida?</h3>
        <p class="muted" id="mr-texto"></p>
        <div class="field mt16" style="margin-bottom:0">
          <label for="mr-motivo">Motivo da resolução</label>
          <input id="mr-motivo" type="text" placeholder="Ex.: boleto compensado no dia seguinte" required>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
          <button type="button" class="btn btn-primary" id="btn-confirmar-resolver">Marcar como resolvido</button>
        </div>
      </div>
    </div>`;

  return renderAppShell({
    title: 'Conciliação',
    active: 'conciliacao',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    topbarTitle: 'Conciliação',
    topbarTitleExtra: prazosPopover,
    topbarSub:
      'Comparativo entre o que a Pagro registrou e o extrato de cada provedor no mês corrente.',
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'conciliacao', linhas }),
    scripts: ['/js/app-pages.js'],
  });
}
