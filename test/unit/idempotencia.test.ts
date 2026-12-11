import { beforeEach, describe, expect, it } from 'vitest';
import { processarWebhookIdempotente } from '../../src/billing/webhooks';
import { getDb } from '../../src/db/client';
import { criarBancoTeste } from '../support/d1';

let db: ReturnType<typeof getDb>;
let contar: () => number;

beforeEach(() => {
  const banco = criarBancoTeste();
  db = getDb(banco.d1);
  contar = () =>
    (banco.sqlite.prepare('SELECT COUNT(*) AS n FROM webhook_events').get() as { n: number }).n;
});

const evento = (id: string, aplicar: () => Promise<void>) => ({
  lojistaId: 'loj_teste',
  eventoExternoId: id,
  origem: 'Stripe' as const,
  tipo: 'checkout.session.completed',
  payload: { id },
  aplicar,
});

describe('Idempotência de webhooks', () => {
  it('reprocessar o mesmo evento entregue com 200 não duplica registro nem efeito', async () => {
    let efeitos = 0;
    const aplicar = async () => {
      efeitos += 1;
    };

    const primeira = await processarWebhookIdempotente(db, evento('evt_idemp_1', aplicar));
    expect(primeira).toMatchObject({ duplicado: false, statusHttp: 200, efeitoAplicado: true });

    const segunda = await processarWebhookIdempotente(db, evento('evt_idemp_1', aplicar));
    expect(segunda).toMatchObject({ duplicado: true, efeitoAplicado: false });
    expect(efeitos).toBe(1);
    expect(contar()).toBe(1);
  });

  it('evento que falhou responde 500 e o reenvio aplica o efeito, incrementa tentativas e vira 200', async () => {
    const falha = await processarWebhookIdempotente(
      db,
      evento('evt_fail_1', async () => {
        throw new Error('banco indisponível');
      }),
    );
    expect(falha).toMatchObject({ statusHttp: 500, tentativas: 1, efeitoAplicado: false });

    let efeitos = 0;
    const retry = await processarWebhookIdempotente(
      db,
      evento('evt_fail_1', async () => {
        efeitos += 1;
      }),
    );
    expect(retry).toMatchObject({ statusHttp: 200, tentativas: 2, duplicado: false });
    expect(efeitos).toBe(1);
    expect(contar()).toBe(1);
  });
});
