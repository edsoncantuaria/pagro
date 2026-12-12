import { eq } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { assinaturas } from '../db/schema';
import { confirmarPagamentoParcela, parcelaPorReferencia } from './ledger';
import { registrarCobrancaDoCiclo } from './subscription-service';
import type { EventoResolvido } from './webhook-mp';

type Objeto = Record<string, unknown>;

export interface EventoStripe {
  id: string;
  type: string;
  data: { object: Objeto };
}

const texto = (o: Objeto | undefined, chave: string): string => {
  const v = o?.[chave];
  return typeof v === 'string' ? v : '';
};
const numero = (o: Objeto | undefined, chave: string): number => {
  const v = o?.[chave];
  return typeof v === 'number' ? v : 0;
};
const filho = (o: Objeto | undefined, chave: string): Objeto | undefined => {
  const v = o?.[chave];
  return v && typeof v === 'object' ? (v as Objeto) : undefined;
};

/** Id e metadados da assinatura numa fatura: campos antigos ou `parent.subscription_details` (API basil). */
function dadosDaFatura(fatura: Objeto): { subId: string; metadata?: Objeto } {
  const detalhes = filho(filho(fatura, 'parent'), 'subscription_details');
  return {
    subId: texto(fatura, 'subscription') || texto(detalhes, 'subscription'),
    metadata:
      filho(detalhes, 'metadata') ?? filho(filho(fatura, 'subscription_details'), 'metadata'),
  };
}

type AssinaturaRow = typeof assinaturas.$inferSelect;

/** Localiza pelo id da Stripe ou, se o checkout ainda não foi confirmado, pelo metadado da Pagro. */
async function assinaturaDoEvento(
  db: AppDb,
  subId: string,
  metadata?: Objeto,
): Promise<AssinaturaRow | null> {
  const chaves = [
    [assinaturas.providerRef, subId],
    [assinaturas.id, texto(metadata, 'assinatura')],
  ] as const;
  for (const [coluna, valor] of chaves) {
    if (!valor) continue;
    const rows = await db.select().from(assinaturas).where(eq(coluna, valor)).limit(1);
    if (rows[0]) return rows[0];
  }
  return null;
}

/** Traduz um evento verificado da Stripe em lojista + efeito. Devolve null se não for da Pagro. */
export async function resolverEventoStripe(
  db: AppDb,
  evento: EventoStripe,
): Promise<EventoResolvido | null> {
  const obj = evento.data.object;

  if (
    evento.type === 'checkout.session.completed' ||
    evento.type === 'checkout.session.async_payment_succeeded'
  ) {
    if (texto(obj, 'mode') === 'subscription') {
      const sub = await assinaturaDoEvento(db, texto(obj, 'id'), filho(obj, 'metadata'));
      if (!sub) return null;
      return {
        lojistaId: sub.lojistaId,
        aplicar: async () => {
          await db
            .update(assinaturas)
            .set({
              providerRef: texto(obj, 'subscription') || sub.providerRef,
              clienteRef: texto(obj, 'customer') || sub.clienteRef,
              status: 'ativa',
            })
            .where(eq(assinaturas.id, sub.id));
        },
      };
    }
    const parcela =
      (await parcelaPorReferencia(db, texto(filho(obj, 'metadata'), 'parcela'))) ??
      (await parcelaPorReferencia(db, texto(obj, 'id')));
    if (!parcela) return null;
    return {
      lojistaId: parcela.lojistaId,
      aplicar: async () => {
        if (texto(obj, 'payment_status') === 'paid') {
          await confirmarPagamentoParcela(db, parcela, texto(obj, 'payment_intent') || null);
        }
      },
    };
  }

  if (evento.type === 'invoice.paid' || evento.type === 'invoice.payment_failed') {
    const dados = dadosDaFatura(obj);
    const sub = await assinaturaDoEvento(db, dados.subId, dados.metadata);
    if (!sub) return null;
    return {
      lojistaId: sub.lojistaId,
      aplicar: async () => {
        if (evento.type === 'invoice.payment_failed') {
          await db.update(assinaturas).set({ status: 'atraso' }).where(eq(assinaturas.id, sub.id));
          return;
        }
        const linha = (obj.lines as { data?: Objeto[] } | undefined)?.data?.[0];
        await registrarCobrancaDoCiclo(db, sub, {
          id: texto(obj, 'id'),
          subscriptionId: dados.subId,
          valorCentavos: numero(obj, 'amount_paid'),
          paymentIntentId: texto(obj, 'payment_intent') || null,
          fimDoPeriodoSeg: numero(filho(linha, 'period'), 'end') || null,
        });
      },
    };
  }

  if (
    evento.type === 'customer.subscription.updated' ||
    evento.type === 'customer.subscription.deleted'
  ) {
    const sub = await assinaturaDoEvento(db, texto(obj, 'id'), filho(obj, 'metadata'));
    if (!sub) return null;
    let status = sub.status;
    if (evento.type === 'customer.subscription.deleted') status = 'cancelada';
    else if (filho(obj, 'pause_collection')) status = 'pausada';
    else if (obj.cancel_at_period_end === true) status = 'cancelada_fim_ciclo';
    else if (texto(obj, 'status') === 'past_due') status = 'atraso';
    else if (texto(obj, 'status') === 'active') status = 'ativa';
    return {
      lojistaId: sub.lojistaId,
      aplicar: async () => {
        await db
          .update(assinaturas)
          .set({ status, providerRef: texto(obj, 'id') || sub.providerRef })
          .where(eq(assinaturas.id, sub.id));
      },
    };
  }
  return null;
}
