import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/auth';
import { ProductionGuardError, assertTestModeBilling } from '../../src/billing/guard';
import {
  calcularDescontoPix,
  calcularParcelas,
  calcularProRataCentavos,
  calcularTaxaCentavos,
  formatBrlCentavos,
  validarCartao,
  validarLuhn,
} from '../../src/billing/money';
import { validarReembolsoInput } from '../../src/billing/refund-service';

const TAXAS_DEMO = {
  cartaoPct: 2.99,
  cartaoFixaCentavos: 39,
  pixPct: 3.99,
  boletoPct: 3.0,
  descontoPixPct: 5,
};

describe('Dinheiro, parcelamento, taxas e pró-rata (centavos inteiros)', () => {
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
    expect(calcularTaxaCentavos('cartao', 14990, TAXAS_DEMO)).toBe(487);
    expect(calcularTaxaCentavos('pix', 14241, TAXAS_DEMO)).toBe(568);
    expect(calcularTaxaCentavos('boleto', 14990, TAXAS_DEMO)).toBe(449);
  });

  it('calcula pró-rata na troca de plano', () => {
    expect(calcularProRataCentavos(4900, 19900, 21.8, 31)).toBe(10548);
    expect(calcularProRataCentavos(19900, 4900, 22, 31)).toBe(0);
  });
});

describe('Guard de produção', () => {
  it('permite cobrança apenas com APP_ENV=test e modo teste', () => {
    const res = assertTestModeBilling({ APP_ENV: 'test', STRIPE_MODE: 'test', MP_MODE: 'test' });
    expect(res.stripeMode).toBe('simulator');
    expect(res.mercadoPagoMode).toBe('simulator');
  });

  it('recusa APP_ENV=production ou ausente', () => {
    expect(() => assertTestModeBilling({ APP_ENV: 'production' })).toThrow(ProductionGuardError);
    expect(() => assertTestModeBilling({})).toThrow(ProductionGuardError);
  });

  it('recusa modo cliente producao e chaves live', () => {
    expect(() => assertTestModeBilling({ APP_ENV: 'test' }, 'producao')).toThrow(
      ProductionGuardError,
    );
    expect(() =>
      assertTestModeBilling({ APP_ENV: 'test', STRIPE_SECRET_KEY: 'sk_live_abc123' }),
    ).toThrow(ProductionGuardError);
    expect(() =>
      assertTestModeBilling({ APP_ENV: 'test', MP_ACCESS_TOKEN: 'APP_USR-123' }),
    ).toThrow(ProductionGuardError);
  });
});

describe('Validações (Luhn, cartão, reembolso, PBKDF2)', () => {
  it('valida Luhn para cartões de teste e rejeita número inválido', () => {
    expect(validarLuhn('4242424242424242')).toBe(true);
    expect(validarLuhn('4000000000000002')).toBe(true);
    expect(validarLuhn('4242424242424241')).toBe(false);
  });

  it('valida validade futura e CVC', () => {
    const ref = new Date('2026-12-09T12:00:00Z');
    expect(
      validarCartao({
        numero: '4242 4242 4242 4242',
        validade: '12/28',
        cvc: '123',
        nome: 'Mariana Lopes',
        referencia: ref,
      }),
    ).toBeNull();
    expect(
      validarCartao({
        numero: '4242 4242 4242 4242',
        validade: '01/25',
        cvc: '123',
        nome: 'Mariana Lopes',
        referencia: ref,
      }),
    ).toContain('vencido');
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
    const hash = await hashPassword('fita-demo');
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('fita-demo', hash)).toBe(true);
    expect(await verifyPassword('errada', hash)).toBe(false);
  });
});
