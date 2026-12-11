import { eq } from 'drizzle-orm';
import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { faturas, parcelas, vendas } from '../db/schema';
import type { Metodo, ProviderNome } from '../types';
import { anoCivil, dataLabel, horaLabel, somarDiasDataBr } from './dates';
import type { ParcelaCalculada } from './money';

export interface NovaVenda {
  lojistaId: string;
  produtoId: string;
  clienteNome: string;
  itemNome: string;
  metodo: Metodo;
  metodoLabel: string;
  provider: ProviderNome;
  totalCentavos: number;
  parcelas: ParcelaCalculada[];
  agora: Date;
}

export interface VendaCriada {
  vendaId: string;
  faturaId: string;
  faturaNumero: string;
  parcelas: Array<{ id: string; numero: number; total: number; valorCentavos: number }>;
}

/** Cria venda, fatura e parcelas pendentes. Nada é cobrado aqui. */
export async function criarVenda(db: AppDb, nova: NovaVenda): Promise<VendaCriada> {
  const nowIso = nova.agora.toISOString();
  const existentes = await db
    .select({ id: faturas.id })
    .from(faturas)
    .where(eq(faturas.lojistaId, nova.lojistaId));
  const faturaNumero = `INV-${anoCivil(nova.agora)}-${1001 + existentes.length}`;
  const vendaId = createId('vnd');
  const faturaId = createId('fat');
  const qtd = nova.parcelas.length;

  await db.insert(vendas).values({
    id: vendaId,
    lojistaId: nova.lojistaId,
    produtoId: nova.produtoId,
    clienteNome: nova.clienteNome,
    itemNome: nova.itemNome,
    valorCentavos: nova.totalCentavos,
    taxaCentavos: 0,
    metodo: nova.metodo,
    metodoLabel: nova.metodoLabel,
    status: 'pendente',
    parcelas: qtd,
    provider: nova.provider,
    providerRef: '',
    horaLabel: horaLabel(nova.agora),
    criadoEm: nowIso,
  });
  await db.insert(faturas).values({
    id: faturaId,
    lojistaId: nova.lojistaId,
    numero: faturaNumero,
    vendaId,
    clienteNome: nova.clienteNome,
    itemNome: qtd > 1 ? `${nova.itemNome} · ${qtd}×` : nova.itemNome,
    metodoLabel: nova.metodoLabel,
    valorCentavos: nova.totalCentavos,
    valorPagoCentavos: 0,
    valorReembolsadoCentavos: 0,
    status: 'pendente',
    vencimento: somarDiasDataBr(nova.agora, nova.parcelas[0]?.diasVencimento ?? 0),
    dataLabel: dataLabel(nova.agora),
    criadoEm: nowIso,
  });

  const criadas: VendaCriada['parcelas'] = [];
  for (const p of nova.parcelas) {
    const id = createId('prc');
    await db.insert(parcelas).values({
      id,
      lojistaId: nova.lojistaId,
      vendaId,
      faturaId,
      numero: p.numero,
      total: p.total,
      valorCentavos: p.valorCentavos,
      vencimento: somarDiasDataBr(nova.agora, p.diasVencimento),
      status: 'pendente',
      pagoEm: null,
      metodo: p.numero === 1 ? nova.metodo : 'cartao',
      provider: nova.provider,
    });
    criadas.push({ id, numero: p.numero, total: p.total, valorCentavos: p.valorCentavos });
  }
  return { vendaId, faturaId, faturaNumero, parcelas: criadas };
}

/** Remove um rascunho cuja cobrança nunca chegou a existir no provedor. */
export async function removerVenda(db: AppDb, venda: VendaCriada): Promise<void> {
  await db.delete(parcelas).where(eq(parcelas.faturaId, venda.faturaId));
  await db.delete(faturas).where(eq(faturas.id, venda.faturaId));
  await db.delete(vendas).where(eq(vendas.id, venda.vendaId));
}
