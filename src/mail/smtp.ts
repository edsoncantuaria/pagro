import type { SmtpConfig } from '../config';
import { ProviderError } from '../errors';

export interface SocketSmtp {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  startTls(): SocketSmtp;
  close(): Promise<void>;
}

export type ModoTransporte = 'on' | 'starttls' | 'off';
export type Conectar = (
  endereco: { hostname: string; port: number },
  transporte: ModoTransporte,
) => SocketSmtp;

export interface Mensagem {
  para: string;
  assunto: string;
  texto: string;
}

interface Resposta {
  codigo: number;
  linhas: string[];
}

const TIMEOUT_MS = 15_000;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1']);

const erroSmtp = (msg: string): ProviderError => new ProviderError(`SMTP: ${msg}`, 'SMTP');

class Sessao {
  private leitor: ReadableStreamDefaultReader<Uint8Array>;
  private escritor: WritableStreamDefaultWriter<Uint8Array>;
  private buffer = '';
  private readonly decoder = new TextDecoder();
  private readonly encoder = new TextEncoder();

  constructor(socket: SocketSmtp) {
    this.leitor = socket.readable.getReader();
    this.escritor = socket.writable.getWriter();
  }

  async resposta(): Promise<Resposta> {
    const linhas: string[] = [];
    for (;;) {
      const quebra = this.buffer.indexOf('\r\n');
      if (quebra === -1) {
        const { value, done } = await this.leitor.read();
        if (done) throw erroSmtp('conexão encerrada pelo servidor.');
        this.buffer += this.decoder.decode(value, { stream: true });
        continue;
      }
      const linha = this.buffer.slice(0, quebra);
      this.buffer = this.buffer.slice(quebra + 2);
      linhas.push(linha);
      if (/^\d{3} /.test(linha)) return { codigo: Number(linha.slice(0, 3)), linhas };
    }
  }

  async enviar(texto: string): Promise<void> {
    await this.escritor.write(this.encoder.encode(texto));
  }

  async comando(texto: string, esperado: number[]): Promise<Resposta> {
    await this.enviar(`${texto}\r\n`);
    return this.esperar(esperado);
  }

  async esperar(esperado: number[]): Promise<Resposta> {
    const r = await this.resposta();
    if (!esperado.includes(r.codigo)) {
      throw erroSmtp(`resposta inesperada ${r.linhas.join(' / ')}`);
    }
    return r;
  }

  /** Após STARTTLS o socket muda: relê e reescreve a partir do novo par de streams. */
  trocar(socket: SocketSmtp): void {
    this.leitor.releaseLock();
    this.escritor.releaseLock();
    this.leitor = socket.readable.getReader();
    this.escritor = socket.writable.getWriter();
    this.buffer = '';
  }
}

function enderecoPuro(valor: string): string {
  const m = /<([^>]+)>/.exec(valor);
  return (m?.[1] ?? valor).trim();
}

function codificarAssunto(assunto: string): string {
  return /^[\x20-\x7e]*$/.test(assunto)
    ? assunto
    : `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(assunto)))}?=`;
}

function base64Linhas(texto: string): string {
  const bin = String.fromCharCode(...new TextEncoder().encode(texto));
  return (btoa(bin).match(/.{1,76}/g) ?? []).join('\r\n');
}

export function montarMensagem(config: SmtpConfig, msg: Mensagem, agora = new Date()): string {
  const dominio = enderecoPuro(config.from).split('@')[1] ?? 'pagro.local';
  return [
    `From: ${config.from}`,
    `To: ${msg.para}`,
    `Subject: ${codificarAssunto(msg.assunto)}`,
    `Date: ${agora.toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${dominio}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Linhas(msg.texto),
  ].join('\r\n');
}

async function dialogo(
  sessao: Sessao,
  config: SmtpConfig,
  msg: Mensagem,
  socket: SocketSmtp,
  tls: boolean,
): Promise<void> {
  await sessao.esperar([220]);
  let capacidades = (await sessao.comando('EHLO pagro', [250])).linhas.join(' ').toUpperCase();
  let seguro = tls;
  if (!seguro && capacidades.includes('STARTTLS')) {
    await sessao.comando('STARTTLS', [220]);
    sessao.trocar(socket.startTls());
    capacidades = (await sessao.comando('EHLO pagro', [250])).linhas.join(' ').toUpperCase();
    seguro = true;
  }
  if (!seguro && !LOOPBACK.has(config.host)) {
    throw erroSmtp('o servidor não oferece TLS; recusando enviar credenciais em texto puro.');
  }
  if (capacidades.includes('AUTH')) {
    const credencial = btoa(`\0${config.user}\0${config.pass}`);
    await sessao.comando(`AUTH PLAIN ${credencial}`, [235]);
  }
  await sessao.comando(`MAIL FROM:<${enderecoPuro(config.from)}>`, [250]);
  await sessao.comando(`RCPT TO:<${enderecoPuro(msg.para)}>`, [250, 251]);
  await sessao.comando('DATA', [354]);
  const corpo = montarMensagem(config, msg).replace(/^\./gm, '..');
  await sessao.enviar(`${corpo}\r\n.\r\n`);
  await sessao.esperar([250]);
  await sessao.comando('QUIT', [221]);
}

/** Envia um e-mail de texto por SMTP (TLS implícito na 465, STARTTLS nas demais). */
export async function enviarPorSmtp(
  config: SmtpConfig,
  msg: Mensagem,
  conectar: Conectar,
): Promise<void> {
  const tls = config.port === 465;
  const socket = conectar(
    { hostname: config.host, port: config.port },
    tls ? 'on' : LOOPBACK.has(config.host) ? 'off' : 'starttls',
  );
  const sessao = new Sessao(socket);
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeitar) => {
    temporizador = setTimeout(
      () => rejeitar(erroSmtp('tempo esgotado ao enviar o e-mail.')),
      TIMEOUT_MS,
    );
  });
  try {
    await Promise.race([dialogo(sessao, config, msg, socket, tls), limite]);
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw erroSmtp(err instanceof Error ? err.message : 'falha de conexão.');
  } finally {
    clearTimeout(temporizador);
    await socket.close().catch(() => undefined);
  }
}
