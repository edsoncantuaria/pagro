export const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23B7791F'/%3E%3Cpolygon points='5,4 27,4 27,25 23,28 19,25 16,28 13,25 9,28 5,25' fill='%23FBF3DF'/%3E%3Ctext x='10.5' y='21' font-family='Arial,sans-serif' font-weight='800' font-size='16' fill='%23241A08'%3EP%3C/text%3E%3C/svg%3E";

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMetodoBadge(label: string, kind?: string): string {
  const k = kind ?? (/^pix/i.test(label) ? 'pix' : /^boleto/i.test(label) ? 'boleto' : 'cartao');
  return `<span class="met met-${esc(k)}"><i></i>${esc(label)}</span>`;
}

export type ActiveNav =
  | 'dashboard'
  | 'checkout'
  | 'planos'
  | 'faturas'
  | 'reembolso'
  | 'conciliacao'
  | 'webhooks'
  | 'configuracoes';

export interface OverflowMenuItem {
  label: string;
  href?: string;
  id?: string;
  attrs?: string;
  danger?: boolean;
}

export function renderOverflowMenu(items: OverflowMenuItem[], ariaLabel = 'Mais ações'): string {
  if (items.length === 0) return '';
  const body = items
    .map((item) => {
      const cls = `ui-menu-item${item.danger ? ' danger' : ''}`;
      const idAttr = item.id ? ` id="${esc(item.id)}"` : '';
      const extra = item.attrs ? ` ${item.attrs}` : '';
      if (item.href) {
        return `<a role="menuitem" class="${cls}" href="${esc(item.href)}"${idAttr}${extra}>${esc(item.label)}</a>`;
      }
      return `<button type="button" role="menuitem" class="${cls}"${idAttr}${extra}>${esc(item.label)}</button>`;
    })
    .join('');
  return `<div class="ui-menu"><button type="button" class="btn btn-ghost ui-menu-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(ariaLabel)}">…</button><div class="ui-menu-list" role="menu" hidden>${body}</div></div>`;
}

export interface ComboboxOption {
  value: string;
  label: string;
  group?: string;
}

export interface ComboboxOptions {
  id: string;
  ariaLabel: string;
  options: ComboboxOption[];
  value?: string;
  name?: string;
}

export function renderCombobox(opts: ComboboxOptions): string {
  const firstVal = opts.options[0]?.value ?? '';
  const selectedVal = opts.value !== undefined ? opts.value : firstVal;
  const selectedOpt = opts.options.find((o) => o.value === selectedVal) ??
    opts.options[0] ?? { value: '', label: '' };
  const listId = `${opts.id}-list`;

  let lastGroup: string | undefined;
  const itemsHtml = opts.options
    .map((o) => {
      let groupHtml = '';
      if (o.group && o.group !== lastGroup) {
        lastGroup = o.group;
        groupHtml = `<li role="presentation" class="ui-select-group">${esc(o.group)}</li>`;
      }
      const isSelected = o.value === selectedOpt.value;
      return `${groupHtml}<li role="option" tabindex="-1" data-value="${esc(o.value)}" aria-selected="${isSelected ? 'true' : 'false'}"${isSelected ? ' class="selected"' : ''}>${esc(o.label)}</li>`;
    })
    .join('');

  const nameAttr = opts.name ? ` name="${esc(opts.name)}"` : '';
  return (
    `<div class="ui-select" data-ui-combobox data-label="${esc(opts.ariaLabel)}">` +
    `<input type="hidden" id="${esc(opts.id)}"${nameAttr} value="${esc(selectedOpt.value)}">` +
    `<button type="button" class="ui-select-btn" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${esc(listId)}" aria-label="${esc(opts.ariaLabel)}: ${esc(selectedOpt.label)}">` +
    `<span class="ui-select-text">${esc(selectedOpt.label)}</span>` +
    `<span class="ui-select-caret" aria-hidden="true"></span>` +
    `</button>` +
    `<ul class="ui-select-list" id="${esc(listId)}" role="listbox" aria-label="${esc(opts.ariaLabel)}" hidden>${itemsHtml}</ul>` +
    `</div>`
  );
}

export interface AppShellOptions {
  title: string;
  active: ActiveNav;
  nomeLoja: string;
  ambiente: { rotulo: string; tom: 'ok' | 'warn' | 'bad' };
  sidebarNote?: string;
  topbarTitle: string;
  topbarTitleExtra?: string;
  topbarSub?: string;
  topbarExtra?: string;
  content: string;
  extraModals?: string;
  scripts?: string[];
  bootstrapJson?: string;
}

const NAV_VENDAS: Array<{ id: ActiveNav; href: string; icon: string; label: string }> = [
  { id: 'dashboard', href: '/dashboard', icon: 'ic-receitas', label: 'Receitas' },
  { id: 'checkout', href: '/checkout', icon: 'ic-checkout', label: 'Checkout' },
  { id: 'planos', href: '/planos', icon: 'ic-planos', label: 'Produtos e planos' },
  { id: 'faturas', href: '/faturas', icon: 'ic-faturas', label: 'Faturas e recibos' },
  { id: 'reembolso', href: '/reembolso', icon: 'ic-reembolso', label: 'Reembolsos' },
];

const NAV_FECHAMENTO: Array<{ id: ActiveNav; href: string; icon: string; label: string }> = [
  { id: 'conciliacao', href: '/conciliacao', icon: 'ic-conc', label: 'Conciliação' },
  { id: 'webhooks', href: '/webhooks', icon: 'ic-webhook', label: 'Webhooks' },
  { id: 'configuracoes', href: '/configuracoes', icon: 'ic-config', label: 'Configurações' },
];

export function renderAppShell(opts: AppShellOptions): string {
  const renderNav = (items: typeof NAV_VENDAS) =>
    items
      .map(
        (n) =>
          `<a class="nav-item${opts.active === n.id ? ' active' : ''}" href="${n.href}"><span class="ni ic ${n.icon}"></span>${n.label}</a>`,
      )
      .join('');

  const authFooterLink = `<button type="button" class="btn btn-ghost btn-sm btn-block" id="btn-sair">Sair</button>`;
  const envBadge =
    opts.ambiente.tom !== 'bad'
      ? `<div class="env-pill"><span class="status-dot ${opts.ambiente.tom}" aria-hidden="true"></span><span>${esc(opts.ambiente.rotulo)}</span></div>`
      : '';
  const actionBanner =
    opts.ambiente.tom === 'bad' && opts.active !== 'configuracoes'
      ? `<div class="action-banner" role="status" data-banner="sem-provedor"><div class="action-banner-body"><span class="status-dot bad" aria-hidden="true"></span><div><strong>Nenhum provedor configurado.</strong> <span class="muted">Defina as chaves da Stripe ou do Mercado Pago para receber cobranças.</span></div></div><a href="/configuracoes" class="btn btn-ghost btn-sm">Configurar provedores →</a></div>`
      : '';

  const scriptTags = (opts.scripts ?? []).map((s) => `<script src="${s}"></script>`).join('\n');

  const bootstrap = opts.bootstrapJson
    ? `<script id="pagro-data" type="application/json">${opts.bootstrapJson.replace(/</g, '\\u003c')}</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(opts.title)} — Pagro</title>
<meta name="theme-color" content="#B7791F">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/css/pagro.css">
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <a href="/" class="brand"><span class="brand-mark">P</span><span><span class="brand-name">PAGRO</span><br><span class="brand-sub">${esc(opts.nomeLoja)}</span></span></a>
    <p class="nav-sec">Vendas</p>
    ${renderNav(NAV_VENDAS)}
    <p class="nav-sec">Fechamento</p>
    ${renderNav(NAV_FECHAMENTO)}
    <div class="sidebar-foot">
      ${envBadge}
      ${authFooterLink}
    </div>
  </aside>

  <main class="main">
    <div class="topbar">
      <div>
        <div class="topbar-title-row"><h1>${esc(opts.topbarTitle)}</h1>${opts.topbarTitleExtra ?? ''}</div>
        ${opts.topbarSub ? `<p class="page-sub" id="page-sub">${opts.topbarSub}</p>` : ''}
      </div>
      <div class="topbar-actions">
        ${opts.topbarExtra ?? ''}
      </div>
    </div>

    ${actionBanner}
    ${opts.content}
  </main>
</div>

${opts.extraModals ?? ''}

${bootstrap}
<script src="/js/ui-select.js"></script>
<script src="/js/pagro.js"></script>
${scriptTags}
</body>
</html>`;
}
