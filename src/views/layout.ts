export const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23B7791F'/%3E%3Cpath d='M7 4H25V25L22 28L19 25L16 28L13 25L10 28L7 25Z' fill='%23FBF3DF'/%3E%3Ctext x='16' y='20' font-family='Arial,Helvetica,sans-serif' font-weight='900' font-size='15' text-anchor='middle' fill='%23241A08'%3EP%3C/text%3E%3C/svg%3E";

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

export interface AppShellOptions {
  title: string;
  active: ActiveNav;
  nomeLoja: string;
  ambiente: { rotulo: string; tom: 'ok' | 'warn' | 'bad' };
  sidebarNote: string;
  topbarTitle: string;
  topbarSub: string;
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

  const authFooterLink = `<button type="button" class="btn btn-ghost btn-sm btn-block mt8" id="btn-sair">Sair</button>`;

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
      <span class="tag tag-${opts.ambiente.tom}">${esc(opts.ambiente.rotulo)}</span>
      <p class="mt8">${esc(opts.sidebarNote)}</p>
      ${authFooterLink}
    </div>
  </aside>

  <main class="main">
    <div class="topbar">
      <div>
        <h1>${esc(opts.topbarTitle)}</h1>
        <p class="page-sub" id="page-sub">${opts.topbarSub}</p>
      </div>
      <div class="flex flex-wrap">
        ${opts.topbarExtra ?? ''}
      </div>
    </div>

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
