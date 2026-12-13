import { formatBrlCentavos } from '../billing/money';
import { calcularResumoConciliacao, type LinhaConciliacao } from '../conciliacao/service';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge, renderOverflowMenu } from './layout';

export function renderConciliacaoPage(lojista: LojistaContext, linhas: LinhaConciliacao[]): string {
  const resumo = calcularResumoConciliacao(linhas);
  const percentual = linhas.length > 0 ? resumo.percentualTexto : '—';
  const conciliado = linhas.length > 0 ? `${percentual} conciliado` : 'Sem extrato';
  const segBlocks = Array.from({ length: 50 }, (_, idx) =>
    resumo.totalDivergenciaCentavos > 0 && idx === 49 ? '<i class="amb"></i>' : '<i></i>',
  ).join('');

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

  const prazosCard = `
    <section class="card mt16">
      <div class="card-head">
        <h3>Prazos de liberação</h3>
        <span class="info"><button type="button" aria-label="Por que data da venda e da liberação diferem">i</button><span class="pop">A venda entra na Pagro no instante da confirmação, mas o dinheiro aparece no extrato quando o banco ou a bandeira compensa o repasse.</span></span>
      </div>
      <div class="extrato-list">
        <div class="extrato-line"><span>${renderMetodoBadge('Pix · Mercado Pago', 'pix')}</span><b style="color:var(--pago)">Na hora</b></div>
        <div class="extrato-line"><span>${renderMetodoBadge('Cartão · Stripe', 'cartao')}</span><b>D+2 (2 dias úteis)</b></div>
        <div class="extrato-line"><span>${renderMetodoBadge('Boleto · Mercado Pago', 'boleto')}</span><b style="color:var(--pend)">1–3 dias úteis</b></div>
      </div>
    </section>`;

  const content =
    linhas.length === 0
      ? `<section class="card empty-state" id="conc-vazio">
          <div>
            <h3>Nenhum extrato sincronizado neste mês</h3>
            <p>Busque os lançamentos direto na Stripe e no Mercado Pago para comparar com o livro interno da Pagro.</p>
          </div>
          <button type="button" class="btn btn-primary" data-sync-trigger>Sincronizar extrato</button>
        </section>${prazosCard}`
      : `
    <section class="card kpi-strip" aria-label="Resumo da conciliação">
      <div class="kpi"><p class="kpi-label">Total no sistema</p><p class="kpi-value" id="k-sistema">${esc(formatBrlCentavos(resumo.totalSistemaCentavos))}</p><p class="kpi-delta muted mt8">Confirmados na Pagro no mês</p></div>
      <div class="kpi"><p class="kpi-label">Total no extrato</p><p class="kpi-value" id="k-extrato">${esc(formatBrlCentavos(resumo.totalExtratoCentavos))}</p><p class="kpi-delta muted mt8">Stripe + Mercado Pago</p></div>
      <button type="button" class="kpi-link" id="kpi-filtrar-diverge">
        <p class="kpi-label">Divergência aberta</p>
        <p class="kpi-value" id="k-diff" style="color:${resumo.totalDivergenciaCentavos > 0 ? 'var(--pend)' : 'var(--pago)'}">${esc(formatBrlCentavos(resumo.totalDivergenciaCentavos))}</p>
        <span class="kpi-cta" id="k-diff-sub">${resumo.divergenciasAbertas > 0 ? `${resumo.divergenciasAbertas} divergente(s) · filtrar →` : 'Nenhuma divergência aberta'}</span>
      </button>
      <div class="kpi">
        <p class="kpi-label">Conciliado</p>
        <p class="kpi-value" id="k-pct">${esc(percentual)}</p>
        <div class="segbar mt8" id="k-bar" role="img" aria-label="${esc(conciliado)}">${segBlocks}</div>
      </div>
    </section>

    <section class="card mt16">
      <div class="toolbar">
        <div class="toolbar-search">
          <input type="search" id="conc-busca" placeholder="Buscar por fonte ou observação…" aria-label="Buscar conciliação">
        </div>
        <div class="toolbar-select">
          <select id="conc-status" aria-label="Filtrar por status">
            <option value="todas">Todos os status</option>
            <option value="bate">Batem</option>
            <option value="diverge">Divergem</option>
          </select>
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
    </section>${prazosCard}`;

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
    topbarSub:
      'Comparativo entre o que a Pagro registrou e o extrato de cada provedor no mês corrente.',
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'conciliacao', linhas }),
    scripts: ['/js/app-pages.js'],
  });
}
