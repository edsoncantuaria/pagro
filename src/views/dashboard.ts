import { formatBrlCentavos, formatPct } from '../billing/money';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge } from './layout';

export interface DashboardVendaRow {
  id: string;
  clienteNome: string;
  itemNome: string;
  metodoLabel: string;
  status: string;
  valorCentavos: number;
  horaLabel: string;
}

export interface DashboardViewData {
  lojista: LojistaContext;
  vendasRecentes: DashboardVendaRow[];
  reembolsosQtd: number;
  reembolsosCentavos: number;
  extraVendasCentavos: number;
  extraVendasQtd: number;
  extraTaxasCentavos: number;
}

const SEMANA_DEMO = [
  { dia: '03/dez', valor: 512000 },
  { dia: '04/dez', valor: 584000 },
  { dia: '05/dez', valor: 621000 },
  { dia: '06/dez', valor: 498000 },
  { dia: '07/dez', valor: 573000 },
  { dia: '08/dez', valor: 609000 },
  { dia: '09/dez', valor: 545000 },
];

export function renderDashboardPage(data: DashboardViewData): string {
  const isDemo = data.lojista.isDemo;
  const bruto = (isDemo ? 4823000 : 0) + data.extraVendasCentavos;
  const vendasQtd = (isDemo ? 312 : 0) + data.extraVendasQtd;
  const taxas = (isDemo ? 184210 : 0) + data.extraTaxasCentavos;
  const liquido = bruto - taxas;
  const ticketMedio = vendasQtd > 0 ? Math.round(bruto / vendasQtd) : 0;
  const aReceber = isDemo ? 394000 : 0;
  const disponivel = Math.max(0, liquido - aReceber);
  const mrr = isDemo ? 421400 : 0;
  const assinantes = isDemo ? 86 : 0;
  const metaCentavos = 6000000;
  const metaPct = Math.min(100, Math.round((bruto / metaCentavos) * 100));

  const porMetodo = [
    { metodo: 'Cartão', valor: isDemo ? 3148000 : 0, qtd: isDemo ? 201 : 0, pct: 65.3 },
    { metodo: 'Pix', valor: isDemo ? 1275000 : 0, qtd: isDemo ? 87 : 0, pct: 26.4 },
    { metodo: 'Boleto', valor: isDemo ? 400000 : 0, qtd: isDemo ? 24 : 0, pct: 8.3 },
  ];

  const topo = 800000;
  const ticks = [0, 200000, 400000, 600000, 800000];
  const milf = (c: number) =>
    `${(c / 100000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<span class="u"> mil</span>`;

  const chartHtml =
    `<div class="chart-y">${ticks.map((t) => `<span style="bottom:${(t / topo) * 100}%">${t === 0 ? '0' : `${t / 100000} mil`}</span>`).join('')}</div>` +
    `<div class="chart-plot">${ticks.map((t) => `<div class="gl${t === 0 ? ' zero' : ''}" style="bottom:${(t / topo) * 100}%"></div>`).join('')}` +
    `<div class="bars">${SEMANA_DEMO.map((d, i) => {
      const val = i === SEMANA_DEMO.length - 1 ? d.valor + data.extraVendasCentavos : d.valor;
      const pctH = Math.min(100, (val / topo) * 100);
      return `<div class="bar-col" title="${d.dia}: ${formatBrlCentavos(val)}"><span class="bar-val" style="animation-delay:${300 + i * 50}ms">${milf(val)}</span><div class="bar${i === SEMANA_DEMO.length - 1 ? ' hoje' : ''}" style="height:${pctH}%;animation-delay:${i * 50}ms"></div></div>`;
    }).join('')}</div></div>` +
    `<div class="chart-x">${SEMANA_DEMO.map((d) => `<span>${d.dia.replace('/dez', '')}</span>`).join('')}</div>`;

  const total7d = SEMANA_DEMO.reduce((acc, d) => acc + d.valor, 0) + data.extraVendasCentavos;
  const statusTag = (st: string) => {
    if (st === 'aprovado') return '<span class="tag tag-ok">Aprovado</span>';
    if (st === 'pendente') return '<span class="tag tag-warn">Pendente</span>';
    return '<span class="tag tag-bad">Reembolsado</span>';
  };

  const vendasRows = data.vendasRecentes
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
    <div class="grid grid-kpi">
      <div class="card"><p class="kpi-label">Receita bruta · dez/26</p><p class="kpi-value" id="kpi-bruto">${esc(formatBrlCentavos(bruto))}</p><p class="kpi-delta up mt8">▲ 18,4% vs. nov/26</p></div>
      <div class="card"><p class="kpi-label">Líquido (após taxas)</p><p class="kpi-value" id="kpi-liquido">${esc(formatBrlCentavos(liquido))}</p><p class="kpi-delta muted mt8" id="kpi-taxas">taxas ${esc(formatBrlCentavos(taxas))} (${esc(formatPct(bruto > 0 ? (taxas / bruto) * 100 : 0))})</p></div>
      <div class="card"><p class="kpi-label">Vendas · ticket médio</p><p class="kpi-value" id="kpi-vendas">${vendasQtd} vendas</p><p class="kpi-delta muted mt8" id="kpi-ticket">ticket médio ${esc(formatBrlCentavos(ticketMedio))}</p></div>
      <div class="card"><p class="kpi-label">MRR · assinantes</p><p class="kpi-value" id="kpi-mrr">${esc(formatBrlCentavos(mrr))}</p><p class="kpi-delta muted mt8" id="kpi-assin">${assinantes} ativos · Clube Aurora</p></div>
    </div>

    <div class="grid grid-main mt16">
      <section class="card">
        <div class="card-head"><h3>Receita por dia</h3><span class="chip">últimos 7 dias</span></div>
        <div class="chart" id="chart" role="img" aria-label="Receita por dia, de 03 a 09 de dezembro">${chartHtml}</div>
        <div class="legend mt16">
          <span>Cartão + Pix + boleto, por dia · hoje em verde</span>
          <span class="muted">Total dos 7 dias: <b style="color:var(--text)" id="total-7d">${esc(formatBrlCentavos(total7d))}</b></span>
        </div>
        <hr class="hr-perf">
        <p class="kpi-label">Receita por método no mês</p>
        <div class="mixbar" id="mixbar" aria-hidden="true">${porMetodo.map((m) => `<i style="flex:${m.pct}"></i>`).join('')}</div>
        <div class="mix-list" id="mix">${porMetodo.map((m) => `<span>${renderMetodoBadge(m.metodo)} <b>${esc(formatBrlCentavos(m.valor))}</b> <span class="muted">(${esc(formatPct(m.pct))} · ${m.qtd} vendas)</span></span>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><h3>Onde está meu dinheiro</h3><span class="info"><button type="button" aria-label="Sobre saldos">i</button><span class="pop">Saldo disponível já liberado; a receber é o que ainda vai compensar (boletos e parcelas futuras). Reembolso sai do disponível.</span></span></div>
        <div class="kv"><span>Disponível para saque</span><b id="saldo-disp">${esc(formatBrlCentavos(disponivel))}</b></div>
        <div class="kv"><span>A receber (boletos + parcelas)</span><b id="saldo-rec">${esc(formatBrlCentavos(aReceber))}</b></div>
        <div class="kv"><span>Taxas do mês</span><b id="saldo-taxas">− ${esc(formatBrlCentavos(taxas))}</b></div>
        <div class="kv"><span>Reembolsos do mês (${data.reembolsosQtd})</span><b id="saldo-reemb">− ${esc(formatBrlCentavos(data.reembolsosCentavos))}</b></div>
        <div class="hr-perf"></div>
        <div class="kv"><span><strong>Líquido do mês</strong></span><b id="saldo-liq">${esc(formatBrlCentavos(liquido))}</b></div>
        <div class="mt16">
          <div class="flex-between small mb8"><span>Meta de dezembro: R$ 60.000,00</span><b id="meta-pct">${metaPct}% da meta</b></div>
          <div class="progress"><i id="meta-bar" style="width:${metaPct}%"></i></div>
        </div>
        <a href="/conciliacao" class="btn btn-ghost btn-block mt16">Conferir a conciliação <span class="arrow">→</span></a>
      </section>
    </div>

    <section class="card mt16">
      <div class="card-head"><h3>Últimas vendas</h3><a href="/faturas" class="small" style="color:var(--mint);font-weight:700">Ver todas as faturas →</a></div>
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
    authenticated: data.lojista.authenticated,
    sidebarNote: 'Nenhuma cobrança real é processada aqui. Dados de demonstração.',
    topbarTitle: 'Minhas receitas',
    topbarSub: `${esc(data.lojista.nomeLoja)} · 01 a 09 de dezembro de 2026 · valores em reais, já com taxas separadas.`,
    guardMessage:
      'Neste ambiente nenhuma cobrança real é processada. Volte para o modo teste para simular vendas, reembolsos e conciliação.',
    content,
    bootstrapJson: JSON.stringify({
      page: 'dashboard',
      nomeLoja: data.lojista.nomeLoja,
      taxas: data.lojista.taxas,
      vendas: data.vendasRecentes,
    }),
    scripts: ['/js/app-pages.js'],
  });
}
