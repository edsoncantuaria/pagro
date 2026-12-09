import { describe, expect, it } from 'vitest';
import { processarWebhookIdempotente } from '../../src/billing/webhooks';
import type { AppDb } from '../../src/db/client';

interface FakeEventRow {
  id: string;
  lojistaId: string;
  eventoExternoId: string;
  origem: string;
  tipo: string;
  payloadJson: string;
  statusHttp: number;
  tentativas: number;
  idempotencyKey: string;
  horaLabel: string;
  processadoEm: string | null;
  criadoEm: string;
}

function createMockWebhookDb() {
  const store = new Map<string, FakeEventRow>();
  let inserts = 0;

  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => Array.from(store.values()).slice(0, 1),
        }),
      }),
    }),
    insert: () => ({
      values: async (row: FakeEventRow) => {
        inserts += 1;
        store.set(row.idempotencyKey, { ...row });
      },
    }),
    update: () => ({
      set: (patch: Partial<FakeEventRow>) => ({
        where: async () => {
          for (const [k, v] of store.entries()) {
            store.set(k, { ...v, ...patch });
          }
        },
      }),
    }),
  };

  return {
    db: db as unknown as AppDb,
    getInserts: () => inserts,
    getRows: () => Array.from(store.values()),
  };
}

describe('Idempotência de webhooks', () => {
  it('reprocessar o mesmo evento 200 duas vezes não duplica registro nem efeito', async () => {
    const mock = createMockWebhookDb();

    const first = await processarWebhookIdempotente(mock.db, {
      lojistaId: 'loj_aurora',
      eventoExternoId: 'evt_idemp_1',
      origem: 'Stripe',
      tipo: 'payment_intent.succeeded',
      payload: { id: 'evt_idemp_1' },
    });
    expect(first.duplicado).toBe(false);
    expect(first.statusHttp).toBe(200);
    expect(first.efeitoAplicado).toBe(true);

    const second = await processarWebhookIdempotente(mock.db, {
      lojistaId: 'loj_aurora',
      eventoExternoId: 'evt_idemp_1',
      origem: 'Stripe',
      tipo: 'payment_intent.succeeded',
      payload: { id: 'evt_idemp_1' },
    });
    expect(second.duplicado).toBe(true);
    expect(second.efeitoAplicado).toBe(false);
    expect(mock.getInserts()).toBe(1);
    expect(mock.getRows()).toHaveLength(1);
  });

  it('reenviar evento 500 promove para 200 e incrementa tentativas sem duplicar', async () => {
    const mock = createMockWebhookDb();

    const fail = await processarWebhookIdempotente(mock.db, {
      lojistaId: 'loj_aurora',
      eventoExternoId: 'evt_fail_1',
      origem: 'Stripe',
      tipo: 'payment_intent.succeeded',
      payload: { id: 'evt_fail_1', delivery_error: 'HTTP 500' },
      simularFalha: true,
    });
    expect(fail.statusHttp).toBe(500);
    expect(fail.tentativas).toBe(1);

    const retry = await processarWebhookIdempotente(mock.db, {
      lojistaId: 'loj_aurora',
      eventoExternoId: 'evt_fail_1',
      origem: 'Stripe',
      tipo: 'payment_intent.succeeded',
      payload: { id: 'evt_fail_1', delivery_error: 'HTTP 500' },
    });
    expect(retry.statusHttp).toBe(200);
    expect(retry.tentativas).toBe(2);
    expect(retry.duplicado).toBe(false);
    expect(mock.getInserts()).toBe(1);
  });
});
