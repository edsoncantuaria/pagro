import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { extratos } from '../db/schema';
import { registrarEvento } from '../billing/audit';
import { RequestError } from '../errors';

export interface LinhaConciliacao {
  id: string;
  fonte: string;
  metodoKind: string;
  sistemaCentavos: number;
  extratoCentavos: number;
  divergenciaCentavos: number;
  status: string;
  observacao: string;
  resolvidoMotivo: string;
}

export interface ResumoConciliacao {
  totalSistemaCentavos: number;
  totalExtratoCentavos: number;
  totalDivergenciaCentavos: number;
  percentual: number;
  percentualTexto: string;
  divergenciasAbertas: number;
}

export function calcularResumoConciliacao(linhas: LinhaConciliacao[]): ResumoConciliacao {
  const totalSistemaCentavos = linhas.reduce((acc, l) => acc + l.sistemaCentavos, 0);
  // Divergência resolvida (explicada e aceita pelo operador) conta como conciliada.
  const totalExtratoCentavos = linhas.reduce(
    (acc, l) => acc + (l.status === 'resolvido' ? l.sistemaCentavos : l.extratoCentavos),
    0,
  );
  const totalDivergenciaCentavos = linhas
    .filter((l) => l.status !== 'resolvido')
    .reduce((acc, l) => acc + l.divergenciaCentavos, 0);
  const divergenciasAbertas = linhas.filter((l) => l.status === 'diverge').length;
  const percentual =
    totalSistemaCentavos > 0
      ? Math.round((totalExtratoCentavos / totalSistemaCentavos) * 1000) / 10
      : 100;
  const percentualTexto = `${percentual.toLocaleString('pt-BR', {
    minimumFractionDigits: percentual === 100 ? 0 : 1,
    maximumFractionDigits: 1,
  })}%`;
  return {
    totalSistemaCentavos,
    totalExtratoCentavos,
    totalDivergenciaCentavos,
    percentual,
    percentualTexto,
    divergenciasAbertas,
  };
}

export function detectarDivergencias(
  linhas: Array<{ fonte: string; sistemaCentavos: number; extratoCentavos: number }>,
): Array<{ fonte: string; divergenciaCentavos: number; status: 'bate' | 'diverge' }> {
  return linhas.map((l) => {
    const diff = Math.abs(l.sistemaCentavos - l.extratoCentavos);
    return {
      fonte: l.fonte,
      divergenciaCentavos: diff,
      status: diff === 0 ? 'bate' : 'diverge',
    };
  });
}

export async function resolverDivergencia(
  db: AppDb,
  lojistaId: string,
  extratoId: string,
  motivo: string,
): Promise<LinhaConciliacao | null> {
  const rows = await db
    .select()
    .from(extratos)
    .where(and(eq(extratos.id, extratoId), eq(extratos.lojistaId, lojistaId)))
    .limit(1);
  const item = rows[0];
  if (!item) return null;

  const motivoLimpo = motivo.trim();
  if (!motivoLimpo)
    throw new RequestError('Informe o motivo para resolver a divergência.', 'motivo');
  const nowIso = new Date().toISOString();

  await db
    .update(extratos)
    .set({
      status: 'resolvido',
      observacao: motivoLimpo,
      resolvidoMotivo: motivoLimpo,
      atualizadoEm: nowIso,
    })
    .where(and(eq(extratos.id, extratoId), eq(extratos.lojistaId, lojistaId)));

  await registrarEvento(db, {
    lojistaId,
    tipo: 'conciliacao',
    acao: 'Divergência resolvida',
    alvo: item.fonte,
    detalhes: { divergenciaCentavos: item.divergenciaCentavos, motivo: motivoLimpo },
  });

  return {
    id: item.id,
    fonte: item.fonte,
    metodoKind: item.metodoKind,
    sistemaCentavos: item.sistemaCentavos,
    extratoCentavos: item.extratoCentavos,
    divergenciaCentavos: item.divergenciaCentavos,
    status: 'resolvido',
    observacao: motivoLimpo,
    resolvidoMotivo: motivoLimpo,
  };
}

function centavosCsv(c: number): string {
  return (c / 100).toFixed(2).replace('.', ',');
}

function escaparCsv(v: string): string {
  if (/[;"\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function montarCsv(linhas: string[][]): string {
  return `\ufeff${linhas.map((l) => l.map(escaparCsv).join(';')).join('\n')}\n`;
}

export function gerarCsvConciliacao(linhas: LinhaConciliacao[]): string {
  const res = calcularResumoConciliacao(linhas);
  const dados: string[][] = [
    ['Fonte', 'Sistema (R$)', 'Extrato (R$)', 'Divergência (R$)', 'Status', 'Observação'],
  ];
  for (const l of linhas) {
    dados.push([
      l.fonte,
      centavosCsv(l.sistemaCentavos),
      centavosCsv(l.extratoCentavos),
      centavosCsv(l.divergenciaCentavos),
      l.status,
      l.observacao,
    ]);
  }
  dados.push([
    'TOTAL',
    centavosCsv(res.totalSistemaCentavos),
    centavosCsv(res.totalExtratoCentavos),
    centavosCsv(res.totalDivergenciaCentavos),
    `${res.percentualTexto} conciliado`,
    '',
  ]);
  return montarCsv(dados);
}

export function gerarCsvFaturas(
  lista: Array<{
    numero: string;
    clienteNome: string;
    itemNome: string;
    metodoLabel: string;
    status: string;
    valorCentavos: number;
    dataLabel: string;
  }>,
): string {
  const dados: string[][] = [['fatura', 'cliente', 'item', 'metodo', 'status', 'valor', 'data']];
  for (const f of lista) {
    dados.push([
      f.numero,
      f.clienteNome,
      f.itemNome,
      f.metodoLabel,
      f.status,
      centavosCsv(f.valorCentavos),
      f.dataLabel,
    ]);
  }
  return montarCsv(dados);
}
