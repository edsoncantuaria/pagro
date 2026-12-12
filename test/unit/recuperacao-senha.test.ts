import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enviarPorSmtp } from '../../src/mail/smtp';
import { connect } from '../support/sockets-shim';
import { type Ambiente, criarAmbiente } from '../support/ambiente';

let amb: Ambiente;
const EMAIL = 'dono@loja.test';

beforeAll(async () => {
  amb = await criarAmbiente();
  await amb.cadastrar(EMAIL);
});
afterAll(() => amb.fechar());

const recuperar = (email: string, a: Ambiente = amb) =>
  a.req('/api/auth/recuperar', { method: 'POST', body: JSON.stringify({ email }) });

describe('recuperação de senha por SMTP', () => {
  it('envia o link por e-mail, nunca devolve o token ao navegador e o link redefine a senha uma única vez', async () => {
    const res = await recuperar(EMAIL);
    expect(res.status).toBe(200);
    const corpo = await res.text();
    expect(corpo).not.toMatch(/token|redefinir\?/i);

    const email = amb.smtp.emails.at(-1);
    expect(email).toMatchObject({
      para: EMAIL,
      usuario: 'usuario-smtp',
      de: 'no-reply@pagro.test',
    });
    const token = /\/redefinir\?token=([0-9a-f]+)/.exec(email?.texto ?? '')?.[1];
    expect(token).toBeTruthy();
    expect(email?.texto).toContain('https://pagro.test/redefinir');
    const armazenado = amb.sqlite.prepare('SELECT token_hash FROM tokens_reset').get() as {
      token_hash: string;
    };
    expect(armazenado.token_hash).not.toBe(token);

    const redefinir = (senha: string) =>
      amb.req('/api/auth/redefinir', { method: 'POST', body: JSON.stringify({ token, senha }) });
    expect((await redefinir('curta')).status).toBe(400);
    expect((await redefinir('nova-senha-segura')).status).toBe(200);
    expect((await redefinir('outra-senha-segura')).status).toBe(400);

    const login = (senha: string) =>
      amb.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, senha }) });
    expect((await login('senha-de-teste-1')).status).toBe(401);
    expect((await login('nova-senha-segura')).status).toBe(200);
  });

  it('e-mail desconhecido recebe a mesma resposta e nenhuma mensagem é enviada', async () => {
    const antes = amb.smtp.emails.length;
    const res = await recuperar('ninguem@loja.test');
    expect(res.status).toBe(200);
    expect(amb.smtp.emails.length).toBe(antes);
  });

  it('sem SMTP configurado responde 503 com as variáveis que faltam, sem fingir sucesso', async () => {
    const sem = await criarAmbiente({ SMTP_HOST: '', SMTP_PASS: '' });
    try {
      await sem.cadastrar(EMAIL);
      const res = await recuperar(EMAIL, sem);
      expect(res.status).toBe(503);
      const corpo = (await res.json()) as { ok: boolean; faltando: string[] };
      expect(corpo.ok).toBe(false);
      expect(corpo.faltando).toEqual(['SMTP_HOST', 'SMTP_PASS']);
      expect(
        (sem.sqlite.prepare('SELECT COUNT(*) AS n FROM tokens_reset').get() as { n: number }).n,
      ).toBe(0);
    } finally {
      await sem.fechar();
    }
  });

  it('SMTP que recusa o envio vira erro 502 e o token não fica no banco', async () => {
    const ruim = await criarAmbiente({ SMTP_PORT: '9' });
    try {
      await ruim.cadastrar(EMAIL);
      const res = await recuperar(EMAIL, ruim);
      expect(res.status).toBe(502);
      expect(
        (ruim.sqlite.prepare('SELECT COUNT(*) AS n FROM tokens_reset').get() as { n: number }).n,
      ).toBe(0);
    } finally {
      await ruim.fechar();
    }
  });
});

describe('cliente SMTP', () => {
  it('codifica assunto e corpo UTF-8 e protege linhas começadas por ponto', async () => {
    await enviarPorSmtp(
      { host: '127.0.0.1', port: amb.smtp.porta, user: 'u', pass: 'p', from: 'a@pagro.test' },
      {
        para: 'b@cliente.test',
        assunto: 'Recuperação de senha',
        texto: 'Olá, João\r\n.linha com ponto',
      },
      (endereco) => connect(endereco),
    );
    const email = amb.smtp.emails.at(-1);
    expect(email?.assunto).toContain('=?UTF-8?B?');
    expect(email?.texto).toContain('Olá, João');
    expect(email?.texto).toContain('.linha com ponto');
  });

  it('recusa autenticar em texto puro quando o servidor remoto não oferece TLS', async () => {
    await expect(
      enviarPorSmtp(
        { host: 'smtp.exemplo.invalid', port: 25, user: 'u', pass: 'p', from: 'a@pagro.test' },
        { para: 'b@cliente.test', assunto: 'x', texto: 'y' },
        () => {
          throw new Error('conexão não deve prosseguir');
        },
      ),
    ).rejects.toThrow();
  });
});
