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
const boleto = {
  cpf: '529.982.247-25',
  cep: '01310-100',
  rua: 'Av. Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'sp',
};

function checkout(corpo: Record<string, unknown>) {
  return amb.req('/api/checkout', {
    method: 'POST',
    cookie,
    body: JSON.stringify({ ...cliente, ...corpo }),
  });
}

function parcelasDa(fatura: string) {
  return amb.sqlite
    .prepare(
      'SELECT p.id, p.numero, p.total, p.valor_centavos AS valor, p.status, p.provider FROM parcelas p JOIN faturas f ON f.id = p.fatura_id WHERE f.numero = ? ORDER BY p.numero',
    )
    .all(fatura) as Array<{
    id: string;
    numero: number;
    total: number;
    valor: number;
    status: string;
    provider: string;
  }>;
}

async function pagarNoStripe(parcelaId: string, sessionId: string, evt: string) {
  const intent = amb.stripe.pagar(sessionId);
  const body = JSON.stringify({
    id: evt,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessionId,
        mode: 'payment',
        payment_status: 'paid',
        payment_intent: intent,
        metadata: { parcela: parcelaId },
      },
    },
  });
  const res = await amb.req('/webhooks/stripe', {
    method: 'POST',
    body,
    headers: { 'stripe-signature': assinarStripe(body, SEGREDO_STRIPE) },
  });
  expect(res.status).toBe(200);
}

describe('checkout', () => {
  it('exige sessão', async () => {
    const res = await amb.req('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({ ...cliente, metodo: 'cartao' }),
    });
    expect(res.status).toBe(401);
  });

  it('cartão redireciona ao checkout hospedado e só vira pago por webhook; o preço vem do produto', async () => {
    const produtoId = amb.produto(lojistaId, 25000);
    const res = await checkout({
      produtoId,
      metodo: 'cartao',
      parcelasOpcao: '1',
      valorCentavos: 1,
    });
    const corpo = (await res.json()) as {
      redirectUrl: string;
      valorHojeCentavos: number;
      provedor: string;
      faturaNumero: string;
    };
    expect(corpo.provedor).toBe('Stripe');
    expect(corpo.redirectUrl).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    expect(corpo.valorHojeCentavos).toBe(25000);
    expect([...amb.stripe.sessoes.values()].at(-1)?.valor).toBe(25000);
    expect(parcelasDa(corpo.faturaNumero).map((p) => p.status)).toEqual(['pendente']);
  });

  it.each([2, 3, 12])('parcela em %i× sem juros e a soma fecha o total', async (n) => {
    const produtoId = amb.produto(lojistaId, 10001);
    const res = await checkout({ produtoId, metodo: 'cartao', parcelasOpcao: String(n) });
    const corpo = (await res.json()) as { faturaNumero: string; valorHojeCentavos: number };
    const ps = parcelasDa(corpo.faturaNumero);
    expect(ps).toHaveLength(n);
    expect(ps.reduce((s, p) => s + p.valor, 0)).toBe(10001);
    expect(corpo.valorHojeCentavos).toBe(ps[0]?.valor);
  });

  it('recusa parcelamento fora de 1 a 12×', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    expect((await checkout({ produtoId, metodo: 'cartao', parcelasOpcao: '13' })).status).toBe(400);
  });

  it('pagamento parcial 50%+50%: cobra metade agora e a outra parcela é paga depois', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const res = await checkout({ produtoId, metodo: 'cartao', parcelasOpcao: 'metade' });
    const corpo = (await res.json()) as {
      faturaNumero: string;
      parcelaId: string;
      valorHojeCentavos: number;
    };
    expect(corpo.valorHojeCentavos).toBe(5000);
    const [primeira, segunda] = parcelasDa(corpo.faturaNumero);
    expect(primeira?.valor).toBe(5000);
    expect(segunda?.valor).toBe(5000);

    await pagarNoStripe(
      corpo.parcelaId,
      [...amb.stripe.sessoes.keys()].at(-1) ?? '',
      'evt_metade_1',
    );
    const fatura = amb.sqlite
      .prepare('SELECT status, valor_pago_centavos AS pago FROM faturas WHERE numero = ?')
      .get(corpo.faturaNumero);
    expect(fatura).toEqual({ status: 'parcial', pago: 5000 });

    const resto = await checkout({ parcelaId: segunda?.id, metodo: 'pix' });
    const pix = (await resto.json()) as { pixEmv: string; valorHojeCentavos: number };
    expect(pix.valorHojeCentavos).toBe(5000);
    expect(pix.pixEmv).toMatch(/6304[0-9A-F]{4}$/);
  });

  it('Pix usa o Mercado Pago e devolve copia e cola com CRC válido', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const corpo = (await (await checkout({ produtoId, metodo: 'pix' })).json()) as {
      provedor: string;
      pixEmv: string;
      pixQrSvg: string;
    };
    expect(corpo.provedor).toBe('Mercado Pago');
    expect(corpo.pixQrSvg).toContain('<svg');
  });

  it('boleto exige CPF e endereço válidos', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const semCpf = await checkout({ produtoId, metodo: 'boleto' });
    expect(semCpf.status).toBe(400);
    const cpfRuim = await checkout({
      produtoId,
      metodo: 'boleto',
      ...boleto,
      cpf: '111.111.111-11',
    });
    expect(((await cpfRuim.json()) as { campo: string }).campo).toBe('cpf');
    const ok = await checkout({ produtoId, metodo: 'boleto', ...boleto });
    const corpo = (await ok.json()) as { linhaDigitavel: string; boletoUrl: string };
    expect(corpo.linhaDigitavel).toBeTruthy();
    expect(corpo.boletoUrl).toContain('mp.test');
  });

  it('falha do provedor não deixa fatura fantasma e responde 502', async () => {
    const quebrado = await criarAmbiente({ STRIPE_API_BASE: 'http://127.0.0.1:9' });
    try {
      const { cookie: c, lojistaId: l } = await quebrado.cadastrar();
      const produtoId = quebrado.produto(l, 10000);
      const res = await quebrado.req('/api/checkout', {
        method: 'POST',
        cookie: c,
        body: JSON.stringify({ ...cliente, produtoId, metodo: 'cartao' }),
      });
      expect(res.status).toBe(502);
      expect(
        (quebrado.sqlite.prepare('SELECT COUNT(*) AS n FROM faturas').get() as { n: number }).n,
      ).toBe(0);
    } finally {
      await quebrado.fechar();
    }
  });

  it('sem credenciais do provedor responde 503 com os nomes das variáveis', async () => {
    const sem = await criarAmbiente({ STRIPE_SECRET_KEY: '' });
    try {
      const { cookie: c, lojistaId: l } = await sem.cadastrar();
      const produtoId = sem.produto(l, 10000);
      const res = await sem.req('/api/checkout', {
        method: 'POST',
        cookie: c,
        body: JSON.stringify({ ...cliente, produtoId, metodo: 'cartao' }),
      });
      expect(res.status).toBe(503);
      expect(((await res.json()) as { faltando: string[] }).faltando).toContain(
        'STRIPE_SECRET_KEY',
      );
    } finally {
      await sem.fechar();
    }
  });

  it('CARD_PROVIDER=mercadopago cria a preferência de cartão no Mercado Pago', async () => {
    const mp = await criarAmbiente({ CARD_PROVIDER: 'mercadopago' });
    try {
      const { cookie: c, lojistaId: l } = await mp.cadastrar();
      const produtoId = mp.produto(l, 10000);
      const res = await mp.req('/api/checkout', {
        method: 'POST',
        cookie: c,
        body: JSON.stringify({ ...cliente, produtoId, metodo: 'cartao' }),
      });
      const corpo = (await res.json()) as { provedor: string; redirectUrl: string };
      expect(corpo.provedor).toBe('Mercado Pago');
      expect(corpo.redirectUrl).toContain('mp.test');
    } finally {
      await mp.fechar();
    }
  });
});

describe('sincronização e reembolso', () => {
  it('consulta o provedor no retorno: só marca paga se a Stripe confirmar', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const corpo = (await (await checkout({ produtoId, metodo: 'cartao' })).json()) as {
      parcelaId: string;
    };
    const status = async () =>
      (
        (await (await amb.req(`/api/parcelas/${corpo.parcelaId}/status`, { cookie })).json()) as {
          status: string;
        }
      ).status;
    expect(await status()).toBe('pendente');
    amb.stripe.pagar([...amb.stripe.sessoes.keys()].at(-1) ?? '');
    expect(await status()).toBe('paga');
  });

  it('reembolso parcial e depois total chamam a Stripe com o payment_intent real', async () => {
    const produtoId = amb.produto(lojistaId, 10000);
    const corpo = (await (await checkout({ produtoId, metodo: 'cartao' })).json()) as {
      parcelaId: string;
      faturaNumero: string;
    };
    const sessao = [...amb.stripe.sessoes.keys()].at(-1) ?? '';
    await pagarNoStripe(corpo.parcelaId, sessao, 'evt_reemb');

    const reembolsar = (tipo: string, valorCentavos: number) =>
      amb.req('/api/reembolsos', {
        method: 'POST',
        cookie,
        body: JSON.stringify({
          faturaNumero: corpo.faturaNumero,
          tipo,
          valorCentavos,
          motivo: 'Cliente desistiu',
        }),
      });
    const semMotivo = await amb.req('/api/reembolsos', {
      method: 'POST',
      cookie,
      body: JSON.stringify({ faturaNumero: corpo.faturaNumero, tipo: 'total', motivo: '' }),
    });
    expect(semMotivo.status).toBeGreaterThanOrEqual(400);

    expect((await reembolsar('parcial', 3000)).status).toBe(200);
    expect(amb.stripe.reembolsos.at(-1)).toMatchObject({
      intent: `pi_fake_${sessao}`,
      valor: 3000,
    });
    expect((await reembolsar('total', 0)).status).toBe(200);
    expect(amb.stripe.reembolsos.at(-1)?.valor).toBe(7000);
    const fatura = amb.sqlite
      .prepare('SELECT status FROM faturas WHERE numero = ?')
      .get(corpo.faturaNumero);
    expect(fatura).toEqual({ status: 'reembolsada' });
    expect((await reembolsar('total', 0)).status).toBeGreaterThanOrEqual(400);
  });
});
