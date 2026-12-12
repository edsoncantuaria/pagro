import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assinarStripe } from '../support/assinaturas';
import { type Ambiente, SEGREDO_STRIPE, criarAmbiente } from '../support/ambiente';

let amb: Ambiente;
let cookie = '';
let lojistaId = '';

beforeAll(async () => {
  amb = await criarAmbiente();
  ({ cookie, lojistaId } = await amb.cadastrar());
});
afterAll(() => amb.fechar());

const cliente = { clienteNome: 'Maria Souza', email: 'maria@cliente.test' };

async function webhook(evento: Record<string, unknown>) {
  const body = JSON.stringify(evento);
  return amb.req('/webhooks/stripe', {
    method: 'POST',
    body,
    headers: { 'stripe-signature': assinarStripe(body, SEGREDO_STRIPE) },
  });
}

const statusAssinatura = (id: string) =>
  (amb.sqlite.prepare('SELECT status FROM assinaturas WHERE id = ?').get(id) as { status: string })
    .status;

describe('assinaturas', () => {
  it('nasce pendente no checkout da Stripe, ativa por webhook e registra cada ciclo uma única vez', async () => {
    const produtoId = amb.produto(lojistaId, 4900, 'mês');
    const res = await amb.req('/api/planos/assinar', {
      method: 'POST',
      cookie,
      body: JSON.stringify({ ...cliente, produtoId }),
    });
    const { assinaturaId, redirectUrl } = (await res.json()) as {
      assinaturaId: string;
      redirectUrl: string;
    };
    expect(redirectUrl).toContain('checkout.stripe.test');
    expect(statusAssinatura(assinaturaId)).toBe('pendente');

    const checkoutCompleto = await webhook({
      id: 'evt_sub_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_sub',
          mode: 'subscription',
          subscription: 'sub_fake_1',
          customer: 'cus_1',
          metadata: { assinatura: assinaturaId },
        },
      },
    });
    expect(checkoutCompleto.status).toBe(200);
    expect(statusAssinatura(assinaturaId)).toBe('ativa');

    const fatura = {
      id: 'in_ciclo_1',
      subscription: 'sub_fake_1',
      amount_paid: 4900,
      payment_intent: 'pi_ciclo_1',
      lines: { data: [{ period: { end: 1_800_000_000 } }] },
    };
    const paga = (evt: string) =>
      webhook({ id: evt, type: 'invoice.paid', data: { object: fatura } });
    expect((await paga('evt_inv_1')).status).toBe(200);
    expect((await paga('evt_inv_2')).status).toBe(200);
    const vendas = amb.sqlite
      .prepare("SELECT COUNT(*) AS n FROM vendas WHERE provider_ref = 'in_ciclo_1'")
      .get() as { n: number };
    expect(vendas.n).toBe(1);
  });

  it('cancelamento e pausa chamam a Stripe e atualizam o estado por webhook', async () => {
    const produtoId = amb.produto(lojistaId, 4900, 'mês');
    const { assinaturaId } = (await (
      await amb.req('/api/planos/assinar', {
        method: 'POST',
        cookie,
        body: JSON.stringify({ ...cliente, produtoId }),
      })
    ).json()) as { assinaturaId: string };
    await webhook({
      id: 'evt_sub_2',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_sub2',
          mode: 'subscription',
          subscription: 'sub_fake_2',
          customer: 'cus_2',
          metadata: { assinatura: assinaturaId },
        },
      },
    });

    const acao = (a: string) =>
      amb.req(`/api/assinaturas/${assinaturaId}/acao`, {
        method: 'POST',
        cookie,
        body: JSON.stringify({ acao: a }),
      });
    expect((await acao('pausar')).status).toBe(200);
    expect(
      amb.stripe.requisicoes.some(
        (r) => r.caminho === '/v1/subscriptions/sub_fake_2' && r.corpo.includes('pause_collection'),
      ),
    ).toBe(true);
    expect((await acao('inexistente')).status).toBe(400);

    await webhook({
      id: 'evt_sub_3',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_fake_2', metadata: { assinatura: assinaturaId } } },
    });
    expect(statusAssinatura(assinaturaId)).toBe('cancelada');
  });
});

describe('conciliação com os provedores', () => {
  it('compara o que a Pagro baixou com o que Stripe e Mercado Pago informam e aponta divergência', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const corpo = (await (
      await amb.req('/api/checkout', {
        method: 'POST',
        cookie,
        body: JSON.stringify({ ...cliente, produtoId, metodo: 'pix' }),
      })
    ).json()) as { parcelaId: string };
    const pagamento = [...amb.mp.pagamentos.values()].find(
      (p) => p.external_reference === corpo.parcelaId,
    );
    amb.mp.aprovar(String(pagamento?.id));
    await amb.req(`/api/parcelas/${corpo.parcelaId}/status`, { cookie });
    amb.stripe.intentsSucedidos.push(7777);

    const sync = await amb.req('/api/conciliacao/sincronizar', { method: 'POST', cookie });
    expect(sync.status).toBe(200);
    const linhas = amb.sqlite
      .prepare(
        'SELECT id, fonte, sistema_centavos AS sis, extrato_centavos AS ext, status FROM extratos ORDER BY fonte',
      )
      .all() as Array<{ id: string; fonte: string; sis: number; ext: number; status: string }>;
    const pix = linhas.find((l) => l.fonte.includes('Pix'));
    const cartao = linhas.find((l) => l.fonte.startsWith('Stripe'));
    expect(pix).toMatchObject({ sis: 9500, ext: 9500, status: 'bate' });
    expect(cartao).toMatchObject({ sis: 4900, ext: 7777, status: 'diverge' });

    const semMotivo = await amb.req(`/api/conciliacao/${cartao?.id}/resolver`, {
      method: 'POST',
      cookie,
      body: JSON.stringify({ motivo: '' }),
    });
    expect(semMotivo.status).toBeGreaterThanOrEqual(400);
    const resolvido = await amb.req(`/api/conciliacao/${cartao?.id}/resolver`, {
      method: 'POST',
      cookie,
      body: JSON.stringify({ motivo: 'Pagamento de outra origem' }),
    });
    expect(resolvido.status).toBe(200);
    const depois = amb.sqlite
      .prepare('SELECT extrato_centavos AS ext, status FROM extratos WHERE id = ?')
      .get(cartao?.id ?? '') as { ext: number; status: string };
    expect(depois).toEqual({ ext: 7777, status: 'resolvido' });
  });
});
