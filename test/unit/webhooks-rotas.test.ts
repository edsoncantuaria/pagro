import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assinarMp, assinarStripe } from '../support/assinaturas';
import { type Ambiente, SEGREDO_MP, SEGREDO_STRIPE, criarAmbiente } from '../support/ambiente';

let amb: Ambiente;
let cookie = '';
let lojistaId = '';

beforeAll(async () => {
  amb = await criarAmbiente();
  ({ cookie, lojistaId } = await amb.cadastrar());
});
afterAll(() => amb.fechar());

async function comprar(metodo: 'cartao' | 'pix', parcelasOpcao = '1') {
  const produtoId = amb.produto(lojistaId, 10000);
  const res = await amb.req('/api/checkout', {
    method: 'POST',
    cookie,
    body: JSON.stringify({
      produtoId,
      metodo,
      parcelasOpcao,
      clienteNome: 'Maria Souza',
      email: 'maria@cliente.test',
    }),
  });
  return { res, corpo: (await res.json()) as Record<string, string | number> };
}

function statusParcela(id: string): string {
  return (
    amb.sqlite.prepare('SELECT status FROM parcelas WHERE id = ?').get(id) as { status: string }
  ).status;
}

describe('webhook Stripe', () => {
  const evento = (sessionId: string, parcelaId: string, id: string) =>
    JSON.stringify({
      id,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: sessionId,
          mode: 'payment',
          payment_status: 'paid',
          payment_intent: `pi_${sessionId}`,
          metadata: { parcela: parcelaId },
        },
      },
    });

  it('rejeita requisição sem assinatura e com assinatura inválida, sem alterar a parcela', async () => {
    const { corpo } = await comprar('cartao');
    const parcelaId = String(corpo.parcelaId);
    const body = evento('cs_x', parcelaId, 'evt_rej');

    const sem = await amb.req('/webhooks/stripe', { method: 'POST', body });
    expect(sem.status).toBe(400);
    const errada = await amb.req('/webhooks/stripe', {
      method: 'POST',
      body,
      headers: { 'stripe-signature': assinarStripe(body, 'outro-segredo') },
    });
    expect(errada.status).toBe(400);
    const velha = await amb.req('/webhooks/stripe', {
      method: 'POST',
      body,
      headers: {
        'stripe-signature': assinarStripe(
          body,
          SEGREDO_STRIPE,
          Math.floor(Date.now() / 1000) - 3600,
        ),
      },
    });
    expect(velha.status).toBe(400);
    expect(statusParcela(parcelaId)).toBe('pendente');
  });

  it('com assinatura válida baixa a parcela e a fatura, e é idempotente no reenvio', async () => {
    const { corpo } = await comprar('cartao');
    const parcelaId = String(corpo.parcelaId);
    const body = evento('cs_ok', parcelaId, 'evt_ok');
    const enviar = () =>
      amb.req('/webhooks/stripe', {
        method: 'POST',
        body,
        headers: { 'stripe-signature': assinarStripe(body, SEGREDO_STRIPE) },
      });

    const primeira = await enviar();
    expect(primeira.status).toBe(200);
    expect(statusParcela(parcelaId)).toBe('paga');
    const fatura = amb.sqlite
      .prepare('SELECT status, valor_pago_centavos AS pago FROM faturas WHERE numero = ?')
      .get(String(corpo.faturaNumero)) as { status: string; pago: number };
    expect(fatura).toEqual({ status: 'paga', pago: 10000 });

    const segunda = (await (await enviar()).json()) as { duplicado: boolean };
    expect(segunda.duplicado).toBe(true);
    const linhas = amb.sqlite
      .prepare("SELECT COUNT(*) AS n FROM webhook_events WHERE evento_externo_id = 'evt_ok'")
      .get() as { n: number };
    expect(linhas.n).toBe(1);
  });

  it('ignora evento de objeto que não pertence a nenhuma cobrança da Pagro', async () => {
    const body = evento('cs_alheio', 'prc_inexistente', 'evt_alheio');
    const res = await amb.req('/webhooks/stripe', {
      method: 'POST',
      body,
      headers: { 'stripe-signature': assinarStripe(body, SEGREDO_STRIPE) },
    });
    expect(await res.json()).toEqual({ ok: true, ignorado: true });
  });
});

describe('webhook Mercado Pago', () => {
  it('rejeita sem x-signature válida e aprova o Pix com assinatura correta', async () => {
    const { corpo } = await comprar('pix');
    const parcelaId = String(corpo.parcelaId);
    const pagamentoId = [...amb.mp.pagamentos.values()].find(
      (p) => p.external_reference === parcelaId,
    )?.id;
    expect(pagamentoId).toBeDefined();
    const dataId = String(pagamentoId);
    const body = JSON.stringify({
      id: 9001,
      type: 'payment',
      action: 'payment.updated',
      data: { id: dataId },
    });
    const caminho = `/webhooks/mercadopago?data.id=${dataId}&type=payment`;

    const sem = await amb.req(caminho, { method: 'POST', body });
    expect(sem.status).toBe(400);
    const invalida = await amb.req(caminho, {
      method: 'POST',
      body,
      headers: {
        'x-request-id': 'req-1',
        'x-signature': assinarMp({ dataId, requestId: 'req-1', segredo: 'errado' }),
      },
    });
    expect(invalida.status).toBe(400);
    expect(statusParcela(parcelaId)).toBe('pendente');

    // Assinatura válida, mas o provedor ainda não aprovou: nada muda.
    const headers = {
      'x-request-id': 'req-2',
      'x-signature': assinarMp({ dataId, requestId: 'req-2', segredo: SEGREDO_MP }),
    };
    await amb.req(caminho, { method: 'POST', body, headers });
    expect(statusParcela(parcelaId)).toBe('pendente');

    amb.mp.aprovar(dataId);
    const body2 = JSON.stringify({
      id: 9002,
      type: 'payment',
      action: 'payment.updated',
      data: { id: dataId },
    });
    const headers2 = {
      'x-request-id': 'req-3',
      'x-signature': assinarMp({ dataId, requestId: 'req-3', segredo: SEGREDO_MP }),
    };
    const ok = await amb.req(caminho, { method: 'POST', body: body2, headers: headers2 });
    expect(ok.status).toBe(200);
    expect(statusParcela(parcelaId)).toBe('paga');
  });
});
