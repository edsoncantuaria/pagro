import { formatBrlCentavos } from '../billing/money';
import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderCombobox, renderOverflowMenu } from './layout';

export interface ProdutoViewItem {
  id: string;
  slug: string;
  nome: string;
  descricao: string;
  precoCentavos: number;
  ciclo: string;
  assinantesQtd: number;
  destaque: number;
  imagem?: string | null;
}

export interface AssinaturaViewItem {
  id: string;
  planoId: string;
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
  const ativas = (produtoId: string) =>
    assinaturasLista.filter((a) => a.planoId === produtoId && a.status === 'ativa').length;
  const planosCards = produtosLista
    .map((p) => {
      const recorrente = p.ciclo !== 'único';
      const cta = recorrente
        ? `<button type="button" class="btn btn-dark btn-block" data-plano="${esc(p.id)}">Assinar ${esc(formatBrlCentavos(p.precoCentavos))}/${esc(p.ciclo)}</button>`
        : `<a href="/checkout?produto=${encodeURIComponent(p.slug)}" class="btn btn-ghost btn-block">Cobrar ${esc(formatBrlCentavos(p.precoCentavos))}</a>`;
      return (
        `<article class="card">${p.imagem ? `<img class="produto-foto" src="${esc(p.imagem)}" alt="Foto de ${esc(p.nome)}">` : ''}<div class="flex-between"><h3>${esc(p.nome)}</h3>${p.destaque ? '<span class="chip">Destaque</span>' : ''}</div>` +
        `<p class="kpi-value mt8">${esc(formatBrlCentavos(p.precoCentavos))}<span class="small muted" style="font-weight:500"> /${esc(p.ciclo)}</span></p>` +
        `<p class="muted mt8" style="font-size:var(--t-1)">${esc(p.descricao)}</p>` +
        `<p class="small muted mt16">${recorrente ? `${ativas(p.id)} assinantes ativos` : 'Compra única · sem mensalidade'}</p>` +
        `<div class="mt16">${cta}</div></article>`
      );
    })
    .join('');

  const statusTag = (st: string) => {
    if (st === 'ativa') return '<span class="tag tag-ok">Ativa</span>';
    if (st === 'atraso') return '<span class="tag tag-warn">Em atraso</span>';
    if (st === 'pendente') return '<span class="tag tag-warn">Aguardando confirmação</span>';
    if (st === 'pausada') return '<span class="tag tag-neutral">Pausada</span>';
    if (st === 'cancelada_fim_ciclo')
      return '<span class="tag tag-warn">Cancela no fim do ciclo</span>';
    return '<span class="tag tag-neutral">Cancelada</span>';
  };

  const botao = (a: AssinaturaViewItem, acao: string, rotulo: string, classe: string) =>
    `<button type="button" class="btn ${classe} btn-sm btn-act" data-sub-id="${esc(a.id)}" data-acao="${acao}" data-nome="${esc(a.clienteNome)}">${rotulo}</button>`;
  const actionBtn = (a: AssinaturaViewItem) => {
    if (a.status === 'ativa') {
      return `${botao(a, 'pausar', 'Pausar', 'btn-ghost')} ${botao(a, 'cancelar', 'Cancelar', 'btn-ghost')}`;
    }
    if (a.status === 'atraso') return botao(a, 'retentar', 'Tentar de novo', 'btn-dark');
    if (a.status === 'pausada' || a.status === 'cancelada_fim_ciclo') {
      return botao(a, 'reativar', 'Reativar', 'btn-dark');
    }
    return '<span class="small muted">—</span>';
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
  const emAtraso = assinaturasLista.filter((a) => a.status === 'atraso').length;
  const totalAtivas = assinaturasLista.filter((a) => a.status === 'ativa').length;
  const mrr = assinaturasLista
    .filter((a) => a.status === 'ativa')
    .reduce((acc, a) => acc + a.precoCentavos, 0);

  const produtosSection =
    produtosLista.length === 0
      ? `<section class="card empty-state" id="planos-vazio">
          <div>
            <h3>Nenhum produto cadastrado</h3>
            <p>Cadastre um produto de compra única ou plano mensal para começar a cobrar no checkout.</p>
          </div>
          <button type="button" class="btn btn-primary" data-open-produto>Novo produto</button>
        </section>`
      : `<div class="grid grid-3" id="planos-grid">${planosCards}</div>`;

  const assinantesSection =
    assinaturasLista.length > 0
      ? `<section class="card mt16">
          <div class="card-head"><h3>Assinantes</h3><span class="chip">${totalAtivas} ativos · ${emAtraso} em atraso</span></div>
          <div class="table-wrap"><table class="t-stack">
            <thead><tr><th>Assinante</th><th>Desde</th><th>Próxima cobrança</th><th>Status</th><th class="num">Mensalidade</th><th></th></tr></thead>
            <tbody id="assinantes-body">${assinantesRows}</tbody>
          </table></div>
          <p class="small muted mt16">Assinatura em atraso: a Stripe retenta pelas regras da sua conta; “Tentar de novo” força uma nova tentativa agora.</p>
        </section>`
      : '';

  const content = `${produtosSection}${assinantesSection}`;

  const extraModals = `
    <div class="modal-backdrop" id="modal-produto" role="dialog" aria-modal="true" aria-labelledby="mp-t">
      <div class="modal">
        <h3 id="mp-t">Novo produto</h3>
        <form id="form-produto">
          <div class="input-row">
            <div class="field"><label for="pr-nome">Nome</label><input id="pr-nome" required maxlength="80"></div>
            <div class="field"><label for="pr-preco">Preço (R$)</label><input id="pr-preco" type="number" step="0.01" min="0.5" required></div>
          </div>
          <div class="input-row">
            <div class="field"><label for="pr-desc">Descrição</label><input id="pr-desc" maxlength="200"></div>
            <div class="field"><label for="pr-ciclo">Cobrança</label>${renderCombobox({
              id: 'pr-ciclo',
              ariaLabel: 'Cobrança',
              options: [
                { value: 'único', label: 'Compra única' },
                { value: 'mês', label: 'Assinatura mensal' },
              ],
            })}</div>
          </div>
          <div class="field"><span class="field-label" id="pr-foto-label">Foto do produto</span>
            <div class="foto-campo"><img id="pr-foto-preview" class="produto-foto-preview" alt="" hidden>
            <label class="btn btn-ghost btn-sm" for="pr-foto">Escolher foto</label>
            <span class="hint" id="pr-foto-nome">PNG, JPEG ou WebP; a imagem é reduzida antes de salvar.</span></div>
            <input id="pr-foto" type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" aria-labelledby="pr-foto-label"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
            <button type="submit" class="btn btn-primary">Cadastrar produto</button>
          </div>
        </form>
      </div>
    </div>

    <div class="modal-backdrop" id="modal-assinar" role="dialog" aria-modal="true" aria-labelledby="ma-t">
      <div class="modal">
        <h3 id="ma-t">Nova assinatura</h3>
        <p class="muted">Informe quem vai assinar. O cartão é digitado no checkout seguro da Stripe.</p>
        <div class="field mt16"><label for="as-nome">Nome do assinante</label><input id="as-nome" autocomplete="name"></div>
        <div class="field"><label for="as-email">E-mail do assinante</label><input id="as-email" type="email" autocomplete="email"></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Voltar</button>
          <button type="button" class="btn btn-primary" id="confirm-assinar">Ir para o pagamento</button>
        </div>
      </div>
    </div>`;

  const topbarExtra =
    `<button type="button" class="btn btn-primary" id="btn-novo-produto" data-open-produto>Novo produto</button>` +
    renderOverflowMenu([{ label: 'Nova cobrança', href: '/checkout' }]);

  return renderAppShell({
    title: 'Produtos e planos',
    active: 'planos',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    topbarTitle: 'Produtos e planos',
    topbarSub: `${produtosLista.length} item(ns) · ${totalAtivas} assinantes ativos · MRR de ${esc(formatBrlCentavos(mrr))}.`,
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'planos' }),
    scripts: ['/js/app-pages.js'],
  });
}
