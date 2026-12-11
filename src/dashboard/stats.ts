import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import type { AppDb } from '../db/client';
import { assinaturas, parcelas, reembolsos, vendas } from '../db/schema';
import { dataLabel, inicioDoDia, inicioDoMes, inicioDoMesAnterior } from '../billing/dates';

export interface DiaReceita {
  rotulo: string;
  valorCentavos: number;
}

export interface PorMetodo {
  metodo: 'Cartão' | 'Pix' | 'Boleto';
  valorCentavos: number;
  qtd: number;
  pct: number;
}

export interface EstatisticasPainel {
  brutoCentavos: number;
  taxasCentavos: number;
  vendasQtd: number;
  variacaoPct: number | null;
  aReceberCentavos: number;
  mrrCentavos: number;
  assinantes: number;
  reembolsosQtd: number;
  reembolsosCentavos: number;
  semana: DiaReceita[];
  porMetodo: PorMetodo[];
  vendasRecentes: Array<typeof vendas.$inferSelect & { pagoCentavos: number }>;
}

const NOMES_METODO = { cartao: 'Cartão', pix: 'Pix', boleto: 'Boleto' } as const;
const soma = (valores: number[]): number => valores.reduce((a, v) => a + v, 0);

/** Números do painel calculados só a partir de parcelas pagas, reembolsos e assinaturas reais. */
export async function calcularEstatisticas(
  db: AppDb,
  lojistaId: string,
  agora = new Date(),
): Promise<EstatisticasPainel> {
  const inicioMes = inicioDoMes(agora);
  const inicioAnterior = inicioDoMesAnterior(agora);
  const dias = Array.from({ length: 7 }, (_, i) =>
    inicioDoDia(new Date(agora.getTime() - (6 - i) * 86_400_000)),
  );

  const [pagasDesdeOMesAnterior, pendentes, subs, reembolsosMes, recentes] = await Promise.all([
    db
      .select()
      .from(parcelas)
      .where(
        and(
          eq(parcelas.lojistaId, lojistaId),
          eq(parcelas.status, 'paga'),
          gte(parcelas.pagoEm, inicioAnterior.toISOString()),
        ),
      ),
    db
      .select({ valorCentavos: parcelas.valorCentavos })
      .from(parcelas)
      .where(and(eq(parcelas.lojistaId, lojistaId), eq(parcelas.status, 'pendente'))),
    db
      .select({ precoCentavos: assinaturas.precoCentavos })
      .from(assinaturas)
      .where(and(eq(assinaturas.lojistaId, lojistaId), eq(assinaturas.status, 'ativa'))),
    db
      .select({ valorCentavos: reembolsos.valorCentavos })
      .from(reembolsos)
      .where(
        and(eq(reembolsos.lojistaId, lojistaId), gte(reembolsos.criadoEm, inicioMes.toISOString())),
      ),
    db
      .select()
      .from(vendas)
      .where(eq(vendas.lojistaId, lojistaId))
      .orderBy(desc(vendas.criadoEm))
      .limit(12),
  ]);

  const pagoPorVenda = new Map<string, number>();
  if (recentes.length > 0) {
    const pagasRecentes = await db
      .select({ vendaId: parcelas.vendaId, valorCentavos: parcelas.valorCentavos })
      .from(parcelas)
      .where(
        and(
          eq(parcelas.status, 'paga'),
          inArray(
            parcelas.vendaId,
            recentes.map((v) => v.id),
          ),
        ),
      );
    for (const p of pagasRecentes) {
      pagoPorVenda.set(p.vendaId, (pagoPorVenda.get(p.vendaId) ?? 0) + p.valorCentavos);
    }
  }

  const noInstante = (p: { pagoEm: string | null }): number => new Date(p.pagoEm ?? 0).getTime();
  const doMes = pagasDesdeOMesAnterior.filter((p) => noInstante(p) >= inicioMes.getTime());
  const doMesAnterior = pagasDesdeOMesAnterior.filter(
    (p) => noInstante(p) >= inicioAnterior.getTime() && noInstante(p) < inicioMes.getTime(),
  );
  const bruto = soma(doMes.map((p) => p.valorCentavos));
  const brutoAnterior = soma(doMesAnterior.map((p) => p.valorCentavos));

  const porMetodo = (['cartao', 'pix', 'boleto'] as const).map((m) => {
    const lista = doMes.filter((p) => p.metodo === m);
    const valorCentavos = soma(lista.map((p) => p.valorCentavos));
    return {
      metodo: NOMES_METODO[m],
      valorCentavos,
      qtd: lista.length,
      pct: bruto > 0 ? Math.round((valorCentavos / bruto) * 1000) / 10 : 0,
    };
  });

  const semana = dias.map((inicio) => {
    const fim = inicio.getTime() + 86_400_000;
    return {
      rotulo: dataLabel(inicio),
      valorCentavos: soma(
        pagasDesdeOMesAnterior
          .filter((p) => noInstante(p) >= inicio.getTime() && noInstante(p) < fim)
          .map((p) => p.valorCentavos),
      ),
    };
  });

  return {
    brutoCentavos: bruto,
    taxasCentavos: soma(doMes.map((p) => p.taxaCentavos)),
    vendasQtd: new Set(doMes.map((p) => p.vendaId)).size,
    variacaoPct:
      brutoAnterior > 0 ? Math.round(((bruto - brutoAnterior) / brutoAnterior) * 1000) / 10 : null,
    aReceberCentavos: soma(pendentes.map((p) => p.valorCentavos)),
    mrrCentavos: soma(subs.map((s) => s.precoCentavos)),
    assinantes: subs.length,
    reembolsosQtd: reembolsosMes.length,
    reembolsosCentavos: soma(reembolsosMes.map((r) => r.valorCentavos)),
    semana,
    porMetodo,
    vendasRecentes: recentes.map((v) => ({ ...v, pagoCentavos: pagoPorVenda.get(v.id) ?? 0 })),
  };
}
