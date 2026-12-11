import qrcode from 'qrcode-generator';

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

/** Confere o CRC16 do copia e cola devolvido pelo provedor antes de exibi-lo ao cliente. */
export function validarPixEmv(emv: string): boolean {
  if (emv.length < 8 || emv.slice(-8, -4) !== '6304') return false;
  return crc16Ccitt(emv.slice(0, -4)) === emv.slice(-4).toUpperCase();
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
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR Code Pix" fill="#0B0F14">${rects.join('')}</svg>`;
}
