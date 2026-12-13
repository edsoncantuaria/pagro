import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import defaultTaxas from '../../config/taxas.json';
import {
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
import { smtpConfig, origemPublica } from '../config';
import { getDb } from '../db/client';
import { lojistas, sessoes, tokensReset } from '../db/schema';
import { enviarEmail } from '../mail';
import { emailRecuperacaoSenha } from '../mail/templates';
import type { AppEnv } from '../types';

const RESET_VALIDADE_MIN = 30;

export const authRoutes = new Hono<AppEnv>();

authRoutes.get('/api/auth/me', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ authenticated: false }, 401);
  return c.json({ authenticated: true, nomeLoja: loj.nomeLoja, email: loj.email });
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
    taxasJson: JSON.stringify(defaultTaxas),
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
  // Falha visível para quem opera: sem SMTP não existe recuperação, e a resposta nunca finge sucesso.
  smtpConfig(c.env);

  const rows = await db.select().from(lojistas).where(eq(lojistas.email, email)).limit(1);
  const user = rows[0];
  if (user) {
    const token = randomHex(20);
    const now = new Date();
    const expira = new Date(now.getTime() + RESET_VALIDADE_MIN * 60_000);
    const registro = {
      id: createId('rst'),
      lojistaId: user.id,
      tokenHash: await sha256Hex(token),
      usadoEm: null,
      expiraEm: expira.toISOString(),
      criadoEm: now.toISOString(),
    };
    await db.insert(tokensReset).values(registro);
    const link = `${origemPublica(c.env, c.req.url)}/redefinir?token=${token}`;
    try {
      await enviarEmail(
        c.env,
        emailRecuperacaoSenha({
          para: email,
          nomeLoja: user.nomeLoja,
          link,
          validadeMinutos: RESET_VALIDADE_MIN,
        }),
      );
    } catch (err) {
      await db.delete(tokensReset).where(eq(tokensReset.id, registro.id));
      throw err;
    }
  }

  return c.json({
    ok: true,
    mensagem:
      'Se este e-mail estiver cadastrado, o link de recuperação é enviado. Confira sua caixa de entrada.',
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
  await db.delete(sessoes).where(eq(sessoes.lojistaId, tok.lojistaId));

  return c.json({ ok: true, redirect: '/login' });
});
