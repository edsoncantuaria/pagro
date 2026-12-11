import { subirServidor, type ServidorFake } from './http';

interface Sessao {
  id: string;
  mode: string;
  valor: number;
  metadata: Record<string, string>;
  pago: boolean;
  intent: string | null;
}

export interface StripeFake extends ServidorFake {
  sessoes: Map<string, Sessao>;
  reembolsos: Array<{ id: string; intent: string; valor: number; chave: string }>;
  /** Marca a sessão como paga, como se o cliente tivesse concluído o checkout hospedado. */
  pagar(sessionId: string): string;
  intentsSucedidos: number[];
}

function campos(corpo: string): URLSearchParams {
  return new URLSearchParams(corpo);
}

export async function subirStripeFake(porta = 0): Promise<StripeFake> {
  const sessoes = new Map<string, Sessao>();
  const reembolsos: StripeFake['reembolsos'] = [];
  const intentsSucedidos: number[] = [];
  let seq = 0;

  const servidor = await subirServidor((req) => {
    const f = campos(req.corpo);
    if (req.metodo === 'POST' && req.caminho === '/v1/checkout/sessions') {
      seq += 1;
      const id = `cs_fake_${seq}`;
      const metadata: Record<string, string> = {};
      for (const [k, v] of f) {
        const m = /^metadata\[(.+)\]$/.exec(k);
        if (m?.[1]) metadata[m[1]] = v;
      }
      const recorrente = f.get('mode') === 'subscription';
      sessoes.set(id, {
        id,
        mode: f.get('mode') ?? 'payment',
        valor: Number(f.get('line_items[0][price_data][unit_amount]') ?? 0),
        metadata,
        pago: false,
        intent: null,
      });
      return {
        json: {
          id,
          object: 'checkout.session',
          mode: recorrente ? 'subscription' : 'payment',
          url: `https://checkout.stripe.test/c/pay/${id}`,
          status: 'open',
          payment_status: 'unpaid',
        },
      };
    }
    const sessao = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(req.caminho);
    if (req.metodo === 'GET' && sessao?.[1]) {
      const s = sessoes.get(sessao[1]);
      if (!s) return { status: 404, json: { error: { message: 'No such session' } } };
      return {
        json: {
          id: s.id,
          object: 'checkout.session',
          status: s.pago ? 'complete' : 'open',
          payment_status: s.pago ? 'paid' : 'unpaid',
          payment_intent: s.intent,
        },
      };
    }
    if (req.metodo === 'POST' && req.caminho === '/v1/refunds') {
      seq += 1;
      const r = {
        id: `re_fake_${seq}`,
        intent: f.get('payment_intent') ?? '',
        valor: Number(f.get('amount') ?? 0),
        chave: String(req.headers['idempotency-key'] ?? ''),
      };
      reembolsos.push(r);
      return { json: { id: r.id, object: 'refund', amount: r.valor, status: 'succeeded' } };
    }
    if (req.metodo === 'GET' && req.caminho === '/v1/payment_intents') {
      return {
        json: {
          object: 'list',
          url: '/v1/payment_intents',
          has_more: false,
          data: intentsSucedidos.map((valor, i) => ({
            id: `pi_list_${i}`,
            object: 'payment_intent',
            status: 'succeeded',
            amount_received: valor,
          })),
        },
      };
    }
    const sub = /^\/v1\/subscriptions\/([^/]+)$/.exec(req.caminho);
    if (sub?.[1]) {
      return { json: { id: sub[1], object: 'subscription', latest_invoice: 'in_fake_1' } };
    }
    if (req.metodo === 'POST' && req.caminho === '/v1/invoices/in_fake_1/pay') {
      return { json: { id: 'in_fake_1', object: 'invoice', status: 'paid' } };
    }
    return { status: 404, json: { error: { message: `rota não prevista: ${req.caminho}` } } };
  }, porta);

  return {
    ...servidor,
    sessoes,
    reembolsos,
    intentsSucedidos,
    pagar(sessionId) {
      const s = sessoes.get(sessionId);
      if (!s) throw new Error(`sessão ${sessionId} inexistente`);
      s.pago = true;
      s.intent = `pi_fake_${sessionId}`;
      return s.intent;
    },
  };
}
