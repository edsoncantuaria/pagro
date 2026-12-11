import { connect } from 'cloudflare:sockets';
import { smtpConfig } from '../config';
import type { Env } from '../types';
import { type Mensagem, type SocketSmtp, enviarPorSmtp } from './smtp';

/** Envia pelo SMTP configurado em SMTP_*; sem configuração, lança ConfigError (nunca finge enviar). */
export async function enviarEmail(env: Env, msg: Mensagem): Promise<void> {
  await enviarPorSmtp(
    smtpConfig(env),
    msg,
    (endereco, transporte) =>
      connect(endereco, {
        secureTransport: transporte,
        allowHalfOpen: false,
      }) as unknown as SocketSmtp,
  );
}
