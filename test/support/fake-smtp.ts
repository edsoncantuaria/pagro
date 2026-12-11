import net, { type AddressInfo } from 'node:net';

export interface EmailRecebido {
  de: string;
  para: string;
  assunto: string;
  texto: string;
  usuario: string;
}

export interface SmtpFake {
  porta: number;
  emails: EmailRecebido[];
  fechar(): Promise<void>;
}

function decodificarCorpo(bruto: string): { assunto: string; texto: string } {
  const [cabecalho = '', ...resto] = bruto.split('\r\n\r\n');
  const assunto = /^Subject: (.*)$/m.exec(cabecalho)?.[1] ?? '';
  const texto = Buffer.from(resto.join('\r\n\r\n').replace(/\r\n/g, ''), 'base64').toString(
    'utf-8',
  );
  return { assunto, texto };
}

/** Servidor SMTP de teste (loopback, AUTH PLAIN, sem TLS) que guarda o que recebe. */
export async function subirSmtpFake(porta = 0): Promise<SmtpFake> {
  const emails: EmailRecebido[] = [];
  const server = net.createServer((socket) => {
    let de = '';
    let para = '';
    let usuario = '';
    let emDados = false;
    let dados = '';
    let buffer = '';
    socket.write('220 fake ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf-8');
      for (;;) {
        if (emDados) {
          const fim = buffer.indexOf('\r\n.\r\n');
          if (fim === -1) return;
          dados = buffer.slice(0, fim);
          buffer = buffer.slice(fim + 5);
          emDados = false;
          emails.push({ de, para, usuario, ...decodificarCorpo(dados) });
          socket.write('250 ok\r\n');
          continue;
        }
        const quebra = buffer.indexOf('\r\n');
        if (quebra === -1) return;
        const linha = buffer.slice(0, quebra);
        buffer = buffer.slice(quebra + 2);
        if (linha.startsWith('EHLO')) socket.write('250-fake\r\n250 AUTH PLAIN\r\n');
        else if (linha.startsWith('AUTH PLAIN')) {
          usuario = Buffer.from(linha.slice(11), 'base64').toString('utf-8').split('\0')[1] ?? '';
          socket.write('235 ok\r\n');
        } else if (linha.startsWith('MAIL FROM:')) {
          de = linha.slice(10).replace(/[<>]/g, '');
          socket.write('250 ok\r\n');
        } else if (linha.startsWith('RCPT TO:')) {
          para = linha.slice(8).replace(/[<>]/g, '');
          socket.write('250 ok\r\n');
        } else if (linha === 'DATA') {
          emDados = true;
          socket.write('354 go\r\n');
        } else if (linha === 'QUIT') {
          socket.end('221 bye\r\n');
        } else socket.write('500 ?\r\n');
      }
    });
  });
  await new Promise<void>((ok) => server.listen(porta, '127.0.0.1', ok));
  return {
    porta: (server.address() as AddressInfo).port,
    emails,
    fechar: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
