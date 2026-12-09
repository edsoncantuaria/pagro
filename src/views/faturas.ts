import { formatBrlCentavos } from '../billing/money';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge } from './layout';

export interface FaturaViewItem {
  id: string;
  numero: string;
  clienteNome: string;
  itemNome: string;
  metodoLabel: string;
  valorCentavos: number;
  status: string;
  dataLabel: string;
}

export function renderFaturasPage(lojista: LojistaContext, lista: FaturaViewItem[]): string {
  const por: Record<string, number> = { paga: 0, pendente: 0, vencida: 0, reembolsada: 0 };
  const qtd: Record<string, number> = { paga: 0, pendente: 0, vencida: 0, reembolsada: 0 };
  let total = 0;

  for (const f of lista) {
    por[f.status] = (por[f.status] ?? 0) + f.valorCentavos;
    qtd[f.status] = (qtd[f.status] ?? 0) + 1;
    total += f.valorCentavos;
  }

  const tagMap: Record<string, string> = {
    paga: '<span class="tag tag-ok">Paga</span>',
    pendente: '<span class="tag tag-warn">Pendente</span>',
    vencida: '<span class="tag tag-bad">Vencida</span>',
    reembolsada: '<span class="tag tag-bad">Reembolsada</span>',
  };

  const rows = lista
    .map(
      (f) =>
        `<tr class="clicavel" tabindex="0" data-fatura="${esc(f.numero)}" data-status="${esc(f.status)}">` +
        `<td class="mono" data-label="Fatura" style="white-space:nowrap"><strong>${esc(f.numero)}</strong><br><span class="small muted">${esc(f.dataLabel)}</span></td>` +
        `<td data-label="Cliente"><strong>${esc(f.clienteNome)}</strong><br><span class="small muted">${esc(f.itemNome)}</span></td>` +
        `<td data-label="Método">${renderMetodoBadge(f.metodoLabel)}</td>` +
        `<td data-label="Status">${tagMap[f.status] ?? '<span class="tag">Aberta</span>'}</td>` +
        `<td class="num" data-label="Valor"><strong>${esc(formatBrlCentavos(f.valorCentavos))}</strong></td>` +
        `<td class="right" style="white-space:nowrap"><span style="color:var(--mint);font-weight:800">Recibo ›</span></td>` +
        `</tr>`,
    )
    .join('');

  const fechamentoLinhas = [
    ['Pagas', 'paga'],
    ['Pendentes', 'pendente'],
    ['Vencidas', 'vencida'],
    ['Reembolsadas', 'reembolsada'],
  ]
    .map(
      ([rot, key], i) =>
        `<div class="r-line print-line" style="animation-delay:${i * 80}ms"><span>${qtd[key ?? ''] ?? 0} ${(rot ?? '').toLowerCase()}</span><span>${esc(formatBrlCentavos(por[key ?? ''] ?? 0))}</span></div>`,
    )
    .join('');

  const content = `
    <div class="grid grid-main">
      <section class="card">
        <div class="card-head"><h3>Todas as faturas</h3>
          <div class="pill-toggle" role="group" aria-label="Filtrar por status">
            <button type="button" class="chip on" data-filtro="todas">Todas</button>
            <button type="button" class="chip" data-filtro="paga">Pagas</button>
            <button type="button" class="chip" data-filtro="pendente">Pendentes</button>
            <button type="button" class="chip" data-filtro="vencida">Vencidas</button>
            <button type="button" class="chip" data-filtro="reembolsada">Reembolsadas</button>
          </div>
        </div>
        <div class="table-wrap"><table class="t-stack">
          <thead><tr><th>Fatura</th><th>Cliente</th><th>Método</th><th>Status</th><th class="num">Valor</th><th></th></tr></thead>
          <tbody id="faturas-body">${rows}</tbody>
        </table></div>
        <p class="small muted mt16" id="faturas-total">${lista.length} fatura(s) · total ${esc(formatBrlCentavos(total))}.</p>
      </section>

      <section>
        <div class="receipt" id="fechamento">
          <h4>Fechamento da fita — dezembro</h4>
          <p class="r-center mt8">Faturas listadas ao lado · 01 a 09/dez/2026</p>
          <div class="r-dash"></div>
          <div id="fech-linhas">${fechamentoLinhas}</div>
          <div class="r-total"><span>Total das faturas</span><span id="fech-total">${esc(formatBrlCentavos(total))}</span></div>
          <div class="r-dash"></div>
          <p class="r-center" id="fech-nota">Só as pagas entram no meu líquido: ${esc(formatBrlCentavos(por.paga ?? 0))}.</p>
          <p class="center mt16"><span class="stamp animate">Conferido</span></p>
        </div>
        <p class="small muted mt24 center">Toque numa fatura da lista para abrir o recibo dela em papel.</p>
      </section>
    </div>`;

  return renderAppShell({
    title: 'Faturas e recibos',
    active: 'faturas',
    nomeLoja: lojista.nomeLoja,
    authenticated: lojista.authenticated,
    sidebarNote: `Faturas de demonstração da ${lojista.nomeLoja}.`,
    topbarTitle: 'Faturas e recibos',
    topbarSub: `Últimas ${lista.length} faturas de dezembro · ${qtd.paga ?? 0} pagas · ${qtd.pendente ?? 0} pendente · ${qtd.vencida ?? 0} vencida · ${qtd.reembolsada ?? 0} reembolsada.`,
    topbarExtra: `<a href="/api/faturas/export.csv" class="btn btn-dark" id="btn-exportar">Exportar CSV ↓</a>`,
    guardMessage:
      'Exportações seguem liberadas para consulta; cobranças novas estão travadas pelo guard.',
    content,
    bootstrapJson: JSON.stringify({
      page: 'faturas',
      nomeLoja: lojista.nomeLoja,
      taxas: lojista.taxas,
      faturas: lista,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
