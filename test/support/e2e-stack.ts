import { E2E } from './e2e-config';
import { subirServidor } from './http';
import { subirMpFake } from './fake-mp';
import { subirSmtpFake } from './fake-smtp';
import { subirStripeFake } from './fake-stripe';

/** Provedores falsos + endpoint de controle para os testes e2e (nunca roda fora de test/). */
const [stripe, mp, smtp] = await Promise.all([
  subirStripeFake(E2E.stripePorta),
  subirMpFake(E2E.mpPorta),
  subirSmtpFake(E2E.smtpPorta),
]);

await subirServidor((req) => {
  const alvo = req.consulta.get('id') ?? '';
  if (req.caminho === '/pronto') return { json: { ok: true } };
  if (req.caminho === '/emails') return { json: smtp.emails };
  if (req.caminho === '/stripe/sessoes') {
    return { json: [...stripe.sessoes.values()] };
  }
  if (req.caminho === '/stripe/pagar') return { json: { intent: stripe.pagar(alvo) } };
  if (req.caminho === '/mp/pagamentos') return { json: [...mp.pagamentos.values()] };
  if (req.caminho === '/mp/aprovar') {
    mp.aprovar(alvo);
    return { json: { ok: true } };
  }
  return { status: 404, json: { erro: 'rota de controle desconhecida' } };
}, E2E.controle);

process.stdout.write('stack e2e pronta\n');
