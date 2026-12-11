import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Requisicao {
  metodo: string;
  caminho: string;
  consulta: URLSearchParams;
  corpo: string;
  headers: IncomingMessage['headers'];
}

export type Resposta = { status?: number; json: unknown };
export type Rota = (req: Requisicao, partes: string[]) => Resposta | Promise<Resposta>;

export interface ServidorFake {
  url: string;
  porta: number;
  requisicoes: Requisicao[];
  fechar(): Promise<void>;
}

async function ler(req: IncomingMessage): Promise<string> {
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  return Buffer.concat(partes).toString('utf-8');
}

/** Servidor HTTP mínimo para dublês de provedores: só existe em test/. */
export async function subirServidor(
  tratar: (req: Requisicao) => Resposta | Promise<Resposta>,
  porta = 0,
): Promise<ServidorFake> {
  const requisicoes: Requisicao[] = [];
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://fake');
      const r: Requisicao = {
        metodo: req.method ?? 'GET',
        caminho: url.pathname,
        consulta: url.searchParams,
        corpo: await ler(req),
        headers: req.headers,
      };
      requisicoes.push(r);
      const resp = await tratar(r);
      res.writeHead(resp.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(resp.json));
    })();
  });
  await new Promise<void>((ok) => server.listen(porta, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    porta: port,
    requisicoes,
    fechar: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
