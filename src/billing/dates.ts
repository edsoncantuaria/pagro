const FUSO = 'America/Sao_Paulo';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const formatador = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface Partes {
  dia: string;
  mes: string;
  ano: string;
  hora: string;
  minuto: string;
}

function partes(data: Date): Partes {
  const mapa: Record<string, string> = {};
  for (const p of formatador.formatToParts(data)) mapa[p.type] = p.value;
  return {
    dia: mapa.day ?? '01',
    mes: mapa.month ?? '01',
    ano: mapa.year ?? '1970',
    hora: mapa.hour ?? '00',
    minuto: mapa.minute ?? '00',
  };
}

/** `09/dez` */
export function dataLabel(data: Date): string {
  const p = partes(data);
  return `${p.dia}/${MESES[Number(p.mes) - 1] ?? p.mes}`;
}

/** `09/dez · 14:32` */
export function horaLabel(data: Date): string {
  const p = partes(data);
  return `${dataLabel(data)} · ${p.hora}:${p.minuto}`;
}

/** `dez/2026` */
export function mesAnoLabel(data: Date): string {
  const p = partes(data);
  return `${MESES[Number(p.mes) - 1] ?? p.mes}/${p.ano}`;
}

/** `09/12/2026` */
export function dataBr(data: Date): string {
  const p = partes(data);
  return `${p.dia}/${p.mes}/${p.ano}`;
}

export function somarDiasDataBr(base: Date, dias: number): string {
  return dataBr(new Date(base.getTime() + dias * 86_400_000));
}

export function anoCivil(data: Date): number {
  return Number(partes(data).ano);
}

/** Primeiro instante do mês civil (fuso de São Paulo, UTC-3 fixo desde 2019) da data informada. */
export function inicioDoMes(data: Date): Date {
  const p = partes(data);
  return new Date(`${p.ano}-${p.mes}-01T00:00:00-03:00`);
}

export function inicioDoMesAnterior(data: Date): Date {
  const atual = inicioDoMes(data);
  return inicioDoMes(new Date(atual.getTime() - 86_400_000));
}

/** Início do dia civil (fuso de São Paulo). */
export function inicioDoDia(data: Date): Date {
  const p = partes(data);
  return new Date(`${p.ano}-${p.mes}-${p.dia}T00:00:00-03:00`);
}
