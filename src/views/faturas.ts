import { formatBrlCentavos } from '../billing/money';
import type { parcelas } from '../db/schema';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge } from './layout';

export interface FaturaViewItem {
  id: string;
  vendaId: string;
  valorPagoCentavos: number;
  valorReembolsadoCentavos: number;
  vencimento: string;
  numero: string;
  clienteNome: string;
  itemNome: string;
  metodoLabel: string;
  valorCentavos: number;
  status: string;
  dataLabel: string;
}

type ParcelaRow = typeof parcelas.$inferSelect;

export function renderFaturasPage(
  lojista: LojistaContext,
  lista: FaturaViewItem[],
  todasParcelas: ParcelaRow[],
): string {
  const parcelasDaFatura = (faturaId: string) =>
    todasParcelas
      .filter((p) => p.faturaId === faturaId)
      .sort((a, b) => a.numero - b.numero)
      .map((p) => ({
        id: p.id,
        numero: p.numero,
        total: p.total,
        valorCentavos: p.valorCentavos,
        vencimento: p.vencimento,
        status: p.status,
      }));
  const faturasJson = lista.map((f) => ({
    ...f,
    taxaCentavos: todasParcelas
      .filter((p) => p.faturaId === f.id && p.status === 'paga')
      .reduce((acc, p) => acc + p.taxaCentavos, 0),
    parcelas: parcelasDaFatura(f.id),
  }));
  const por: Record<string, number> = {
    paga: 0,
    parcial: 0,
    pendente: 0,
    vencida: 0,
    reembolsada: 0,
  };
  const qtd: Record<string, number> = {
    paga: 0,
    parcial: 0,
    pendente: 0,
    vencida: 0,
    reembolsada: 0,
  };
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
    reembolsada: '<span class="tag tag-estorno">Reembolsada</span>',
    parcial: '<span class="tag tag-warn">Parcial</span>',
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
        `<td class="right" style="white-space:nowrap"><span style="color:var(--pago);font-weight:800">Recibo ›</span></td>` +
        `</tr>`,
    )
    .join('');

  const recebido = lista.reduce(
    (acc, f) => acc + f.valorPagoCentavos - f.valorReembolsadoCentavos,
    0,
  );
  const fechamentoLinhas = [
    ['Pagas', 'paga'],
    ['Parciais', 'parcial'],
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
            <button type="button" class="chip" data-filtro="parcial">Parciais</button>
            <button type="button" class="chip" data-filtro="pendente">Pendentes</button>
            <button type="button" class="chip" data-filtro="vencida">Vencidas</button>
            <button type="button" class="chip" data-filtro="reembolsada">Reembolsadas</button>
          </div>
        </div>
        <div class="table-wrap"><table class="t-stack t-compact">
          <thead><tr><th>Fatura</th><th>Cliente</th><th>Método</th><th>Status</th><th class="num">Valor</th><th></th></tr></thead>
          <tbody id="faturas-body">${rows || '<tr><td colspan="6" class="center muted" style="padding:28px">Nenhuma fatura emitida ainda.</td></tr>'}</tbody>
        </table></div>
        <p class="small muted mt16" id="faturas-total">${lista.length} fatura(s) · total ${esc(formatBrlCentavos(total))}.</p>
      </section>

      <section>
        <div class="receipt" id="fechamento">
          <h4>Fechamento do mês</h4>
          <p class="r-center mt8">Faturas listadas ao lado</p>
          <div class="r-dash"></div>
          <div id="fech-linhas">${fechamentoLinhas}</div>
          <div class="r-total"><span>Total das faturas</span><span id="fech-total">${esc(formatBrlCentavos(total))}</span></div>
          <div class="r-dash"></div>
          <p class="r-center" id="fech-nota">Já recebido nas faturas pagas e parciais: ${esc(formatBrlCentavos(recebido))}.</p>
        </div>
        <p class="small muted mt24 center">Toque numa fatura da lista para abrir o recibo dela em papel.</p>
      </section>
    </div>`;

  return renderAppShell({
    title: 'Faturas e recibos',
    active: 'faturas',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    sidebarNote: `Faturas e parcelas da ${lojista.nomeLoja}.`,
    topbarTitle: 'Faturas e recibos',
    topbarSub: `${lista.length} faturas · ${qtd.paga ?? 0} pagas · ${qtd.parcial ?? 0} parciais · ${qtd.pendente ?? 0} pendentes · ${qtd.vencida ?? 0} vencidas · ${qtd.reembolsada ?? 0} reembolsadas.`,
    topbarExtra: `<a href="/api/faturas/export.csv" class="btn btn-dark" id="btn-exportar">Exportar CSV ↓</a>`,
    content,
    bootstrapJson: JSON.stringify({
      page: 'faturas',
      nomeLoja: lojista.nomeLoja,
      taxas: lojista.taxas,
      faturas: faturasJson,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
