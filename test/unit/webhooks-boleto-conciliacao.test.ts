import { describe, expect, it } from 'vitest';
import {
  hmacSha256Hex,
  verifyMercadoPagoSignature,
  verifyStripeSignature,
} from '../../src/billing/webhooks';
import {
  calcularResumoConciliacao,
  detectarDivergencias,
  gerarCsvConciliacao,
} from '../../src/conciliacao/service';
import {
  crc16Ccitt,
  gerarBoleto,
  gerarPixEmv,
  modulo10,
  validarLinhaDigitavel,
} from '../../src/mp/pix-boleto';

describe('Assinatura de webhooks Stripe e Mercado Pago', () => {
  it('aceita Stripe-Signature válida e rejeita inválida ou expirada', async () => {
    const secret = 'whsec_teste_fita';
    const body = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded' });
    const now = 1_765_300_000;
    const sig = await hmacSha256Hex(secret, `${now}.${body}`);
    const header = `t=${now},v1=${sig}`;

    expect(await verifyStripeSignature(body, header, secret, 300, now + 10)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${now},v1=deadbeef`, secret, 300, now + 10)).toBe(
      false,
    );
    expect(await verifyStripeSignature(body, header, secret, 300, now + 400)).toBe(false);
  });

  it('aceita x-signature Mercado Pago válida e rejeita adulterada', async () => {
    const secret = 'mp_whsec_teste';
    const dataId = 'mp_pay_999';
    const reqId = 'req-123';
    const ts = '1765300000';
    const manifest = `id:${dataId};request-id:${reqId};ts:${ts};`;
    const v1 = await hmacSha256Hex(secret, manifest);

    expect(
      await verifyMercadoPagoSignature({
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: reqId,
        dataId,
        webhookSecret: secret,
      }),
    ).toBe(true);
    expect(
      await verifyMercadoPagoSignature({
        xSignature: `ts=${ts},v1=0000`,
        xRequestId: reqId,
        dataId,
        webhookSecret: secret,
      }),
    ).toBe(false);
  });
});

describe('Mercado Pago — Pix EMV e Boleto (módulo 10/11)', () => {
  it('gera Pix EMV determinístico com CRC16 válido', () => {
    const emv = gerarPixEmv({
      chave: 'fita-demo@aurora.exemplo',
      nomeRecebedor: 'Papelaria Aurora',
      cidade: 'São Paulo',
      valorCentavos: 14241,
      txid: 'FITA1042',
    });
    expect(emv).toContain('br.gov.bcb.pix');
    expect(emv).toContain('142.41');
    const semCrc = emv.slice(0, -4);
    expect(emv.slice(-4)).toBe(crc16Ccitt(semCrc));
  });

  it('gera boleto com linha digitável válida (módulo 10 e módulo 11) e vencimento em 3 dias úteis', () => {
    const boleto = gerarBoleto({
      valorCentavos: 14990,
      nossoNumero: '00001042',
      baseData: new Date('2026-12-09T14:32:00-03:00'),
    });
    expect(validarLinhaDigitavel(boleto.linhaDigitavel)).toBe(true);
    expect(boleto.vencimentoBr).toBe('14/12/2026');
    expect(modulo10('237900000')).toBeGreaterThanOrEqual(0);
    // Alterar um dígito invalida
    const adulterada = `${boleto.linhaDigitavel.slice(0, -1)}${boleto.linhaDigitavel.endsWith('0') ? '1' : '0'}`;
    expect(validarLinhaDigitavel(adulterada)).toBe(false);
  });
});

describe('Conciliação e divergência de R$ 140,00', () => {
  it('detecta divergência de R$ 140,00 e zera após resolução', () => {
    const linhas = [
      {
        id: '1',
        fonte: 'Stripe · cartão',
        metodoKind: 'cartao',
        sistemaCentavos: 3148000,
        extratoCentavos: 3148000,
        divergenciaCentavos: 0,
        status: 'bate',
        observacao: 'OK',
        resolvidoMotivo: '',
      },
      {
        id: '2',
        fonte: 'Mercado Pago · Pix',
        metodoKind: 'pix',
        sistemaCentavos: 1275000,
        extratoCentavos: 1275000,
        divergenciaCentavos: 0,
        status: 'bate',
        observacao: 'OK',
        resolvidoMotivo: '',
      },
      {
        id: '3',
        fonte: 'Mercado Pago · boleto',
        metodoKind: 'boleto',
        sistemaCentavos: 400000,
        extratoCentavos: 386000,
        divergenciaCentavos: 14000,
        status: 'diverge',
        observacao: '1 boleto',
        resolvidoMotivo: '',
      },
    ];

    const det = detectarDivergencias(linhas);
    expect(det[2]).toEqual({
      fonte: 'Mercado Pago · boleto',
      divergenciaCentavos: 14000,
      status: 'diverge',
    });

    const resumoAntes = calcularResumoConciliacao(linhas);
    expect(resumoAntes.totalSistemaCentavos).toBe(4823000);
    expect(resumoAntes.totalExtratoCentavos).toBe(4809000);
    expect(resumoAntes.totalDivergenciaCentavos).toBe(14000);
    expect(resumoAntes.percentual).toBe(99.7);

    // Após resolver
    linhas[2]!.extratoCentavos = 400000;
    linhas[2]!.divergenciaCentavos = 0;
    linhas[2]!.status = 'resolvido';
    const resumoDepois = calcularResumoConciliacao(linhas);
    expect(resumoDepois.totalDivergenciaCentavos).toBe(0);
    expect(resumoDepois.percentual).toBe(100);
    expect(resumoDepois.percentualTexto).toBe('100%');

    const csv = gerarCsvConciliacao(linhas);
    expect(csv).toContain('48230,00');
    expect(csv).toContain('100% conciliado');
  });
});
