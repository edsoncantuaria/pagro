import { crc16Ccitt } from '../../src/mp/pix-boleto';
import { subirServidor, type ServidorFake } from './http';

interface PagamentoFake {
  id: number;
  status: string;
  external_reference: string;
  transaction_amount: number;
  payment_type_id: string;
  date_of_expiration: string;
  point_of_interaction?: { transaction_data: { qr_code: string } };
  barcode?: { content: string };
  transaction_details?: { external_resource_url: string };
}

export interface MpFake extends ServidorFake {
  pagamentos: Map<string, PagamentoFake>;
  reembolsos: Array<{ pagamento: string; valor: number }>;
  aprovar(id: string): void;
}

export function pixValido(seed: string): string {
  const base = `00020126330014br.gov.bcb.pix0111${seed.padEnd(11, '0').slice(0, 11)}5204000053039865802BR5909Fita Test6009SAO PAULO6304`;
  return `${base}${crc16Ccitt(base)}`;
}

export async function subirMpFake(porta = 0): Promise<MpFake> {
  const pagamentos = new Map<string, PagamentoFake>();
  const reembolsos: MpFake['reembolsos'] = [];
  let seq = 1000;

  const servidor = await subirServidor((req) => {
    if (req.metodo === 'POST' && req.caminho === '/v1/payments') {
      const b = JSON.parse(req.corpo) as Record<string, unknown>;
      seq += 1;
      const pix = b.payment_method_id === 'pix';
      const p: PagamentoFake = {
        id: seq,
        status: 'pending',
        external_reference: String(b.external_reference ?? ''),
        transaction_amount: Number(b.transaction_amount),
        payment_type_id: pix ? 'bank_transfer' : 'ticket',
        date_of_expiration: String(b.date_of_expiration ?? ''),
      };
      if (pix) p.point_of_interaction = { transaction_data: { qr_code: pixValido(String(seq)) } };
      else {
        p.barcode = { content: '23793381286000000000300000000000000000000000' };
        p.transaction_details = { external_resource_url: `https://mp.test/boleto/${seq}` };
      }
      pagamentos.set(String(seq), p);
      return { status: 201, json: p };
    }
    if (req.metodo === 'POST' && req.caminho === '/checkout/preferences') {
      const b = JSON.parse(req.corpo) as Record<string, unknown>;
      seq += 1;
      return {
        status: 201,
        json: {
          id: `pref-${seq}`,
          external_reference: b.external_reference,
          init_point: `https://mp.test/checkout/pref-${seq}`,
        },
      };
    }
    if (req.metodo === 'GET' && req.caminho === '/v1/payments/search') {
      return {
        json: {
          results: [...pagamentos.values()].filter((p) => p.status === 'approved'),
        },
      };
    }
    const pag = /^\/v1\/payments\/([^/]+)$/.exec(req.caminho);
    if (req.metodo === 'GET' && pag?.[1]) {
      const p = pagamentos.get(pag[1]);
      return p ? { json: p } : { status: 404, json: { message: 'not found' } };
    }
    const ref = /^\/v1\/payments\/([^/]+)\/refunds$/.exec(req.caminho);
    if (req.metodo === 'POST' && ref?.[1]) {
      const b = JSON.parse(req.corpo) as { amount: number };
      reembolsos.push({ pagamento: ref[1], valor: Math.round(b.amount * 100) });
      seq += 1;
      return { status: 201, json: { id: seq } };
    }
    return { status: 404, json: { message: `rota não prevista: ${req.caminho}` } };
  }, porta);

  return {
    ...servidor,
    pagamentos,
    reembolsos,
    aprovar(id) {
      const p = pagamentos.get(id);
      if (!p) throw new Error(`pagamento ${id} inexistente`);
      p.status = 'approved';
    },
  };
}
