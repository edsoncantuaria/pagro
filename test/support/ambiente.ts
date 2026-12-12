import app from '../../src/index';
import type { Env } from '../../src/types';
import { criarBancoTeste } from './d1';
import { type MpFake, subirMpFake } from './fake-mp';
import { type SmtpFake, subirSmtpFake } from './fake-smtp';
import { type StripeFake, subirStripeFake } from './fake-stripe';

export const SEGREDO_STRIPE = 'whsec_teste_unitario';
export const SEGREDO_MP = 'mp_segredo_teste_unitario';
export const ORIGEM = 'https://pagro.test';

export interface Ambiente {
  env: Env;
  sqlite: ReturnType<typeof criarBancoTeste>['sqlite'];
  stripe: StripeFake;
  mp: MpFake;
  smtp: SmtpFake;
  fechar(): Promise<void>;
  /** Faz uma requisição ao app; mantém o cookie de sessão quando `cookie` é informado. */
  req(caminho: string, init?: RequestInit & { cookie?: string }): Promise<Response>;
  /** Cria uma conta e devolve o cookie de sessão. */
  cadastrar(email?: string): Promise<{ cookie: string; lojistaId: string }>;
  /** Cadastra um produto e devolve o id. */
  produto(lojistaId: string, preco: number, ciclo?: 'único' | 'mês'): string;
}

export async function criarAmbiente(sobrescrever: Partial<Env> = {}): Promise<Ambiente> {
  const { d1, sqlite } = criarBancoTeste();
  const [stripe, mp, smtp] = await Promise.all([subirStripeFake(), subirMpFake(), subirSmtpFake()]);
  const env = {
    DB: d1,
    APP_URL: ORIGEM,
    STRIPE_SECRET_KEY: 'sk_test_unitario',
    STRIPE_WEBHOOK_SECRET: SEGREDO_STRIPE,
    STRIPE_API_BASE: stripe.url,
    MP_ACCESS_TOKEN: 'TEST-unitario',
    MP_WEBHOOK_SECRET: SEGREDO_MP,
    MP_API_BASE: mp.url,
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.porta),
    SMTP_USER: 'usuario-smtp',
    SMTP_PASS: 'senha-smtp',
    SMTP_FROM: 'Pagro <no-reply@pagro.test>',
    ...sobrescrever,
  } as unknown as Env;
  let contador = 0;

  const req: Ambiente['req'] = async (caminho, init = {}) => {
    const { cookie, ...resto } = init;
    const headers = new Headers(resto.headers);
    if (cookie) headers.set('cookie', cookie);
    if (resto.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
    return app.request(`${ORIGEM}${caminho}`, { ...resto, headers }, env);
  };

  return {
    env,
    sqlite,
    stripe,
    mp,
    smtp,
    req,
    async fechar() {
      await Promise.all([stripe.fechar(), mp.fechar(), smtp.fechar()]);
    },
    async cadastrar(email = `loja${(contador += 1)}@pagro.test`) {
      const res = await req('/api/auth/cadastro', {
        method: 'POST',
        body: JSON.stringify({ nomeLoja: 'Loja de teste', email, senha: 'senha-de-teste-1' }),
      });
      if (res.status !== 201) throw new Error(`cadastro falhou: ${res.status} ${await res.text()}`);
      const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      const row = sqlite.prepare('SELECT id FROM lojistas WHERE email = ?').get(email) as {
        id: string;
      };
      return { cookie, lojistaId: row.id };
    },
    produto(lojistaId, preco, ciclo = 'único') {
      const id = `prd_t${(contador += 1)}`;
      sqlite
        .prepare(
          'INSERT INTO produtos (id, lojista_id, slug, nome, descricao, preco_centavos, ciclo, criado_em) VALUES (?,?,?,?,?,?,?,?)',
        )
        .run(
          id,
          lojistaId,
          id,
          'Produto de teste',
          'Descrição',
          preco,
          ciclo,
          new Date().toISOString(),
        );
      return id;
    },
  };
}
