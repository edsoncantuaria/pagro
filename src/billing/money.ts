import type { TaxasConfig } from '../types';

export function formatBrlCentavos(centavos: number): string {
  const negativo = centavos < 0;
  const valor = Math.abs(centavos) / 100;
  const formatado = valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  return negativo ? `− ${formatado}` : formatado;
}

export function formatPct(valor: number, casas = 1): string {
  return `${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })}%`;
}

export interface ParcelaCalculada {
  numero: number;
  total: number;
  valorCentavos: number;
  pagaAgora: boolean;
  diasVencimento: number;
}

export function calcularParcelas(
  totalCentavos: number,
  modo: 'avista' | 'parcelado' | 'metade',
  quantidade: number,
): ParcelaCalculada[] {
  if (totalCentavos <= 0 || !Number.isInteger(totalCentavos)) {
    throw new Error('Valor em centavos deve ser inteiro positivo.');
  }
  if (modo === 'metade') {
    const primeira = Math.floor(totalCentavos / 2);
    const segunda = totalCentavos - primeira;
    return [
      { numero: 1, total: 2, valorCentavos: primeira, pagaAgora: true, diasVencimento: 0 },
      { numero: 2, total: 2, valorCentavos: segunda, pagaAgora: false, diasVencimento: 30 },
    ];
  }
  const n = modo === 'avista' ? 1 : Math.min(12, Math.max(2, Math.trunc(quantidade)));
  const base = Math.floor(totalCentavos / n);
  const resto = totalCentavos - base * n;
  const lista: ParcelaCalculada[] = [];
  for (let i = 1; i <= n; i += 1) {
    const valorCentavos = i === n ? base + resto : base;
    lista.push({
      numero: i,
      total: n,
      valorCentavos,
      pagaAgora: i === 1,
      diasVencimento: (i - 1) * 30,
    });
  }
  return lista;
}

export function calcularDescontoPix(
  valorCentavos: number,
  descontoPct = 5,
): { descontoCentavos: number; totalCentavos: number } {
  const totalCentavos = Math.round((valorCentavos * (100 - descontoPct)) / 100);
  const descontoCentavos = valorCentavos - totalCentavos;
  return { descontoCentavos, totalCentavos };
}

export function calcularTaxaCentavos(
  metodo: 'cartao' | 'pix' | 'boleto',
  valorCentavos: number,
  taxas: TaxasConfig,
): number {
  if (metodo === 'pix') {
    return Math.floor((valorCentavos * taxas.pixPct) / 100 + 1e-9);
  }
  if (metodo === 'boleto') {
    return Math.floor((valorCentavos * taxas.boletoPct) / 100 + 1e-9);
  }
  return Math.floor((valorCentavos * taxas.cartaoPct) / 100 + taxas.cartaoFixaCentavos + 1e-9);
}
