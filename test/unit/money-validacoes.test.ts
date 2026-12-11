import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/auth';
import { validarCep, validarCpf } from '../../src/billing/documentos';
import {
  calcularDescontoPix,
  calcularParcelas,
  calcularTaxaCentavos,
  formatBrlCentavos,
} from '../../src/billing/money';
import { validarReembolsoInput } from '../../src/billing/refund-service';
import { ConfigError } from '../../src/errors';
import { provedorCartao, smtpConfig, statusIntegracoes, stripeConfig } from '../../src/config';
import type { Env } from '../../src/types';

const TAXAS = {
  cartaoPct: 2.99,
  cartaoFixaCentavos: 39,
  pixPct: 3.99,
  boletoPct: 3.0,
  descontoPixPct: 5,
};

describe('Dinheiro, parcelamento, taxas (centavos inteiros)', () => {
  it('formata centavos em pt-BR corretamente', () => {
    expect(formatBrlCentavos(14990).replace(/\u00a0/g, ' ')).toBe('R$ 149,90');
    expect(formatBrlCentavos(4823000).replace(/\u00a0/g, ' ')).toBe('R$ 48.230,00');
  });

  it('divide parcelado 3× e 12× ajustando o resto na última parcela', () => {
    const p3 = calcularParcelas(14990, 'parcelado', 3);
    expect(p3).toHaveLength(3);
    expect(p3[0]?.valorCentavos).toBe(4996);
    expect(p3[2]?.valorCentavos).toBe(4998);
    expect(p3.reduce((a, x) => a + x.valorCentavos, 0)).toBe(14990);

    const p12 = calcularParcelas(14990, 'parcelado', 12);
    expect(p12).toHaveLength(12);
    expect(p12.reduce((a, x) => a + x.valorCentavos, 0)).toBe(14990);
    expect(p12[11]?.valorCentavos).toBe(1251);
  });

  it('calcula 50% agora + 50% em 30 dias com 2ª parcela pendente', () => {
    const metade = calcularParcelas(14990, 'metade', 2);
    expect(metade).toHaveLength(2);
    expect(metade[0]).toMatchObject({ valorCentavos: 7495, pagaAgora: true, diasVencimento: 0 });
    expect(metade[1]).toMatchObject({ valorCentavos: 7495, pagaAgora: false, diasVencimento: 30 });
  });

  it('aplica desconto Pix de 5% (R$ 149,90 → R$ 142,41)', () => {
    const res = calcularDescontoPix(14990, 5);
    expect(res.totalCentavos).toBe(14241);
    expect(res.descontoCentavos).toBe(749);
  });

  it('calcula taxas de cartão, Pix e boleto em centavos', () => {
    expect(calcularTaxaCentavos('cartao', 14990, TAXAS)).toBe(487);
    expect(calcularTaxaCentavos('pix', 14241, TAXAS)).toBe(568);
    expect(calcularTaxaCentavos('boleto', 14990, TAXAS)).toBe(449);
  });
});

describe('Configuração por ambiente', () => {
  const env = (v: Record<string, string>) => v as unknown as Env;

  it('exige as variáveis de cada provedor e diz quais faltam', () => {
    try {
      stripeConfig(env({}));
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as ConfigError).faltando).toEqual(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']);
    }
    expect(() => smtpConfig(env({ SMTP_HOST: 'h' }))).toThrow(ConfigError);
    expect(() =>
      smtpConfig(
        env({ SMTP_HOST: 'h', SMTP_PORT: 'x', SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_FROM: 'f' }),
      ),
    ).toThrow(/SMTP_PORT/);
  });

  it('recusa chave Stripe malformada e usa a API oficial por padrão', () => {
    expect(() =>
      stripeConfig(env({ STRIPE_SECRET_KEY: 'abc', STRIPE_WEBHOOK_SECRET: 'w' })),
    ).toThrow(ConfigError);
    const ok = stripeConfig(env({ STRIPE_SECRET_KEY: 'sk_live_abc', STRIPE_WEBHOOK_SECRET: 'w' }));
    expect(ok.apiBase).toBe('https://api.stripe.com');
  });

  it('escolhe o provedor de cartão por CARD_PROVIDER', () => {
    expect(provedorCartao(env({}))).toBe('Stripe');
    expect(provedorCartao(env({ CARD_PROVIDER: 'mercadopago' }))).toBe('Mercado Pago');
    expect(() => provedorCartao(env({ CARD_PROVIDER: 'outro' }))).toThrow(ConfigError);
  });

  it('resume integrações sem expor segredos', () => {
    const s = statusIntegracoes(
      env({ STRIPE_SECRET_KEY: 'sk_live_abc', STRIPE_WEBHOOK_SECRET: 'w' }),
    );
    expect(s.stripe).toEqual({ configurado: true, modo: 'producao' });
    expect(s.mercadopago.configurado).toBe(false);
    expect(JSON.stringify(s)).not.toContain('sk_live');
  });
});

describe('Validações (documentos, reembolso, PBKDF2)', () => {
  it('valida CPF e CEP', () => {
    expect(validarCpf('52998224725')).toBe(true);
    expect(validarCpf('11111111111')).toBe(false);
    expect(validarCpf('52998224726')).toBe(false);
    expect(validarCep('01310100')).toBe(true);
    expect(validarCep('0131010')).toBe(false);
  });

  it('exige motivo obrigatório e respeita limite de reembolso', () => {
    expect(
      validarReembolsoInput({ disponivelCentavos: 14990, valorCentavos: 14990, motivo: '' }).erro,
    ).toBeTruthy();
    expect(
      validarReembolsoInput({
        disponivelCentavos: 14990,
        valorCentavos: 14990,
        motivo: 'Outro',
        motivoOutro: '',
      }).erro,
    ).toBeTruthy();
    expect(
      validarReembolsoInput({
        disponivelCentavos: 14990,
        valorCentavos: 15000,
        motivo: 'Arrependimento',
      }).erro,
    ).toContain('saldo');
    expect(
      validarReembolsoInput({
        disponivelCentavos: 14990,
        valorCentavos: 5000,
        motivo: 'Outro',
        motivoOutro: 'Troca de item',
      }).motivoFinal,
    ).toBe('Outro: Troca de item');
  });

  it('gera e verifica hash PBKDF2-SHA256', async () => {
    const hash = await hashPassword('senha-de-teste');
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('senha-de-teste', hash)).toBe(true);
    expect(await verifyPassword('errada', hash)).toBe(false);
  });
});
