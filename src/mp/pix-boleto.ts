import qrcode from 'qrcode-generator';

function tlv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function gerarPixEmv(params: {
  chave: string;
  nomeRecebedor: string;
  cidade: string;
  valorCentavos: number;
  txid: string;
}): string {
  const merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', params.chave.slice(0, 77));
  const valor = (params.valorCentavos / 100).toFixed(2);
  const nome = params.nomeRecebedor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .slice(0, 25);
  const cidade = params.cidade
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .slice(0, 15);
  const txidClean = params.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'FITA1042';
  const semCrc =
    tlv('00', '01') +
    tlv('26', merchantAccount) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', valor) +
    tlv('58', 'BR') +
    tlv('59', nome) +
    tlv('60', cidade) +
    tlv('62', tlv('05', txidClean)) +
    '6304';
  return `${semCrc}${crc16Ccitt(semCrc)}`;
}

export function gerarQrSvg(conteudo: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(conteudo);
  qr.make();
  const count = qr.getModuleCount();
  const cell = 6;
  const size = count * cell;
  const rects: string[] = [];
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (qr.isDark(r, c)) {
        rects.push(`<rect x="${c * cell}" y="${r * cell}" width="${cell}" height="${cell}"/>`);
      }
    }
  }
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR Code Pix em modo teste" fill="#0B0F14">${rects.join('')}</svg>`;
}

export function modulo10(bloco: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = bloco.length - 1; i >= 0; i -= 1) {
    let prod = Number(bloco[i]) * peso;
    if (prod > 9) prod = Math.floor(prod / 10) + (prod % 10);
    soma += prod;
    peso = peso === 2 ? 1 : 2;
  }
  const resto = soma % 10;
  return resto === 0 ? 0 : 10 - resto;
}

export function modulo11CodigoBarras(codigo43: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = codigo43.length - 1; i >= 0; i -= 1) {
    soma += Number(codigo43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  const dv = 11 - resto;
  if (dv === 0 || dv === 1 || dv === 10 || dv === 11) return 1;
  return dv;
}

export function somarDiasUteis(base: Date, diasUteis: number): Date {
  const d = new Date(base.getTime());
  let restantes = diasUteis;
  while (restantes > 0) {
    d.setDate(d.getDate() + 1);
    const diaSemana = d.getDay();
    if (diaSemana !== 0 && diaSemana !== 6) {
      restantes -= 1;
    }
  }
  return d;
}

export interface BoletoGerado {
  linhaDigitavel: string;
  codigoBarras: string;
  vencimentoBr: string;
  valorCentavos: number;
}

export function gerarBoleto(params: {
  valorCentavos: number;
  nossoNumero: string;
  baseData?: Date;
}): BoletoGerado {
  const base = params.baseData ?? new Date('2026-12-09T14:32:00-03:00');
  const venc = somarDiasUteis(base, 3);
  const dataBaseFebraban = new Date('2025-02-22T00:00:00Z');
  const diffDias = Math.max(
    1,
    Math.floor((venc.getTime() - dataBaseFebraban.getTime()) / 86_400_000),
  );
  const fator = String(1000 + (diffDias % 9000)).padStart(4, '0');
  const valorStr = String(params.valorCentavos).padStart(10, '0');
  const bancoMoeda = '2379';
  const livre = params.nossoNumero.replace(/\D/g, '').padStart(25, '0').slice(0, 25);

  const semDv = `${bancoMoeda}${fator}${valorStr}${livre}`;
  const dvGeral = modulo11CodigoBarras(semDv);
  const codigoBarras = `${bancoMoeda}${dvGeral}${fator}${valorStr}${livre}`;

  const c1Base = `${bancoMoeda}${livre.slice(0, 5)}`;
  const c1 = `${c1Base}${modulo10(c1Base)}`;
  const c2Base = livre.slice(5, 15);
  const c2 = `${c2Base}${modulo10(c2Base)}`;
  const c3Base = livre.slice(15, 25);
  const c3 = `${c3Base}${modulo10(c3Base)}`;

  const linhaDigitavel = `${c1.slice(0, 5)}.${c1.slice(5)} ${c2.slice(0, 5)}.${c2.slice(5)} ${c3.slice(0, 5)}.${c3.slice(5)} ${dvGeral} ${fator}${valorStr}`;
  const dd = String(venc.getDate()).padStart(2, '0');
  const mm = String(venc.getMonth() + 1).padStart(2, '0');
  const yyyy = venc.getFullYear();

  return {
    linhaDigitavel,
    codigoBarras,
    vencimentoBr: `${dd}/${mm}/${yyyy}`,
    valorCentavos: params.valorCentavos,
  };
}

export function validarLinhaDigitavel(linha: string): boolean {
  const digits = linha.replace(/\D/g, '');
  if (digits.length !== 47) return false;
  const c1Base = digits.slice(0, 9);
  const c1Dv = Number(digits[9]);
  const c2Base = digits.slice(10, 20);
  const c2Dv = Number(digits[20]);
  const c3Base = digits.slice(21, 31);
  const c3Dv = Number(digits[31]);
  const dvGeral = Number(digits[32]);
  const fatorValor = digits.slice(33, 47);

  if (modulo10(c1Base) !== c1Dv) return false;
  if (modulo10(c2Base) !== c2Dv) return false;
  if (modulo10(c3Base) !== c3Dv) return false;

  const livre = `${c1Base.slice(4, 9)}${c2Base}${c3Base}`;
  const semDv = `${c1Base.slice(0, 4)}${fatorValor}${livre}`;
  return modulo11CodigoBarras(semDv) === dvGeral;
}
