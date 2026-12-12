import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppDb } from './db/client';
import { lojistas, rateLimits, sessoes } from './db/schema';
import type { LojistaContext, TaxasConfig, AppEnv } from './types';
import defaultTaxas from '../config/taxas.json';
import { etiquetaAmbiente, origemPublica } from './config';

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
export const SESSION_COOKIE = 'pagro_session';

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createId(prefix: string): string {
  return `${prefix}_${randomHex(8)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function hashPassword(password: string, existingSaltHex?: string): Promise<string> {
  const saltHex = existingSaltHex ?? randomHex(SALT_BYTES);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    HASH_BYTES * 8,
  );
  const hashHex = Array.from(new Uint8Array(derived), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltHex}$${hashHex}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!Number.isFinite(iterations) || iterations < 10_000 || !saltHex || !expectedHex) {
    return false;
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations, hash: 'SHA-256' },
    keyMaterial,
    HASH_BYTES * 8,
  );
  const actualHex = Array.from(new Uint8Array(derived), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return timingSafeEqual(actualHex, expectedHex);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function parseTaxas(raw: string): TaxasConfig {
  try {
    const parsed = JSON.parse(raw) as Partial<TaxasConfig>;
    return {
      cartaoPct: Number(parsed.cartaoPct ?? defaultTaxas.cartaoPct),
      cartaoFixaCentavos: Math.round(
        Number(parsed.cartaoFixaCentavos ?? defaultTaxas.cartaoFixaCentavos),
      ),
      pixPct: Number(parsed.pixPct ?? defaultTaxas.pixPct),
      boletoPct: Number(parsed.boletoPct ?? defaultTaxas.boletoPct),
      descontoPixPct: Number(parsed.descontoPixPct ?? defaultTaxas.descontoPixPct),
    };
  } catch {
    return { ...defaultTaxas };
  }
}

export async function createSession(
  c: Context<AppEnv>,
  db: AppDb,
  lojistaId: string,
): Promise<void> {
  const token = randomHex(24);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expira = new Date(now.getTime() + 7 * 86_400_000);
  await db.insert(sessoes).values({
    id: createId('ses'),
    lojistaId,
    tokenHash,
    expiraEm: expira.toISOString(),
    criadoEm: now.toISOString(),
  });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: 7 * 86_400,
    secure: origemPublica(c.env, c.req.url).startsWith('https://'),
  });
}

export async function destroySession(c: Context<AppEnv>, db: AppDb): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await db.delete(sessoes).where(eq(sessoes.tokenHash, tokenHash));
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/** Lojista da sessão atual; sem cookie válido não há acesso (nenhuma conta pública de demonstração). */
export async function resolveLojista(
  c: Context<AppEnv>,
  db: AppDb,
): Promise<LojistaContext | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const [ses] = await db.select().from(sessoes).where(eq(sessoes.tokenHash, tokenHash)).limit(1);
  if (!ses || new Date(ses.expiraEm).getTime() <= Date.now()) return null;

  const [row] = await db.select().from(lojistas).where(eq(lojistas.id, ses.lojistaId)).limit(1);
  if (!row) return null;
  return {
    id: row.id,
    nomeLoja: row.nomeLoja,
    email: row.email,
    taxas: parseTaxas(row.taxasJson),
    ambiente: etiquetaAmbiente(c.env),
  };
}

export async function checkRateLimit(
  db: AppDb,
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<boolean> {
  const now = Date.now();
  const rows = await db.select().from(rateLimits).where(eq(rateLimits.chave, key)).limit(1);
  const cur = rows[0];
  if (!cur || cur.janelaExpiraEm < now) {
    await db
      .insert(rateLimits)
      .values({ chave: key, contagem: 1, janelaExpiraEm: now + windowMs })
      .onConflictDoUpdate({
        target: rateLimits.chave,
        set: { contagem: 1, janelaExpiraEm: now + windowMs },
      });
    return true;
  }
  if (cur.contagem >= maxRequests) return false;
  await db
    .update(rateLimits)
    .set({ contagem: cur.contagem + 1 })
    .where(eq(rateLimits.chave, key));
  return true;
}
