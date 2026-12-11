import { RequestError } from '../errors';
import type { Metodo } from '../types';
import {
  type ParcelaCalculada,
  calcularDescontoPix,
  calcularParcelas,
  formatBrlCentavos,
} from './money';

export interface PlanoCobranca {
  totalCentavos: number;
  descontoCentavos: number;
  metodoLabel: string;
  parcelas: ParcelaCalculada[];
}

/**
 * Define total, desconto e parcelas da compra.
 * Cartão: à vista, 2–12× sem juros ou 50% agora + 50% em 30 dias (pagamento parcial).
 * Pix: desconto configurável, à vista. Boleto: à vista em 3 dias.
 */
export function planejarCobranca(params: {
  metodo: Metodo;
  precoCentavos: number;
  opcaoParcelas: string;
  descontoPixPct: number;
}): PlanoCobranca {
  const { metodo, precoCentavos } = params;
  if (!Number.isInteger(precoCentavos) || precoCentavos <= 0) {
    throw new RequestError('Valor inválido para cobrança.');
  }
  if (metodo === 'pix') {
    const { totalCentavos, descontoCentavos } = calcularDescontoPix(
      precoCentavos,
      params.descontoPixPct,
    );
    return {
      totalCentavos,
      descontoCentavos,
      metodoLabel: 'Pix',
      parcelas: calcularParcelas(totalCentavos, 'avista', 1),
    };
  }
  if (metodo === 'boleto') {
    const [unica] = calcularParcelas(precoCentavos, 'avista', 1);
    return {
      totalCentavos: precoCentavos,
      descontoCentavos: 0,
      metodoLabel: 'Boleto',
      parcelas: unica ? [{ ...unica, diasVencimento: 3 }] : [],
    };
  }
  if (params.opcaoParcelas === 'metade') {
    return {
      totalCentavos: precoCentavos,
      descontoCentavos: 0,
      metodoLabel: 'Cartão · 50%+50%',
      parcelas: calcularParcelas(precoCentavos, 'metade', 2),
    };
  }
  const n = Number(params.opcaoParcelas);
  if (!Number.isInteger(n) || n < 1 || n > 12) {
    throw new RequestError(
      'Parcelamento inválido: escolha de 1× a 12× ou 50% agora + 50% depois.',
      'parcelas',
    );
  }
  return {
    totalCentavos: precoCentavos,
    descontoCentavos: 0,
    metodoLabel: n === 1 ? 'Cartão' : `Cartão · ${n}×`,
    parcelas: calcularParcelas(precoCentavos, n === 1 ? 'avista' : 'parcelado', n),
  };
}

export function descreverParcela(valorCentavos: number, numero: number, total: number): string {
  return total > 1
    ? `Parcela ${numero}/${total} · ${formatBrlCentavos(valorCentavos)}`
    : formatBrlCentavos(valorCentavos);
}
