import type { AppDb } from '../db/client';
import type { Env } from '../types';
import { confirmarPagamentoParcela, encerrarParcela, parcelaPorReferencia } from './ledger';
import { mercadoPagoGateway } from './gateways/mercadopago';

export interface EventoResolvido {
  lojistaId: string;
  aplicar: () => Promise<void>;
}

/**
 * Notificações do Mercado Pago trazem só o id do pagamento: o estado real é consultado na API
 * e a parcela é localizada pelo `external_reference` (id da parcela) gravado na criação.
 */
export async function resolverEventoMercadoPago(
  db: AppDb,
  env: Env,
  paymentId: string,
): Promise<EventoResolvido | null> {
  const pagamento = await mercadoPagoGateway(env).buscarPagamento(paymentId);
  const parcela =
    (await parcelaPorReferencia(db, pagamento.referencia)) ??
    (await parcelaPorReferencia(db, pagamento.id));
  if (!parcela) return null;

  return {
    lojistaId: parcela.lojistaId,
    aplicar: async () => {
      if (pagamento.status === 'approved') {
        await confirmarPagamentoParcela(db, parcela, pagamento.id);
      } else if (pagamento.status === 'cancelled' || pagamento.status === 'expired') {
        // Ignora cancelamento de uma cobrança antiga se a parcela já ganhou outra.
        const cobrancaAtual = [parcela.providerRef, parcela.providerPaymentRef].includes(
          pagamento.id,
        );
        if (cobrancaAtual) await encerrarParcela(db, parcela, 'vencida');
      }
    },
  };
}
