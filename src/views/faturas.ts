import { formatBrlCentavos } from '../billing/money';
import type { parcelas } from '../db/schema';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge, renderOverflowMenu } from './layout';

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
        `<tr class="clicavel" tabindex="0" data-fatura="${esc(f.numero)}" data-status="${esc(f.status)}" data-busca="${esc(`${f.numero} ${f.clienteNome} ${f.itemNome} ${f.metodoLabel}`.toLowerCase())}">` +
        `<td class="mono" data-label="Fatura" style="white-space:nowrap"><strong>${esc(f.numero)}</strong><br><span class="small muted">${esc(f.dataLabel)}</span></td>` +
        `<td data-label="Cliente"><strong>${esc(f.clienteNome)}</strong><br><span class="small muted">${esc(f.itemNome)}</span></td>` +
        `<td data-label="Método">${renderMetodoBadge(f.metodoLabel)}</td>` +
        `<td data-label="Status">${tagMap[f.status] ?? '<span class="tag">Aberta</span>'}</td>` +
        `<td class="num" data-label="Valor"><strong>${esc(formatBrlCentavos(f.valorCentavos))}</strong></td>` +
        `<td class="right" style="white-space:nowrap"><span class="link-accent">Recibo ›</span></td>` +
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
      ([rot, key]) =>
        `<div class="r-line"><span>${qtd[key ?? ''] ?? 0} ${(rot ?? '').toLowerCase()}</span><span>${esc(formatBrlCentavos(por[key ?? ''] ?? 0))}</span></div>`,
    )
    .join('');

  const topbarExtra =
    `<a href="/checkout" class="btn btn-primary">Nova cobrança</a>` +
    renderOverflowMenu([
      ...(lista.length > 0 ? [{ label: 'Fechamento do mês', id: 'btn-ver-fechamento' }] : []),
      { label: 'Exportar CSV', href: '/api/faturas/export.csv', id: 'btn-exportar' },
    ]);

  const content =
    lista.length === 0
      ? `<section class="card empty-state" id="faturas-vazio">
          <div>
            <h3>Nenhuma fatura emitida ainda</h3>
            <p>Cada venda concluída ou parcelada gera uma fatura numerada com recibo e histórico de parcelas.</p>
          </div>
          <a href="/checkout" class="btn btn-primary">Nova cobrança</a>
        </section>`
      : `<section class="card">
          <div class="toolbar">
            <div class="toolbar-search">
              <input type="search" id="faturas-busca" placeholder="Buscar por fatura, cliente ou item…" aria-label="Buscar faturas">
            </div>
            <div class="toolbar-select">
              <select id="faturas-status" aria-label="Filtrar por status">
                <option value="todas">Todos os status</option>
                <option value="paga">Pagas (${qtd.paga ?? 0})</option>
                <option value="parcial">Parciais (${qtd.parcial ?? 0})</option>
                <option value="pendente">Pendentes (${qtd.pendente ?? 0})</option>
                <option value="vencida">Vencidas (${qtd.vencida ?? 0})</option>
                <option value="reembolsada">Reembolsadas (${qtd.reembolsada ?? 0})</option>
              </select>
            </div>
          </div>
          <div class="active-filters" id="faturas-filtros"></div>
          <div class="table-wrap"><table class="t-stack t-compact">
            <thead><tr><th>Fatura</th><th>Cliente</th><th>Método</th><th>Status</th><th class="num">Valor</th><th></th></tr></thead>
            <tbody id="faturas-body">${rows}</tbody>
          </table></div>
          <p class="small muted mt16" id="faturas-total">${lista.length} fatura(s) · total ${esc(formatBrlCentavos(total))} · recebido ${esc(formatBrlCentavos(recebido))}.</p>
        </section>`;

  const extraModals =
    lista.length > 0
      ? `<div class="modal-backdrop" id="modal-fechamento" role="dialog" aria-modal="true" aria-labelledby="mf-t">
          <div class="modal">
            <h3 id="mf-t">Fechamento do mês</h3>
            <div class="receipt" style="border:0;padding:0">
              <div id="fech-linhas">${fechamentoLinhas}</div>
              <div class="r-total"><span>Total das faturas</span><span id="fech-total">${esc(formatBrlCentavos(total))}</span></div>
              <p class="r-center mt16" id="fech-nota">Já recebido nas faturas pagas e parciais: ${esc(formatBrlCentavos(recebido))}.</p>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" data-close-modal>Fechar</button>
              <a href="/api/faturas/export.csv" class="btn btn-primary">Exportar CSV</a>
            </div>
          </div>
        </div>`
      : '';

  return renderAppShell({
    title: 'Faturas e recibos',
    active: 'faturas',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    topbarTitle: 'Faturas e recibos',
    topbarSub:
      lista.length === 0
        ? `Faturas e recibos da ${esc(lojista.nomeLoja)}.`
        : `${lista.length} fatura(s) · ${qtd.paga ?? 0} pagas · ${qtd.pendente ?? 0} pendentes · recebido ${esc(formatBrlCentavos(recebido))}.`,
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({
      page: 'faturas',
      nomeLoja: lojista.nomeLoja,
      taxas: lojista.taxas,
      faturas: faturasJson,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
