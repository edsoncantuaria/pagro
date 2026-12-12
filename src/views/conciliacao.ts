import { formatBrlCentavos } from '../billing/money';
import { calcularResumoConciliacao, type LinhaConciliacao } from '../conciliacao/service';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge } from './layout';

export function renderConciliacaoPage(lojista: LojistaContext, linhas: LinhaConciliacao[]): string {
  const resumo = calcularResumoConciliacao(linhas);
  // sem extrato sincronizado não há o que afirmar como conciliado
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
        `<tr data-status="${esc(c.status)}">` +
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
      ? `Há ${formatBrlCentavos(resumo.totalDivergenciaCentavos)} de diferença entre a Pagro e os extratos dos provedores; confira as linhas marcadas e resolva com um motivo registrado.`
      : linhas.length > 0
        ? 'Todas as fontes conferem com o extrato dos provedores no mês.'
        : 'Nenhum extrato sincronizado ainda: use “Sincronizar com os provedores”.';

  const content = `
    <section class="card kpi-strip" aria-label="Resumo da conciliação">
      <div class="kpi"><p class="kpi-label">Total no sistema</p><p class="kpi-value" id="k-sistema">${esc(formatBrlCentavos(resumo.totalSistemaCentavos))}</p><p class="kpi-delta muted mt8">Pagamentos confirmados na Pagro no mês</p></div>
      <div class="kpi"><p class="kpi-label">Total no extrato</p><p class="kpi-value" id="k-extrato">${esc(formatBrlCentavos(resumo.totalExtratoCentavos))}</p><p class="kpi-delta muted mt8">Stripe + Mercado Pago</p></div>
      <div class="kpi"><p class="kpi-label">Divergência aberta</p><p class="kpi-value" id="k-diff" style="color:${resumo.totalDivergenciaCentavos > 0 ? 'var(--pend)' : 'var(--pago)'}">${esc(formatBrlCentavos(resumo.totalDivergenciaCentavos))}</p><p class="kpi-delta muted mt8" id="k-diff-sub">${resumo.divergenciasAbertas > 0 ? `${resumo.divergenciasAbertas} fonte(s) divergente(s)` : 'Nenhuma divergência aberta'}</p></div>
      <div class="kpi">
        <p class="kpi-label">Conciliado</p>
        <p class="kpi-value" id="k-pct">${esc(percentual)}</p>
        ${linhas.length > 0 ? `<div class="segbar mt8" id="k-bar" role="img" aria-label="${esc(conciliado)}">${segBlocks}</div>` : '<p class="kpi-delta muted mt8">Nenhum extrato sincronizado</p>'}
      </div>
    </section>

    <section class="card mt16">
      <div class="card-head">
        <h3>Extrato comparativo · mês corrente</h3>
        <button type="button" class="btn btn-dark btn-sm" id="btn-sincronizar">Sincronizar com os provedores</button>
        <div class="pill-toggle" role="group" aria-label="Filtrar por status">
          <button type="button" class="chip on" data-filtro="todas">Todas</button>
          <button type="button" class="chip" data-filtro="bate">Batem</button>
          <button type="button" class="chip" data-filtro="diverge">Divergem</button>
        </div>
      </div>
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
    </section>

    <aside class="card mt16">
      <div class="card-head">
        <h3>Prazos de liberação</h3>
        <span class="info"><button type="button" aria-label="Por que data da venda e da liberação diferem">i</button><span class="pop">A venda entra na Pagro no instante da confirmação, mas o dinheiro só aparece no extrato quando o banco ou a bandeira compensa o repasse. Por isso a data da venda e a data da liberação podem cair em dias diferentes.</span></span>
      </div>
      <div class="grid grid-3">
        <div><p class="kpi-label"><span class="met met-pix"><i></i>Pix · Mercado Pago</span></p><p class="kpi-value mt8" style="font-size:var(--t2);color:var(--pago)">Na hora</p></div>
        <div><p class="kpi-label"><span class="met met-cartao"><i></i>Cartão · Stripe</span></p><p class="kpi-value mt8" style="font-size:var(--t2)">D+2 <span class="small muted" style="font-weight:600">(2 dias úteis)</span></p></div>
        <div><p class="kpi-label"><span class="met met-boleto"><i></i>Boleto · Mercado Pago</span></p><p class="kpi-value mt8" style="font-size:var(--t2);color:var(--pend)">1–3 dias úteis</p></div>
      </div>
      <hr class="hr-perf">
      <div class="flex-between flex-wrap">
        <p class="small muted" style="max-width:640px">Quando um boleto é pago no fim do dia, o banco compensa no próximo dia útil. Enquanto isso, a linha fica marcada como divergência para eu não perder de vista.</p>
        <div class="flex flex-wrap">
          <a href="/api/conciliacao/extrato-contabil.csv" class="btn btn-ghost btn-sm">Extrato contábil (.csv) ↓</a>
          <a href="/webhooks" class="btn btn-ghost btn-sm">Ver eventos de webhook <span class="arrow">→</span></a>
        </div>
      </div>
    </aside>`;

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
    sidebarNote: 'Extratos buscados direto na Stripe e no Mercado Pago.',
    topbarTitle: 'Conciliação',
    topbarSub:
      'Comparativo entre o que a Pagro registrou e o extrato de cada provedor no mês corrente.',
    topbarExtra: `<a href="/api/conciliacao/export.csv" class="btn btn-dark" id="btn-csv">Exportar CSV ↓</a>`,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'conciliacao', linhas }),
    scripts: ['/js/app-pages.js'],
  });
}
