import { formatBrlCentavos } from '../billing/money';
import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

export interface ProdutoViewItem {
  id: string;
  slug: string;
  nome: string;
  descricao: string;
  precoCentavos: number;
  ciclo: string;
  assinantesQtd: number;
  destaque: number;
}

export interface AssinaturaViewItem {
  id: string;
  clienteRef: string;
  clienteNome: string;
  desdeLabel: string;
  proximoCiclo: string;
  precoCentavos: number;
  status: string;
}

export function renderPlanosPage(
  lojista: LojistaContext,
  produtosLista: ProdutoViewItem[],
  assinaturasLista: AssinaturaViewItem[],
): string {
  const planosCards = produtosLista
    .map((p) => {
      const cta =
        p.slug === 'clube'
          ? `<button type="button" class="btn btn-primary btn-block" data-plano="clube">Assinar ${esc(formatBrlCentavos(p.precoCentavos))}/mês</button>`
          : `<a href="/checkout" class="btn btn-ghost btn-block">Comprar por ${esc(formatBrlCentavos(p.precoCentavos))}</a>`;
      return (
        `<article class="card"><div class="flex-between"><h3>${esc(p.nome)}</h3>${p.destaque ? '<span class="tag tag-ok">Mais vendido</span>' : ''}</div>` +
        `<p class="kpi-value mt8">${esc(formatBrlCentavos(p.precoCentavos))}<span class="small muted" style="font-weight:600"> /${esc(p.ciclo)}</span></p>` +
        `<p class="muted mt8" style="font-size:var(--t-1)">${esc(p.descricao)}</p>` +
        `<p class="small muted mt16">${p.assinantesQtd ? `${p.assinantesQtd} assinantes ativos` : 'Compra única · sem mensalidade'}</p>` +
        `<div class="mt16">${cta}</div></article>`
      );
    })
    .join('');

  const statusTag = (st: string) => {
    if (st === 'ativa') return '<span class="tag tag-ok">Ativa</span>';
    if (st === 'atraso') return '<span class="tag tag-warn">Em atraso</span>';
    if (st === 'pausada') return '<span class="tag tag-neutral">Pausada</span>';
    return '<span class="tag tag-bad">Cancelada</span>';
  };

  const actionBtn = (a: AssinaturaViewItem) => {
    if (a.status === 'ativa') {
      return `<button type="button" class="btn btn-ghost btn-sm btn-act" data-sub-id="${esc(a.id)}" data-acao="pausar" data-nome="${esc(a.clienteNome)}">Pausar</button>`;
    }
    if (a.status === 'atraso') {
      return `<button type="button" class="btn btn-dark btn-sm btn-act" data-sub-id="${esc(a.id)}" data-acao="retentar" data-nome="${esc(a.clienteNome)}">Tentar de novo</button>`;
    }
    return `<button type="button" class="btn btn-dark btn-sm btn-act" data-sub-id="${esc(a.id)}" data-acao="reativar" data-nome="${esc(a.clienteNome)}">Reativar</button>`;
  };

  const assinantesRows = assinaturasLista
    .map(
      (a) =>
        `<tr><td data-label="Assinante"><strong>${esc(a.clienteNome)}</strong><br><span class="mono small muted">${esc(a.clienteRef)}</span></td>` +
        `<td data-label="Desde">${esc(a.desdeLabel)}</td>` +
        `<td data-label="Próxima cobrança">${esc(a.proximoCiclo)}</td>` +
        `<td data-label="Status">${statusTag(a.status)}</td>` +
        `<td data-label="Mensalidade" class="num"><strong>${esc(formatBrlCentavos(a.precoCentavos))}</strong></td>` +
        `<td class="right">${actionBtn(a)}</td></tr>`,
    )
    .join('');

  const planoLabel =
    lojista.planoId === 'empresarial'
      ? 'Empresarial — demonstração'
      : lojista.planoId === 'starter'
        ? 'Starter — demonstração'
        : 'Pro — demonstração';
  const planoValor = lojista.planoId === 'empresarial' ? 'R$ 199,00/mês' : 'R$ 49,00/mês';

  const content = `
    <div class="grid grid-3" id="planos-grid">${planosCards}</div>

    <section class="card mt16">
      <div class="card-head"><h3>Assinantes do Clube Aurora</h3><span class="chip">86 ativos · 2 em atraso</span></div>
      <div class="table-wrap"><table class="t-stack">
        <thead><tr><th>Assinante</th><th>Desde</th><th>Próxima cobrança</th><th>Status</th><th class="num">Mensalidade</th><th></th></tr></thead>
        <tbody id="assinantes-body">${assinantesRows}</tbody>
      </table></div>
      <p class="small muted mt16">Assinatura em atraso: a Fita tenta a cobrança de novo em 3 dias e avisa o assinante por e-mail. Depois de 3 tentativas, a assinatura é cancelada — nunca sem aviso.</p>
    </section>

    <section class="card mt16">
      <div class="card-head"><h3>Minha assinatura como lojista</h3><span class="info"><button type="button" aria-label="Sobre o plano da loja">i</button><span class="pop">A ${esc(lojista.nomeLoja)} assina a Fita para vender. Trocar de plano gera pró-rata: você paga só a diferença dos dias restantes.</span></span></div>
      <div class="flex-between flex-wrap">
        <div>
          <p class="kpi-label">Plano atual</p>
          <p id="plano-atual-nome" style="font-size:var(--t2);font-weight:800">${esc(planoLabel)}</p>
          <p class="muted small" id="plano-atual-sub">${planoValor} · renova em ${esc(lojista.proximaCobranca)} · ${esc(lojista.cartaoResumo)}</p>
        </div>
        <div class="flex flex-wrap">
          <button type="button" class="btn btn-dark" id="btn-trocar">Trocar de plano</button>
          <button type="button" class="btn btn-danger" id="btn-cancelar">Cancelar assinatura</button>
        </div>
      </div>
    </section>`;

  const extraModals = `
    <div class="modal-backdrop" id="modal-trocar" role="dialog" aria-modal="true" aria-labelledby="mt-t">
      <div class="modal">
        <h3 id="mt-t">Trocar para o Empresarial?</h3>
        <p class="muted">De R$ 49,00 para <strong style="color:var(--text)">R$ 199,00/mês</strong> (valores de demonstração). O pró-rata é de <strong style="color:var(--text)">R$ 105,48</strong> pelos 22 dias restantes de dezembro — cobrado agora, e a próxima fatura já vem cheia.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Manter o Pro</button>
          <button type="button" class="btn btn-primary" id="confirm-trocar">Trocar e pagar R$ 105,48</button>
        </div>
      </div>
    </div>
    <div class="modal-backdrop" id="modal-cancelar" role="dialog" aria-modal="true" aria-labelledby="mc-t">
      <div class="modal">
        <h3 id="mc-t">Cancelar a assinatura Pro?</h3>
        <p class="muted">Você continua vendendo até <strong style="color:var(--text)">31/dez/2026</strong> e pode reativar quando quiser — seus produtos, faturas e clientes continuam aqui. O cancelamento não apaga nada.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Voltar</button>
          <button type="button" class="btn btn-danger" id="confirm-cancelar">Cancelar no fim do ciclo</button>
        </div>
      </div>
    </div>`;

  return renderAppShell({
    title: 'Produtos e planos',
    active: 'planos',
    nomeLoja: lojista.nomeLoja,
    authenticated: lojista.authenticated,
    sidebarNote:
      'Valores de demonstração — preços definitivos configuráveis em config/planos.json.',
    topbarTitle: 'Produtos e planos',
    topbarSub:
      '86 assinantes ativos no Clube Aurora · MRR de R$ 4.214,00 · próxima cobrança em 01/jan/2027.',
    guardMessage:
      'Mudanças de plano estão travadas pelo guard em modo produção. Volte para o modo teste.',
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'planos' }),
    scripts: ['/js/app-pages.js'],
  });
}
