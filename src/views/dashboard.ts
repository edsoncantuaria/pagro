import { formatBrlCentavos, formatPct } from '../billing/money';
import type { EstatisticasPainel } from '../dashboard/stats';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderMetodoBadge, renderOverflowMenu } from './layout';

export interface AtivacaoStatus {
  provedorConfigurado: boolean;
  temProduto: boolean;
  temVenda: boolean;
  temWebhook: boolean;
}

export interface DashboardViewData {
  lojista: LojistaContext;
  stats: EstatisticasPainel;
  ativacao?: AtivacaoStatus;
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

function renderChecklistAtivacao(ativacao: AtivacaoStatus): string {
  const passos: Array<{
    feito: boolean;
    titulo: string;
    desc: string;
    ctaLabel: string;
    href: string;
  }> = [
    {
      feito: ativacao.provedorConfigurado,
      titulo: 'Configurar provedor de pagamento',
      desc: 'Defina as chaves da Stripe (cartão e assinaturas) ou do Mercado Pago (Pix e boleto).',
      ctaLabel: ativacao.provedorConfigurado ? 'Revisar chaves' : 'Configurar provedores',
      href: '/configuracoes',
    },
    {
      feito: ativacao.temProduto,
      titulo: 'Cadastrar produto ou plano',
      desc: 'O checkout cobra o preço de um item cadastrado na sua loja.',
      ctaLabel: ativacao.temProduto ? 'Gerenciar produtos' : 'Novo produto',
      href: '/planos',
    },
    {
      feito: ativacao.temVenda,
      titulo: 'Criar primeira cobrança',
      desc: 'Emita uma cobrança por cartão, Pix ou boleto pelo terminal.',
      ctaLabel: 'Nova cobrança',
      href: '/checkout',
    },
    {
      feito: ativacao.temWebhook,
      titulo: 'Validar entrega de webhooks',
      desc: 'Cadastre as URLs assinadas nos provedores para baixar faturas automaticamente.',
      ctaLabel: 'Ver webhooks',
      href: '/webhooks',
    },
  ];
  const concluidos = passos.filter((p) => p.feito).length;
  const itens = passos
    .map(
      (p) =>
        `<li class="check-step${p.feito ? ' done' : ''}">` +
        `<div class="check-step-main">` +
        `<span class="check-icon" aria-hidden="true">${p.feito ? '✓' : ''}</span>` +
        `<div><p class="check-step-title">${esc(p.titulo)}</p><p class="check-step-desc">${esc(p.desc)}</p></div>` +
        `</div>` +
        `<div class="check-step-action"><a href="${esc(p.href)}" class="btn ${p.feito ? 'btn-ghost' : 'btn-dark'} btn-sm">${esc(p.ctaLabel)}</a></div>` +
        `</li>`,
    )
    .join('');

  return `
    <section class="card checklist-card" id="checklist-ativacao" aria-label="Checklist de ativação">
      <div class="checklist-head">
        <div>
          <h3>Ative sua operação de pagamentos</h3>
          <p class="small muted mt8">Complete os passos abaixo para começar a receber e acompanhar seu extrato aqui.</p>
        </div>
        <span class="checklist-progress">${concluidos} de ${passos.length} concluídos</span>
      </div>
      <ol class="checklist">${itens}</ol>
    </section>`;
}

export function renderDashboardPage(data: DashboardViewData): string {
  const { stats } = data;
  const semVendas = stats.vendasQtd === 0 && stats.vendasRecentes.length === 0;
  const ativacao: AtivacaoStatus = data.ativacao ?? {
    provedorConfigurado: data.lojista.ambiente.tom !== 'bad',
    temProduto: false,
    temVenda: !semVendas,
    temWebhook: false,
  };

  const bruto = stats.brutoCentavos;
  const taxas = stats.taxasCentavos;
  const liquido = bruto - taxas - stats.reembolsosCentavos;
  const ticketMedio = stats.vendasQtd > 0 ? Math.round(bruto / stats.vendasQtd) : 0;
  const delta =
    stats.variacaoPct === null
      ? `bruto ${esc(formatBrlCentavos(bruto))} · taxas ${esc(formatBrlCentavos(taxas))}`
      : `${stats.variacaoPct >= 0 ? '▲' : '▼'} ${formatPct(Math.abs(stats.variacaoPct))} vs. mês anterior · taxas ${esc(formatBrlCentavos(taxas))}`;

  const topbarExtra =
    `<a href="/checkout" class="btn btn-primary" id="cta-nova-cobranca">Nova cobrança</a>` +
    renderOverflowMenu([
      { label: 'Ver faturas', href: '/faturas' },
      { label: 'Produtos e planos', href: '/planos' },
      { label: 'Conciliação', href: '/conciliacao' },
      { label: 'Configurações', href: '/configuracoes' },
    ]);

  let content: string;
  if (semVendas) {
    content = renderChecklistAtivacao(ativacao);
  } else {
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

    content = `
    <section class="card kpi-strip" aria-label="Indicadores do mês">
      <div class="kpi">
        <p class="kpi-label">Líquido no mês</p>
        <p class="kpi-value" id="kpi-liquido">${esc(formatBrlCentavos(liquido))}</p>
        <p class="kpi-delta muted mt8" id="kpi-taxas">${delta}</p>
      </div>
      <a class="kpi-link" href="/faturas?status=pendente">
        <p class="kpi-label">A receber</p>
        <p class="kpi-value" id="kpi-receber">${esc(formatBrlCentavos(stats.aReceberCentavos))}</p>
        <span class="kpi-cta">${stats.aReceberCentavos > 0 ? 'Ver pendentes →' : 'Tudo em dia'}</span>
      </a>
      <a class="kpi-link" href="/reembolso">
        <p class="kpi-label">Reembolsos</p>
        <p class="kpi-value" id="kpi-reembolsos">${esc(formatBrlCentavos(stats.reembolsosCentavos))}</p>
        <span class="kpi-cta">${stats.reembolsosQtd > 0 ? `${stats.reembolsosQtd} no mês →` : 'Nenhum no mês'}</span>
      </a>
      <a class="kpi-link" href="/planos">
        <p class="kpi-label">MRR · assinantes</p>
        <p class="kpi-value" id="kpi-mrr">${esc(formatBrlCentavos(stats.mrrCentavos))}</p>
        <span class="kpi-cta">${stats.assinantes} ativos · ${stats.vendasQtd} vendas (ticket ${esc(formatBrlCentavos(ticketMedio))})</span>
      </a>
    </section>

    <div class="grid grid-main mt16">
      <section class="card">
        <div class="card-head"><h3>Receita por dia</h3><span class="small muted">últimos 7 dias · total <strong style="color:var(--text)" id="total-7d">${esc(formatBrlCentavos(total7d))}</strong></span></div>
        <div class="chart" id="chart" role="img" aria-label="Receita por dia, de ${esc(primeiroDia)} a ${esc(ultimoDia)}">${chartHtml}</div>
        <hr class="hr-perf">
        <p class="kpi-label">Receita por método no mês</p>
        <div class="mixbar" id="mixbar" aria-hidden="true">${stats.porMetodo.map((m) => `<i style="flex:${m.pct}"></i>`).join('')}</div>
        <div class="mix-list" id="mix">${stats.porMetodo.map((m) => `<span>${renderMetodoBadge(m.metodo)} <b>${esc(formatBrlCentavos(m.valorCentavos))}</b> <span class="muted">(${esc(formatPct(m.pct))} · ${m.qtd})</span></span>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><h3>Resumo do extrato</h3><span class="info"><button type="button" aria-label="Sobre saldos">i</button><span class="pop">Líquido do mês: recebido menos taxas e reembolsos. A receber é o que ainda não foi pago (boletos, Pix em aberto e parcelas futuras).</span></span></div>
        <div class="kv"><span>Disponível para saque</span><b id="saldo-disp">${esc(formatBrlCentavos(Math.max(0, liquido)))}</b></div>
        <div class="kv"><span>A receber (boletos + parcelas)</span><b id="saldo-rec">${esc(formatBrlCentavos(stats.aReceberCentavos))}</b></div>
        <div class="kv"><span>Taxas do mês</span><b id="saldo-taxas">− ${esc(formatBrlCentavos(taxas))}</b></div>
        <div class="kv"><span>Reembolsos (${stats.reembolsosQtd})</span><b id="saldo-reemb">− ${esc(formatBrlCentavos(stats.reembolsosCentavos))}</b></div>
        <div class="hr-perf"></div>
        <div class="kv"><span><strong>Líquido do mês</strong></span><b id="saldo-liq">${esc(formatBrlCentavos(liquido))}</b></div>
        <a href="/conciliacao" class="btn btn-ghost btn-block mt16">Conferir conciliação →</a>
      </section>
    </div>

    <section class="card mt16">
      <div class="card-head"><h3>Últimas vendas</h3><a href="/faturas" class="link-accent">Ver todas as faturas →</a></div>
      <div class="table-wrap">
        <table class="t-stack">
          <thead><tr><th>Cliente</th><th>Item</th><th>Método</th><th>Status</th><th class="num">Valor</th><th>Quando</th><th></th></tr></thead>
          <tbody id="vendas-body">${vendasRows}</tbody>
        </table>
      </div>
    </section>`;
  }

  return renderAppShell({
    title: 'Receitas',
    active: 'dashboard',
    nomeLoja: data.lojista.nomeLoja,
    ambiente: data.lojista.ambiente,
    topbarTitle: 'Receitas',
    topbarSub: semVendas
      ? `${esc(data.lojista.nomeLoja)} · primeiros passos para começar a cobrar.`
      : `${esc(data.lojista.nomeLoja)} · mês corrente · valores em reais com taxas separadas.`,
    topbarExtra,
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
