import type { LojistaContext } from '../types';
import { esc, renderAppShell } from './layout';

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
  const primeiro = eventosLista[0];

  let primeiroJson = '{}';
  if (primeiro) {
    try {
      primeiroJson = JSON.stringify(JSON.parse(primeiro.payloadJson), null, 2);
    } catch {
      primeiroJson = primeiro.payloadJson;
    }
  }

  const rows = eventosLista
    .map((e, idx) => {
      const tag =
        e.statusHttp === 200
          ? '<span class="tag tag-ok">200 OK</span>'
          : '<span class="tag tag-bad">500 Erro</span>';
      const acao =
        e.statusHttp !== 200
          ? `<button type="button" class="btn btn-dark btn-sm" data-reenviar="${esc(e.eventoExternoId)}">Reenviar</button>`
          : '<span class="small muted">—</span>';
      return (
        `<tr class="wh-row${idx === 0 ? ' sel' : ''}" data-ev-id="${esc(e.eventoExternoId)}" data-origem="${esc(e.origem)}" data-status="${e.statusHttp === 200 ? 'entregues' : 'falhos'}">` +
        `<td data-label="Evento"><span class="wh-ev"><strong class="mono small">${esc(e.tipo)}</strong><br><span class="mono small muted">${esc(e.eventoExternoId)}</span></span></td>` +
        `<td data-label="Origem">${esc(e.origem)}</td>` +
        `<td data-label="Status">${tag}</td>` +
        `<td class="num" data-label="Tentativas">${e.tentativas}</td>` +
        `<td class="muted small" data-label="Quando">${esc(e.horaLabel)}</td>` +
        `<td class="right">${acao}</td></tr>`
      );
    })
    .join('');

  const content = `
    <div class="grid grid-wide">
      <section>
        <div class="card">
          <div class="card-head">
            <h3>Eventos recebidos</h3>
            <span class="chip" id="wh-count">${eventosLista.length} eventos</span>
          </div>

          <div class="filter-bar">
            <div class="pill-toggle" role="group" aria-label="Filtrar por origem">
              <button type="button" class="chip on" data-filtro-origem="todas">Todas origens</button>
              <button type="button" class="chip" data-filtro-origem="Stripe">Stripe</button>
              <button type="button" class="chip" data-filtro-origem="Mercado Pago">Mercado Pago</button>
            </div>
            <div class="pill-toggle" role="group" aria-label="Filtrar por status">
              <button type="button" class="chip on" data-filtro-status="todos">Todos</button>
              <button type="button" class="chip" data-filtro-status="entregues">Entregues</button>
              <button type="button" class="chip" data-filtro-status="falhos">Falhos</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="t-stack t-compact">
              <thead><tr><th>Evento</th><th>Origem</th><th>Status</th><th class="num" title="Tentativas">Tent.</th><th>Quando</th><th></th></tr></thead>
              <tbody id="wh-body">${rows}</tbody>
            </table>
          </div>
          <p class="small muted mt16">Clique numa linha para inspecionar o payload JSON.</p>
        </div>

        <div class="card mt16" id="wh-detail">
          <div class="card-head">
            <h3 id="det-titulo">${primeiro ? esc(primeiro.tipo) : 'Payload do evento'}</h3>
            <span class="mono small muted" id="det-meta">${primeiro ? `${esc(primeiro.eventoExternoId)} · ${esc(primeiro.origem)} · HTTP ${primeiro.statusHttp} · ${esc(primeiro.horaLabel)}` : ''}</span>
          </div>
          <pre class="json-box" id="det-json">${esc(primeiroJson)}</pre>
        </div>
      </section>

      <aside>
        <div class="card">
          <div class="card-head">
            <h3>Endpoint configurado</h3>
            <span class="info"><button type="button" aria-label="Sobre idempotência e assinatura">i</button><span class="pop"><strong>Assinatura:</strong> valide o cabeçalho HMAC com o segredo antes de confiar no payload.<br><br><strong>Idempotência:</strong> guarde o <code>id</code> do evento no banco para que um reenvio nunca processe a mesma venda duas vezes.</span></span>
          </div>

          <div class="field">
            <label for="wh-url">URL de destino (Stripe)</label>
            <div class="flex">
              <input id="wh-url" readonly value="${esc(appUrl)}/webhooks/stripe" style="font-family:var(--mono);font-size:var(--t-2)">
              <button type="button" class="btn btn-dark btn-sm" id="btn-copiar-url">Copiar</button>
            </div>
            <p class="hint">Endpoint real em execução local para webhooks Stripe.</p>
          </div>

          <div class="field">
            <label for="wh-secret">Segredo de assinatura (exemplo)</label>
            <div class="flex">
              <input id="wh-secret" readonly value="whsec_exemplo••••" style="font-family:var(--mono);font-size:var(--t-2)">
              <button type="button" class="btn btn-dark btn-sm" id="btn-copiar-sec">Copiar</button>
            </div>
            <p class="hint">Valor fictício de demonstração, nunca usado em produção.</p>
          </div>

          <div class="hr-perf"></div>
          <div class="kv"><span>Timeout</span><b>10 segundos</b></div>
          <div class="kv"><span>Reenvio automático</span><b>Exponencial (até 3×)</b></div>
          <div class="kv"><span>Verificação</span><b style="color:var(--mint)">HMAC-SHA256</b></div>
          <a href="/configuracoes" class="btn btn-ghost btn-block mt16">Gerenciar chaves e URLs <span class="arrow">→</span></a>
        </div>
      </aside>
    </div>`;

  return renderAppShell({
    title: 'Webhooks',
    active: 'webhooks',
    nomeLoja: lojista.nomeLoja,
    authenticated: lojista.authenticated,
    sidebarNote: 'Eventos de Stripe e Mercado Pago com idempotência no D1.',
    topbarTitle: 'Webhooks',
    topbarSub: `${eventosLista.length} eventos recentes · ${entregues} entregues (200) · ${falhos > 0 ? `${falhos} falho (500) aguardando reenvio.` : 'nenhuma falha pendente.'}`,
    guardMessage:
      'O guard impede chamadas externas de produção; reenvios locais seguem em modo teste.',
    content,
    bootstrapJson: JSON.stringify({ page: 'webhooks', eventos: eventosLista }),
    scripts: ['/js/app-pages.js'],
  });
}
