import type { LojistaContext } from '../types';
import { esc, renderAppShell, renderCombobox, renderOverflowMenu } from './layout';

export interface WebhookViewItem {
  id: string;
  eventoExternoId: string;
  origem: string;
  tipo: string;
  payloadJson: string;
  statusHttp: number;
  tentativas: number;
  horaLabel: string;
}

export function renderWebhooksPage(
  lojista: LojistaContext,
  eventosLista: WebhookViewItem[],
  appUrl: string,
): string {
  const entregues = eventosLista.filter((e) => e.statusHttp === 200).length;
  const falhos = eventosLista.length - entregues;

  const rows = eventosLista
    .map((e) => {
      const tag =
        e.statusHttp === 200
          ? '<span class="tag tag-ok">200 OK</span>'
          : '<span class="tag tag-bad">500 Erro</span>';
      const acao =
        e.statusHttp !== 200
          ? `<button type="button" class="btn btn-dark btn-sm" data-reenviar="${esc(e.eventoExternoId)}">Reenviar</button>`
          : '<span class="link-accent">Payload ›</span>';
      return (
        `<tr class="wh-row clicavel" tabindex="0" data-ev-id="${esc(e.eventoExternoId)}" data-origem="${esc(e.origem)}" data-status="${e.statusHttp === 200 ? 'entregues' : 'falhos'}" data-busca="${esc(`${e.tipo} ${e.eventoExternoId} ${e.origem}`.toLowerCase())}">` +
        `<td data-label="Evento"><span class="wh-ev"><strong class="mono small">${esc(e.tipo)}</strong><br><span class="mono small muted">${esc(e.eventoExternoId)}</span></span></td>` +
        `<td data-label="Origem">${esc(e.origem)}</td>` +
        `<td data-label="Status">${tag}</td>` +
        `<td class="num" data-label="Tentativas">${e.tentativas}</td>` +
        `<td class="muted small" data-label="Quando">${esc(e.horaLabel)}</td>` +
        `<td class="right">${acao}</td></tr>`
      );
    })
    .join('');

  const content =
    eventosLista.length === 0
      ? `<section class="card empty-state" id="wh-vazio">
          <div>
            <h3>Nenhum evento recebido ainda</h3>
            <p>Cadastre as URLs de webhook na Stripe e no Mercado Pago para acompanhar entregas assinadas e reenviar falhas aqui.</p>
          </div>
          <button type="button" class="btn btn-primary" data-open-endpoints>Ver endpoints</button>
        </section>`
      : `<section class="card">
          <div class="toolbar">
            <div class="toolbar-search">
              <input type="search" id="wh-busca" placeholder="Buscar por tipo ou ID do evento…" aria-label="Buscar eventos">
            </div>
            <div class="toolbar-select">
              ${renderCombobox({
                id: 'wh-origem',
                ariaLabel: 'Filtrar por origem',
                options: [
                  { value: 'todas', label: 'Todas origens' },
                  { value: 'Stripe', label: 'Stripe' },
                  { value: 'Mercado Pago', label: 'Mercado Pago' },
                ],
              })}
            </div>
            <div class="toolbar-select">
              ${renderCombobox({
                id: 'wh-status',
                ariaLabel: 'Filtrar por status',
                options: [
                  { value: 'todos', label: 'Todos os status' },
                  { value: 'entregues', label: 'Entregues (200)' },
                  { value: 'falhos', label: 'Falhos (500)' },
                ],
              })}
            </div>
          </div>
          <div class="active-filters" id="wh-filtros"></div>
          <div class="table-wrap">
            <table class="t-stack t-compact">
              <thead><tr><th>Evento</th><th>Origem</th><th>Status</th><th class="num" title="Tentativas">Tent.</th><th>Quando</th><th></th></tr></thead>
              <tbody id="wh-body">${rows}</tbody>
            </table>
          </div>
          <p class="small muted mt16" id="wh-count">${eventosLista.length} ${eventosLista.length === 1 ? 'evento' : 'eventos'} · clique em uma linha para inspecionar o JSON.</p>
        </section>`;

  const extraModals = `
    <div class="modal-backdrop" id="modal-endpoints" role="dialog" aria-modal="true" aria-labelledby="me-t">
      <div class="modal">
        <h3 id="me-t">Endpoints de webhook</h3>
        <p class="small muted mb16">Cadastre estas URLs nos painéis dos provedores. As assinaturas HMAC-SHA256 são validadas com <span class="mono">STRIPE_WEBHOOK_SECRET</span> e <span class="mono">MP_WEBHOOK_SECRET</span>.</p>
        <div class="field">
          <label for="wh-url">Stripe</label>
          <div class="flex">
            <input id="wh-url" readonly value="${esc(appUrl)}/webhooks/stripe" style="font-family:var(--mono);font-size:12px">
            <button type="button" class="btn btn-dark btn-sm" id="btn-copiar-url">Copiar</button>
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="wh-url-mp">Mercado Pago</label>
          <div class="flex">
            <input id="wh-url-mp" readonly value="${esc(appUrl)}/webhooks/mercadopago" style="font-family:var(--mono);font-size:12px">
            <button type="button" class="btn btn-dark btn-sm" id="btn-copiar-url-mp">Copiar</button>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Fechar</button>
          <a href="/configuracoes" class="btn btn-primary">Configurar chaves</a>
        </div>
      </div>
    </div>`;

  const topbarExtra =
    `<button type="button" class="btn btn-primary" id="btn-ver-endpoints" data-open-endpoints>Ver endpoints</button>` +
    renderOverflowMenu([
      { label: 'Configurar chaves', href: '/configuracoes' },
      { label: 'Nova cobrança', href: '/checkout' },
    ]);

  return renderAppShell({
    title: 'Webhooks',
    active: 'webhooks',
    nomeLoja: lojista.nomeLoja,
    ambiente: lojista.ambiente,
    topbarTitle: 'Webhooks',
    topbarSub:
      eventosLista.length === 0
        ? 'Entregas assinadas de Stripe e Mercado Pago com idempotência no D1.'
        : `${eventosLista.length} evento(s) · ${entregues} entregues · ${falhos > 0 ? `${falhos} falho(s) aguardando reenvio.` : 'nenhuma falha pendente.'}`,
    topbarExtra,
    content,
    extraModals,
    bootstrapJson: JSON.stringify({ page: 'webhooks', eventos: eventosLista }),
    scripts: ['/js/app-pages.js'],
  });
}
