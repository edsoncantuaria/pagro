import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import defaultTaxas from '../../config/taxas.json';
import {
  DEFAULT_CHAVES,
  checkRateLimit,
  createId,
  createSession,
  destroySession,
  hashPassword,
  isValidEmail,
  randomHex,
  resolveLojista,
  sha256Hex,
  verifyPassword,
} from '../auth';
import { registrarEvento } from '../billing/audit';
import { getDb } from '../db/client';
import { lojistas, tokensReset } from '../db/schema';
import type { Env } from '../types';

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.get('/api/auth/me', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ authenticated: false }, 401);
  return c.json({
    authenticated: loj.authenticated,
    isDemo: loj.isDemo,
    nomeLoja: loj.nomeLoja,
    email: loj.authenticated ? loj.email : null,
    planoId: loj.planoId,
  });
});

authRoutes.post('/api/auth/cadastro', async (c) => {
  const db = getDb(c.env.DB);
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const allowed = await checkRateLimit(db, `cadastro:${ip}`, 15, 60_000);
  if (!allowed) return c.json({ ok: false, erro: 'Muitas tentativas. Aguarde um minuto.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const nomeLoja = String(body.nomeLoja ?? '').trim();
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  const senha = String(body.senha ?? '');

  if (nomeLoja.length < 2) {
    return c.json({ ok: false, erro: 'Informe o nome da sua loja.', campo: 'nome-loja' }, 400);
  }
  if (!isValidEmail(email)) {
    return c.json({ ok: false, erro: 'Informe um e-mail válido.', campo: 'email' }, 400);
  }
  if (senha.length < 8) {
    return c.json(
      { ok: false, erro: 'A senha precisa ter pelo menos 8 caracteres.', campo: 'senha' },
      400,
    );
  }

  const existente = await db
    .select({ id: lojistas.id })
    .from(lojistas)
    .where(eq(lojistas.email, email))
    .limit(1);
  if (existente[0]) {
    return c.json({ ok: false, erro: 'Já existe uma conta com este e-mail.', campo: 'email' }, 409);
  }

  const id = createId('loj');
  const senhaHash = await hashPassword(senha);
  const nowIso = new Date().toISOString();

  await db.insert(lojistas).values({
    id,
    nomeLoja,
    email,
    senhaHash,
    planoId: 'starter',
    assinaturaStatus: 'ativa',
    proximaCobranca: '09/jan/2027',
    cartaoResumo: 'nenhum cartão salvo',
    taxasJson: JSON.stringify(defaultTaxas),
    chavesJson: JSON.stringify(DEFAULT_CHAVES),
    isDemo: 0,
    criadoEm: nowIso,
  });

  await createSession(c, db, id);
  await registrarEvento(db, {
    lojistaId: id,
    tipo: 'auth',
    acao: 'Conta criada',
    alvo: nomeLoja,
  });
  return c.json({ ok: true, redirect: '/dashboard' }, 201);
});

authRoutes.post('/api/auth/login', async (c) => {
  const db = getDb(c.env.DB);
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const allowed = await checkRateLimit(db, `login:${ip}`, 20, 60_000);
  if (!allowed) return c.json({ ok: false, erro: 'Muitas tentativas. Aguarde um minuto.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  const senha = String(body.senha ?? '');

  if (!isValidEmail(email) || !senha) {
    return c.json({ ok: false, erro: 'Informe e-mail e senha para entrar.' }, 400);
  }

  const rows = await db.select().from(lojistas).where(eq(lojistas.email, email)).limit(1);
  const user = rows[0];
  if (!user || !(await verifyPassword(senha, user.senhaHash))) {
    return c.json({ ok: false, erro: 'E-mail ou senha incorretos.' }, 401);
  }

  await createSession(c, db, user.id);
  await registrarEvento(db, {
    lojistaId: user.id,
    tipo: 'auth',
    acao: 'Login realizado',
    alvo: user.email,
  });
  return c.json({ ok: true, redirect: '/dashboard' });
});

authRoutes.post('/api/auth/logout', async (c) => {
  const db = getDb(c.env.DB);
  await destroySession(c, db);
  return c.json({ ok: true, redirect: '/login' });
});

authRoutes.post('/api/auth/recuperar', async (c) => {
  const db = getDb(c.env.DB);
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const allowed = await checkRateLimit(db, `recuperar:${ip}`, 10, 60_000);
  if (!allowed) return c.json({ ok: false, erro: 'Muitas tentativas. Aguarde um minuto.' }, 429);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  if (!isValidEmail(email)) {
    return c.json({ ok: false, erro: 'Informe um e-mail válido.', campo: 'email' }, 400);
  }

  const rows = await db.select().from(lojistas).where(eq(lojistas.email, email)).limit(1);
  const user = rows[0];
  if (user) {
    const token = randomHex(20);
    const tokenHash = await sha256Hex(token);
    const now = new Date();
    const expira = new Date(now.getTime() + 30 * 60_000);
    await db.insert(tokensReset).values({
      id: createId('rst'),
      lojistaId: user.id,
      tokenHash,
      usadoEm: null,
      expiraEm: expira.toISOString(),
      criadoEm: now.toISOString(),
    });
    const baseUrl = c.env.APP_URL ?? 'http://127.0.0.1:8788';
    // Em dev, o link de uso único vai SOMENTE para o log do servidor, nunca para a resposta/tela.
    console.warn(
      `[FITA DEV] Link de recuperação para ${email}: ${baseUrl}/redefinir?token=${token}`,
    );
  }

  return c.json({
    ok: true,
    mensagem:
      'Se este e-mail estiver cadastrado, enviamos instruções de recuperação (em dev, confira o log do servidor).',
  });
});

authRoutes.post('/api/auth/redefinir', async (c) => {
  const db = getDb(c.env.DB);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const token = String(body.token ?? '').trim();
  const novaSenha = String(body.senha ?? '');

  if (!token) {
    return c.json({ ok: false, erro: 'Token de recuperação ausente ou inválido.' }, 400);
  }
  if (novaSenha.length < 8) {
    return c.json(
      { ok: false, erro: 'A nova senha precisa ter pelo menos 8 caracteres.', campo: 'senha' },
      400,
    );
  }

  const tokenHash = await sha256Hex(token);
  const rows = await db
    .select()
    .from(tokensReset)
    .where(eq(tokensReset.tokenHash, tokenHash))
    .limit(1);
  const tok = rows[0];
  if (!tok || tok.usadoEm || new Date(tok.expiraEm).getTime() < Date.now()) {
    return c.json({ ok: false, erro: 'Este link já expirou ou já foi usado.' }, 400);
  }

  const novaHash = await hashPassword(novaSenha);
  const nowIso = new Date().toISOString();
  await db.update(lojistas).set({ senhaHash: novaHash }).where(eq(lojistas.id, tok.lojistaId));
  await db.update(tokensReset).set({ usadoEm: nowIso }).where(eq(tokensReset.id, tok.id));

  return c.json({ ok: true, redirect: '/login' });
});
