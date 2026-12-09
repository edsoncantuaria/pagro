import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { faturas, parcelas } from '../db/schema';
import { formatBrlCentavos } from './money';

export async function gerarReciboTexto(
  db: AppDb,
  lojistaId: string,
  faturaNumeroOuId: string,
  nomeLoja: string,
): Promise<string | null> {
  const rows = await db
    .select()
    .from(faturas)
    .where(and(eq(faturas.lojistaId, lojistaId), eq(faturas.numero, faturaNumeroOuId)))
    .limit(1);
  let fat = rows[0];
  if (!fat) {
    const byId = await db
      .select()
      .from(faturas)
      .where(and(eq(faturas.lojistaId, lojistaId), eq(faturas.id, faturaNumeroOuId)))
      .limit(1);
    fat = byId[0];
  }
  if (!fat) return null;

  const parcs = await db
    .select()
    .from(parcelas)
    .where(and(eq(parcelas.faturaId, fat.id), eq(parcelas.lojistaId, lojistaId)));
  const ordenadas = [...parcs].sort((a, b) => a.numero - b.numero);

  const linhas = [
    `${nomeLoja.toUpperCase()} — RECIBO (MODO TESTE / DEMONSTRAÇÃO)`,
    `${fat.numero} · ${fat.dataLabel}/2026 · modo teste`,
    '--------------------------------------------------',
    `Cliente: ${fat.clienteNome}`,
    `Item: ${fat.itemNome}`,
    `Método: ${fat.metodoLabel}`,
    `Status: ${fat.status}`,
    `Total: ${formatBrlCentavos(fat.valorCentavos)}`,
  ];

  if (fat.valorReembolsadoCentavos > 0) {
    linhas.push(`Estornado: ${formatBrlCentavos(fat.valorReembolsadoCentavos)}`);
  }

  if (ordenadas.length > 1) {
    linhas.push('', 'Parcelas:');
    for (const p of ordenadas) {
      linhas.push(
        `  - ${p.numero}/${p.total}: ${formatBrlCentavos(p.valorCentavos)} (venc. ${p.vencimento}) [${p.status}]`,
      );
    }
  }

  linhas.push(
    '',
    'Este recibo foi emitido em modo teste/sandbox e não corresponde a uma cobrança real.',
  );
  return `${linhas.join('\n')}\n`;
}
