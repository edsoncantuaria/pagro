import { and, eq, or, sql } from 'drizzle-orm';
import { parseTaxas } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, lojistas, parcelas, vendas } from '../db/schema';
import type { Metodo } from '../types';
import { registrarEvento } from './audit';
import { calcularTaxaCentavos } from './money';

export type ParcelaRow = typeof parcelas.$inferSelect;

export async function parcelaPorId(
  db: AppDb,
  lojistaId: string,
  id: string,
): Promise<ParcelaRow | null> {
  const rows = await db
    .select()
    .from(parcelas)
    .where(and(eq(parcelas.id, id), eq(parcelas.lojistaId, lojistaId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Localiza a parcela pelo id interno, pela sessão/preferência ou pelo pagamento no provedor. */
export async function parcelaPorReferencia(db: AppDb, ref: string): Promise<ParcelaRow | null> {
  if (!ref) return null;
  const rows = await db
    .select()
    .from(parcelas)
    .where(
      or(eq(parcelas.id, ref), eq(parcelas.providerRef, ref), eq(parcelas.providerPaymentRef, ref)),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** Recalcula valor pago e status de fatura e venda a partir das parcelas. */
export async function recalcularFatura(db: AppDb, faturaId: string): Promise<void> {
  const [fatura] = await db.select().from(faturas).where(eq(faturas.id, faturaId)).limit(1);
  if (!fatura) return;
  const lista = await db.select().from(parcelas).where(eq(parcelas.faturaId, faturaId));
  const pago = lista.filter((p) => p.status === 'paga').reduce((a, p) => a + p.valorCentavos, 0);
  const todasPagas = lista.length > 0 && lista.every((p) => p.status === 'paga');
  const reembolsadoTudo = pago > 0 && fatura.valorReembolsadoCentavos >= pago;

  let status: string;
  if (reembolsadoTudo) status = 'reembolsada';
  else if (todasPagas) status = 'paga';
  else if (pago > 0) status = 'parcial';
  else if (lista.some((p) => p.status === 'pendente')) status = 'pendente';
  else status = 'vencida';

  await db.update(faturas).set({ valorPagoCentavos: pago, status }).where(eq(faturas.id, faturaId));
  const statusVenda = reembolsadoTudo
    ? 'reembolsado'
    : todasPagas
      ? 'aprovado'
      : pago > 0
        ? 'parcial'
        : 'pendente';
  await db.update(vendas).set({ status: statusVenda }).where(eq(vendas.id, fatura.vendaId));
}

/** Marca a parcela como paga uma única vez (idempotente). Devolve false se já estava paga. */
export async function confirmarPagamentoParcela(
  db: AppDb,
  parcela: ParcelaRow,
  paymentRef: string | null,
): Promise<boolean> {
  const atualizadas = await db
    .update(parcelas)
    .set({
      status: 'paga',
      pagoEm: new Date().toISOString(),
      providerPaymentRef: paymentRef ?? parcela.providerPaymentRef,
    })
    .where(and(eq(parcelas.id, parcela.id), sql`${parcelas.status} != 'paga'`))
    .returning({ id: parcelas.id });
  if (atualizadas.length === 0) return false;

  const [loj] = await db
    .select({ taxasJson: lojistas.taxasJson })
    .from(lojistas)
    .where(eq(lojistas.id, parcela.lojistaId))
    .limit(1);
  if (loj) {
    const taxa = calcularTaxaCentavos(
      parcela.metodo as Metodo,
      parcela.valorCentavos,
      parseTaxas(loj.taxasJson),
    );
    await db.update(parcelas).set({ taxaCentavos: taxa }).where(eq(parcelas.id, parcela.id));
    await db
      .update(vendas)
      .set({ taxaCentavos: sql`${vendas.taxaCentavos} + ${taxa}` })
      .where(eq(vendas.id, parcela.vendaId));
  }
  await recalcularFatura(db, parcela.faturaId);
  await registrarEvento(db, {
    lojistaId: parcela.lojistaId,
    tipo: 'pagamento',
    acao: 'Pagamento confirmado',
    alvo: `${parcela.numero}/${parcela.total} · ${parcela.provider}`,
    detalhes: { parcelaId: parcela.id, valorCentavos: parcela.valorCentavos },
  });
  return true;
}

/** Encerra uma parcela pendente que o provedor informou como expirada ou recusada. */
export async function encerrarParcela(
  db: AppDb,
  parcela: ParcelaRow,
  status: 'vencida' | 'cancelada',
): Promise<boolean> {
  const atualizadas = await db
    .update(parcelas)
    .set({ status })
    .where(and(eq(parcelas.id, parcela.id), eq(parcelas.status, 'pendente')))
    .returning({ id: parcelas.id });
  if (atualizadas.length === 0) return false;
  await recalcularFatura(db, parcela.faturaId);
  return true;
}
