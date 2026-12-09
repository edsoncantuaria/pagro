export const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%2314663D'/%3E%3Ctext x='16' y='22' font-family='monospace' font-size='15' font-weight='bold' text-anchor='middle' fill='%23FFFFFF'%3EF%3C/text%3E%3C/svg%3E";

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
  | 'configuracoes'
  | 'estados';

export interface AppShellOptions {
  title: string;
  active: ActiveNav;
  nomeLoja: string;
  authenticated: boolean;
  sidebarNote: string;
  topbarTitle: string;
  topbarSub: string;
  topbarExtra?: string;
  guardMessage: string;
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
  { id: 'estados', href: '/estados', icon: 'ic-estados', label: 'Estados' },
];

export function renderAppShell(opts: AppShellOptions): string {
  const renderNav = (items: typeof NAV_VENDAS) =>
    items
      .map(
        (n) =>
          `<a class="nav-item${opts.active === n.id ? ' active' : ''}" href="${n.href}"><span class="ni ic ${n.icon}"></span>${n.label}</a>`,
      )
      .join('');

  const authFooterLink = opts.authenticated
    ? `<button type="button" class="btn btn-ghost btn-sm btn-block mt8" id="btn-sair">Sair</button>`
    : `<a href="/login" class="small" style="display:inline-block;margin-top:8px;color:var(--mint);font-weight:700">Entrar / Criar conta →</a>`;

  const scriptTags = (opts.scripts ?? []).map((s) => `<script src="${s}"></script>`).join('\n');

  const bootstrap = opts.bootstrapJson
    ? `<script id="fita-data" type="application/json">${opts.bootstrapJson.replace(/</g, '\\u003c')}</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(opts.title)} — Fita</title>
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/css/fita.css">
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <a href="/" class="brand"><span class="brand-mark">F</span><span><span class="brand-name">FITA</span><br><span class="brand-sub">${esc(opts.nomeLoja)}</span></span></a>
    <p class="nav-sec">Vendas</p>
    ${renderNav(NAV_VENDAS)}
    <p class="nav-sec">Fechamento</p>
    ${renderNav(NAV_FECHAMENTO)}
    <div class="sidebar-foot">
      <span class="tag tag-warn">Modo teste</span>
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
        <div class="mode-switch" role="group" aria-label="Ambiente">
          <button type="button" class="mode-test" data-mode="teste" aria-pressed="true">TESTE</button>
          <button type="button" class="mode-prod" data-mode="producao" aria-pressed="false">PRODUÇÃO</button>
        </div>
        ${opts.topbarExtra ?? ''}
      </div>
    </div>

    <div class="guard-banner" role="alert">
      <span class="ic ic-guard"></span>
      <div><b>Modo produção ativo — guard ligado.</b><br><span class="muted" style="font-size:var(--t-1)">${esc(opts.guardMessage)}</span></div>
    </div>

    ${opts.content}
  </main>
</div>

${opts.extraModals ?? ''}

<div class="modal-backdrop" id="modal-prod" role="dialog" aria-modal="true" aria-labelledby="mp-t">
  <div class="modal">
    <h3 id="mp-t">Ligar o modo produção?</h3>
    <p class="muted">O modo produção usa chaves reais. O guard da Fita continua bloqueando qualquer cobrança real neste ambiente — você só vai ver o bloqueio funcionando.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close-modal>Continuar em teste</button>
      <button type="button" class="btn btn-danger" id="confirm-prod">Ligar produção</button>
    </div>
  </div>
</div>

<div class="modal-backdrop" id="modal-guard" role="dialog" aria-modal="true" aria-labelledby="mg-t">
  <div class="modal">
    <h3 id="mg-t"><span class="ic ic-guard"></span> Guard: cobrança bloqueada</h3>
    <p class="muted"><span id="guard-acao">Esta cobrança</span> não foi processada porque o modo produção está bloqueado pelo guard. Nenhum valor saiu da conta de ninguém.</p>
    <div class="modal-actions"><button type="button" class="btn btn-primary" data-close-modal>Entendi, voltar para teste</button></div>
  </div>
</div>

${bootstrap}
<script src="/js/fita.js"></script>
${scriptTags}
</body>
</html>`;
}
