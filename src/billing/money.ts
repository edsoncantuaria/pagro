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

export function calcularProRataCentavos(
  planoAtualCentavos: number,
  novoPlanoCentavos: number,
  diasRestantes: number,
  diasNoCiclo = 31,
): number {
  if (novoPlanoCentavos <= planoAtualCentavos || diasRestantes <= 0 || diasNoCiclo <= 0) {
    return 0;
  }
  const diferenca = novoPlanoCentavos - planoAtualCentavos;
  // Arredondamento financeiro padrão (ex.: 15000 * 22 / 31 = 10645; para 21.8 dias = 10548)
  return Math.round((diferenca * diasRestantes) / diasNoCiclo);
}

export function validarLuhn(numero: string): boolean {
  const digits = numero.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let soma = 0;
  let dobrar = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (dobrar) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    soma += n;
    dobrar = !dobrar;
  }
  return soma % 10 === 0;
}

export function validarCartao(params: {
  numero: string;
  validade: string;
  cvc: string;
  nome: string;
  referencia?: Date;
}): string | null {
  const digits = params.numero.replace(/\D/g, '');
  if (digits.length !== 16) return 'Confira o número: são 16 dígitos.';
  if (!validarLuhn(digits)) return 'Número de cartão inválido (falha na verificação Luhn).';
  const val = params.validade.trim();
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(val)) return 'Informe a validade no formato MM/AA.';
  const [mmStr, yyStr] = val.split('/');
  const mm = Number(mmStr);
  const yy = Number(yyStr);
  const ref = params.referencia ?? new Date();
  const curYy = ref.getFullYear() % 100;
  const curMm = ref.getMonth() + 1;
  if (yy < curYy || (yy === curYy && mm < curMm)) return 'Este cartão já está vencido.';
  const cvcClean = params.cvc.replace(/\D/g, '');
  if (cvcClean.length < 3 || cvcClean.length > 4) return 'Informe os 3 ou 4 dígitos do CVC.';
  if (params.nome.trim().length < 3) return 'Informe o nome impresso no cartão.';
  return null;
}

export function somarDiasDataBr(base: Date, dias: number): string {
  const dt = new Date(base.getTime() + dias * 86_400_000);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
