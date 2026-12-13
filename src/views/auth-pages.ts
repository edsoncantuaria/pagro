import { FAVICON, esc } from './layout';

function authShell(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)} — Pagro</title>
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/css/pagro.css">
</head>
<body>
<main class="auth-wrap">
  <div class="auth-card">
    <div class="center mb24">
      <a href="/" class="flex" style="justify-content:center;gap:12px">
        <span class="brand-mark">P</span>
        <span style="text-align:left"><span class="brand-name">PAGRO</span><br><span class="brand-sub">Starter de pagamentos</span></span>
      </a>
    </div>
    ${body}
    <p class="center small muted mt24"><a href="/" style="color:var(--ink);font-weight:800;text-decoration:underline">← Voltar para o início</a></p>
  </div>
</main>
<script src="/js/ui-select.js"></script>
<script src="/js/pagro.js"></script>
<script src="/js/auth.js"></script>
</body>
</html>`;
}

export function renderLoginPage(): string {
  return authShell(
    'Entrar',
    `<section class="card">
      <div class="card-head"><h3>Acesso do lojista</h3></div>
      <form id="form-login" novalidate>
        <div class="field" id="f-email">
          <label for="email">E-mail</label>
          <input id="email" name="email" type="email" autocomplete="email" placeholder="voce@sualoja.exemplo" required>
          <p class="err-msg">Informe um e-mail válido.</p>
        </div>
        <div class="field" id="f-senha">
          <label for="senha">Senha</label>
          <input id="senha" name="senha" type="password" autocomplete="current-password" placeholder="Sua senha" required>
          <p class="err-msg">Informe sua senha.</p>
        </div>
        <p class="small" id="auth-err" style="color:var(--falhou);margin-bottom:12px" hidden role="alert"></p>
        <button type="submit" class="btn btn-primary btn-block" id="btn-login">Entrar na Pagro <span class="arrow">→</span></button>
      </form>
      <div class="hr-perf"></div>
      <div class="flex-between small">
        <a href="/recuperar" class="muted">Esqueci minha senha</a>
        <a href="/cadastro" style="color:var(--pago);font-weight:700">Criar conta de lojista →</a>
      </div>
    </section>`,
  );
}

export function renderCadastroPage(): string {
  return authShell(
    'Criar conta',
    `<section class="card">
      <div class="card-head"><h3>Cadastro de lojista</h3></div>
      <form id="form-cadastro" novalidate>
        <div class="field" id="f-nome-loja">
          <label for="nome-loja">Nome da loja</label>
          <input id="nome-loja" name="nomeLoja" type="text" placeholder="Ex.: Cafeteria Sul" required>
          <p class="err-msg">Informe o nome da sua loja.</p>
        </div>
        <div class="field" id="f-email">
          <label for="email">E-mail</label>
          <input id="email" name="email" type="email" autocomplete="email" placeholder="voce@sualoja.exemplo" required>
          <p class="err-msg">Informe um e-mail válido.</p>
        </div>
        <div class="field" id="f-senha">
          <label for="senha">Senha</label>
          <input id="senha" name="senha" type="password" autocomplete="new-password" placeholder="Mínimo de 8 caracteres" required>
          <p class="hint">Armazenada com PBKDF2-SHA256 (100.000 iterações).</p>
          <p class="err-msg">A senha precisa ter pelo menos 8 caracteres.</p>
        </div>
        <p class="small" id="auth-err" style="color:var(--falhou);margin-bottom:12px" hidden role="alert"></p>
        <button type="submit" class="btn btn-primary btn-block" id="btn-cadastro">Criar conta <span class="arrow">→</span></button>
      </form>
      <div class="hr-perf"></div>
      <p class="center small muted">Já tem conta? <a href="/login" style="color:var(--pago);font-weight:700">Entrar →</a></p>
    </section>`,
  );
}

export function renderRecuperarPage(): string {
  return authShell(
    'Recuperar senha',
    `<section class="card">
      <div class="card-head"><h3>Recuperar senha</h3><span class="chip">token único</span></div>
      <form id="form-recuperar" novalidate>
        <div class="field" id="f-email">
          <label for="email">E-mail cadastrado</label>
          <input id="email" name="email" type="email" autocomplete="email" placeholder="voce@sualoja.exemplo" required>
          <p class="err-msg">Informe um e-mail válido.</p>
        </div>
        <p class="small" id="auth-err" style="color:var(--falhou);margin-bottom:12px" hidden role="alert"></p>
        <p class="small" id="auth-ok" style="color:var(--pago);margin-bottom:12px" hidden role="status"></p>
        <button type="submit" class="btn btn-primary btn-block">Gerar link de recuperação <span class="arrow">→</span></button>
      </form>
      <div class="hr-perf"></div>
      <p class="center small muted"><a href="/login" style="color:var(--pago);font-weight:700">← Voltar para o login</a></p>
    </section>`,
  );
}

export function renderRedefinirPage(token: string): string {
  return authShell(
    'Redefinir senha',
    `<section class="card">
      <div class="card-head"><h3>Nova senha</h3><span class="chip">uso único</span></div>
      <form id="form-redefinir" novalidate>
        <input type="hidden" id="reset-token" value="${esc(token)}">
        <div class="field" id="f-senha">
          <label for="senha">Nova senha</label>
          <input id="senha" name="senha" type="password" autocomplete="new-password" placeholder="Mínimo de 8 caracteres" required>
          <p class="err-msg">A nova senha precisa ter pelo menos 8 caracteres.</p>
        </div>
        <p class="small" id="auth-err" style="color:var(--falhou);margin-bottom:12px" hidden role="alert"></p>
        <button type="submit" class="btn btn-primary btn-block">Salvar nova senha <span class="arrow">→</span></button>
      </form>
    </section>`,
  );
}

export function render404Page(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Papel rasgado — Pagro</title>
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/css/pagro.css">
</head>
<body>
<main class="wrap" style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding-top:32px;padding-bottom:32px">
  <div class="receipt torn" style="max-width:420px;width:100%">
    <h4>Pagro — Recibo</h4>
    <div class="r-dash"></div>
    <div class="r-line"><span>Página</span><span>não encontrada</span></div>
    <div class="r-line"><span>Código</span><span>404</span></div>
    <div class="r-dash"></div>
    <div class="r-total"><span>Total desta página</span><span>R$ 0,00</span></div>
    <p class="r-center mt16">O papel acabou antes dessa linha. Volte ao painel e imprima de novo.</p>
    <p class="center mt16"><span class="stamp red animate tag-estado">Não encontrada</span></p>
    <div class="r-actions"><a href="/dashboard" class="btn btn-primary btn-sm">Voltar ao painel</a><a href="/" class="btn btn-ghost btn-sm">Ir para o início</a></div>
  </div>
</main>
</body>
</html>`;
}
