import { formatBrlCentavos, formatPct } from '../billing/money';
import type { EstatisticasPainel } from '../dashboard/stats';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge } from './layout';

export interface DashboardViewData {
  lojista: LojistaContext;
  stats: EstatisticasPainel;
}

/** Passo "redondo" (1, 2 ou 5 × 10^k centavos) para o eixo do gráfico. */
function passoDoEixo(maximo: number): number {
  const alvo = Math.max(maximo, 10_000) / 4;
  const potencia = 10 ** Math.floor(Math.log10(alvo));
  const base = [1, 2, 5, 10].find((m) => m * potencia >= alvo) ?? 10;
  return base * potencia;
}

function valorCurto(centavos: number): string {
  if (centavos >= 100_000) {
    return `${(centavos / 100_000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<span class="u"> mil</span>`;
  }
  return `R$ ${Math.round(centavos / 100)}`;
}

function rotuloEixo(centavos: number): string {
  if (centavos === 0) return '0';
  return centavos >= 100_000 ? `${centavos / 100_000} mil` : `R$ ${centavos / 100}`;
}

export function renderDashboardPage(data: DashboardViewData): string {
  const { stats } = data;
  const bruto = stats.brutoCentavos;
  const taxas = stats.taxasCentavos;
  const liquido = bruto - taxas - stats.reembolsosCentavos;
  const ticketMedio = stats.vendasQtd > 0 ? Math.round(bruto / stats.vendasQtd) : 0;
  const delta =
    stats.variacaoPct === null
      ? '<p class="kpi-delta muted mt8">sem mês anterior para comparar</p>'
      : `<p class="kpi-delta ${stats.variacaoPct >= 0 ? 'up' : 'muted'} mt8">${stats.variacaoPct >= 0 ? '▲' : '▼'} ${formatPct(Math.abs(stats.variacaoPct))} vs. mês anterior</p>`;

  const passo = passoDoEixo(Math.max(...stats.semana.map((d) => d.valorCentavos)));
  const topo = passo * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * passo);
  const ultimo = stats.semana.length - 1;
  const chartHtml =
    `<div class="chart-y">${ticks.map((t) => `<span style="bottom:${(t / topo) * 100}%">${rotuloEixo(t)}</span>`).join('')}</div>` +
    `<div class="chart-plot">${ticks.map((t) => `<div class="gl${t === 0 ? ' zero' : ''}" style="bottom:${(t / topo) * 100}%"></div>`).join('')}` +
    `<div class="bars">${stats.semana
      .map((d, i) => {
        const pctH = Math.min(100, (d.valorCentavos / topo) * 100);
        return `<div class="bar-col" title="${esc(d.rotulo)}: ${esc(formatBrlCentavos(d.valorCentavos))}"><span class="bar-val" style="animation-delay:${300 + i * 50}ms">${valorCurto(d.valorCentavos)}</span><div class="bar${i === ultimo ? ' hoje' : ''}" style="height:${pctH}%;animation-delay:${i * 50}ms"></div></div>`;
      })
      .join('')}</div></div>` +
    `<div class="chart-x">${stats.semana.map((d) => `<span>${esc(d.rotulo.replace(/\/.*/, ''))}</span>`).join('')}</div>`;

  const total7d = stats.semana.reduce((acc, d) => acc + d.valorCentavos, 0);
  const primeiroDia = stats.semana[0]?.rotulo ?? '';
  const ultimoDia = stats.semana[ultimo]?.rotulo ?? '';
  const statusTag = (st: string) => {
    if (st === 'aprovado') return '<span class="tag tag-ok">Aprovado</span>';
    if (st === 'pendente') return '<span class="tag tag-warn">Pendente</span>';
    if (st === 'parcial') return '<span class="tag tag-warn">Parcial</span>';
    return '<span class="tag tag-estorno">Reembolsado</span>';
  };

  const vendasRows = stats.vendasRecentes
    .map(
      (v) =>
        `<tr class="clicavel" tabindex="0" data-venda-id="${esc(v.id)}">` +
        `<td data-label="Cliente"><strong>${esc(v.clienteNome)}</strong><br><span class="mono small muted">${esc(v.id)}</span></td>` +
        `<td data-label="Item">${esc(v.itemNome)}</td>` +
        `<td data-label="Método">${renderMetodoBadge(v.metodoLabel)}</td>` +
        `<td data-label="Status">${statusTag(v.status)}</td>` +
        `<td class="num" data-label="Valor"><strong>${esc(formatBrlCentavos(v.valorCentavos))}</strong></td>` +
        `<td class="muted" data-label="Quando">${esc(v.horaLabel)}</td>` +
        `<td class="chev" aria-hidden="true">›</td>` +
        `</tr>`,
    )
    .join('');

  const content = `
    <section class="card kpi-strip" aria-label="Indicadores do mês">
      <div class="kpi"><p class="kpi-label">Receita bruta · mês</p><p class="kpi-value" id="kpi-bruto">${esc(formatBrlCentavos(bruto))}</p>${delta}</div>
      <div class="kpi"><p class="kpi-label">Líquido (após taxas)</p><p class="kpi-value" id="kpi-liquido">${esc(formatBrlCentavos(liquido))}</p><p class="kpi-delta muted mt8" id="kpi-taxas">taxas ${esc(formatBrlCentavos(taxas))} (${esc(formatPct(bruto > 0 ? (taxas / bruto) * 100 : 0))})</p></div>
      <div class="kpi"><p class="kpi-label">Vendas no mês</p><p class="kpi-value" id="kpi-vendas">${stats.vendasQtd} vendas</p><p class="kpi-delta muted mt8" id="kpi-ticket">ticket médio ${esc(formatBrlCentavos(ticketMedio))}</p></div>
      <div class="kpi"><p class="kpi-label">MRR · assinantes</p><p class="kpi-value" id="kpi-mrr">${esc(formatBrlCentavos(stats.mrrCentavos))}</p><p class="kpi-delta muted mt8" id="kpi-assin">${stats.assinantes} ativos</p></div>
    </section>

    <div class="grid grid-main mt16">
      <section class="card">
        <div class="card-head"><h3>Receita por dia</h3><span class="chip">últimos 7 dias</span></div>
        <div class="chart" id="chart" role="img" aria-label="Receita por dia, de ${esc(primeiroDia)} a ${esc(ultimoDia)}">${chartHtml}</div>
        <div class="legend mt16">
          <span>Cartão + Pix + boleto, por dia · hoje em verde</span>
          <span class="muted">Total dos 7 dias: <b style="color:var(--text)" id="total-7d">${esc(formatBrlCentavos(total7d))}</b></span>
        </div>
        <hr class="hr-perf">
        <p class="kpi-label">Receita por método no mês</p>
        <div class="mixbar" id="mixbar" aria-hidden="true">${stats.porMetodo.map((m) => `<i style="flex:${m.pct}"></i>`).join('')}</div>
        <div class="mix-list" id="mix">${stats.porMetodo.map((m) => `<span>${renderMetodoBadge(m.metodo)} <b>${esc(formatBrlCentavos(m.valorCentavos))}</b> <span class="muted">(${esc(formatPct(m.pct))} · ${m.qtd} vendas)</span></span>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><h3>Onde está meu dinheiro</h3><span class="info"><button type="button" aria-label="Sobre saldos">i</button><span class="pop">Líquido do mês: recebido menos taxas e reembolsos. A receber é o que ainda não foi pago (boletos, Pix em aberto e parcelas futuras).</span></span></div>
        <div class="kv"><span>Disponível para saque</span><b id="saldo-disp">${esc(formatBrlCentavos(Math.max(0, liquido)))}</b></div>
        <div class="kv"><span>A receber (boletos + parcelas)</span><b id="saldo-rec">${esc(formatBrlCentavos(stats.aReceberCentavos))}</b></div>
        <div class="kv"><span>Taxas do mês</span><b id="saldo-taxas">− ${esc(formatBrlCentavos(taxas))}</b></div>
        <div class="kv"><span>Reembolsos do mês (${stats.reembolsosQtd})</span><b id="saldo-reemb">− ${esc(formatBrlCentavos(stats.reembolsosCentavos))}</b></div>
        <div class="hr-perf"></div>
        <div class="kv"><span><strong>Líquido do mês</strong></span><b id="saldo-liq">${esc(formatBrlCentavos(liquido))}</b></div>
        <a href="/conciliacao" class="btn btn-ghost btn-block mt16">Conferir a conciliação <span class="arrow">→</span></a>
      </section>
    </div>

    <section class="card mt16">
      <div class="card-head"><h3>Últimas vendas</h3><a href="/faturas" class="small" style="color:var(--pago);font-weight:700">Ver todas as faturas →</a></div>
      <p class="small muted mb8">Toque numa venda para abrir o recibo dela.</p>
      <div class="table-wrap">
        <table class="t-stack">
          <thead><tr><th>Cliente</th><th>Item</th><th>Método</th><th>Status</th><th class="num">Valor</th><th>Quando</th><th></th></tr></thead>
          <tbody id="vendas-body">${vendasRows || '<tr><td colspan="7" class="center muted" style="padding:28px">Nenhuma venda registrada ainda.</td></tr>'}</tbody>
        </table>
      </div>
    </section>`;

  return renderAppShell({
    title: 'Receitas',
    active: 'dashboard',
    nomeLoja: data.lojista.nomeLoja,
    ambiente: data.lojista.ambiente,
    sidebarNote: 'Receitas calculadas só com pagamentos confirmados pelos provedores.',
    topbarTitle: 'Minhas receitas',
    topbarSub: `${esc(data.lojista.nomeLoja)} · mês corrente · valores em reais, já com taxas separadas.`,
    content,
    bootstrapJson: JSON.stringify({
      page: 'dashboard',
      nomeLoja: data.lojista.nomeLoja,
      taxas: data.lojista.taxas,
      vendas: stats.vendasRecentes,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
