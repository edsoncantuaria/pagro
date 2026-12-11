import { Duplex } from 'node:stream';
import net from 'node:net';
import tls from 'node:tls';

interface Opcoes {
  secureTransport?: 'on' | 'off' | 'starttls';
  allowHalfOpen?: boolean;
}

/** Implementação de `cloudflare:sockets` sobre node:net para os testes (sem TLS no loopback). */
function envolver(socket: Duplex) {
  return {
    readable: Duplex.toWeb(socket).readable as ReadableStream<Uint8Array>,
    writable: Duplex.toWeb(socket).writable as WritableStream<Uint8Array>,
    startTls() {
      return envolver(tls.connect({ socket: socket as net.Socket, rejectUnauthorized: false }));
    },
    close: async () => {
      socket.destroy();
    },
  };
}

export function connect(endereco: { hostname: string; port: number }, _opcoes?: Opcoes) {
  return envolver(net.connect(endereco.port, endereco.hostname));
}
