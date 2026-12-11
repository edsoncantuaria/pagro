import { createHmac } from 'node:crypto';

export function assinarStripe(
  corpo: string,
  segredo: string,
  ts = Math.floor(Date.now() / 1000),
): string {
  const v1 = createHmac('sha256', segredo).update(`${ts}.${corpo}`).digest('hex');
  return `t=${ts},v1=${v1}`;
}

export function assinarMp(params: {
  dataId: string;
  requestId: string;
  segredo: string;
  ts?: string;
}): string {
  const ts = params.ts ?? String(Date.now());
  const manifesto = `id:${params.dataId.toLowerCase()};request-id:${params.requestId};ts:${ts};`;
  const v1 = createHmac('sha256', params.segredo).update(manifesto).digest('hex');
  return `ts=${ts},v1=${v1}`;
}
