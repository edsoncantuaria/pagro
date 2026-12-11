import type { AppDb } from '../db/client';
import type { Env } from '../types';
import { mercadoPagoGateway } from './gateways/mercadopago';
import { stripeGateway } from './gateways/stripe';
import { type ParcelaRow, confirmarPagamentoParcela } from './ledger';

/**
 * Consulta o provedor e confirma a parcela se ela já foi paga. Complementa o webhook:
 * cobre o retorno do cliente ao site e a espera pelo Pix. Nunca marca como paga sem confirmação.
 */
export async function sincronizarParcela(
  db: AppDb,
  env: Env,
  parcela: ParcelaRow,
): Promise<boolean> {
  if (parcela.status === 'paga' || !parcela.providerRef) return parcela.status === 'paga';

  if (parcela.provider === 'Stripe' && parcela.providerRef.startsWith('cs_')) {
    const sessao = await stripeGateway(env).buscarSessao(parcela.providerRef);
    if (!sessao.pago) return false;
    return confirmarPagamentoParcela(db, parcela, sessao.paymentIntentId).then(() => true);
  }

  if (parcela.provider === 'Mercado Pago' && parcela.providerPaymentRef) {
    const pagamento = await mercadoPagoGateway(env).buscarPagamento(parcela.providerPaymentRef);
    if (pagamento.status !== 'approved') return false;
    return confirmarPagamentoParcela(db, parcela, pagamento.id).then(() => true);
  }
  return false;
}
