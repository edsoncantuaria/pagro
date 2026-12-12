import { type MercadoPagoConfig, mercadoPagoConfig } from '../../config';
import { ProviderError } from '../../errors';
import type { Env } from '../../types';

export interface PagadorMp {
  email: string;
  nome: string;
  cpf?: string;
  endereco?: {
    cep: string;
    rua: string;
    numero: string;
    bairro: string;
    cidade: string;
    uf: string;
  };
}

export interface PagamentoMpInput {
  metodo: 'pix' | 'boleto';
  valorCentavos: number;
  descricao: string;
  referencia: string;
  notificationUrl: string;
  expiraEm: Date;
  pagador: PagadorMp;
}

export interface PagamentoMp {
  id: string;
  status: string;
  referencia: string;
  valorCentavos: number;
  pixCopiaECola?: string;
  boletoCodigo?: string;
  boletoUrl?: string;
  vencimentoIso?: string;
}

export interface PreferenciaCartaoInput {
  valorCentavos: number;
  descricao: string;
  email?: string;
  referencia: string;
  notificationUrl: string;
  retornoUrl: string;
}

export interface RecebimentosMp {
  pixCentavos: number;
  boletoCentavos: number;
  cartaoCentavos: number;
}

const LIMITE_LISTAGEM = 5000;
const POR_PAGINA = 100;

interface MpPagamentoBruto {
  id?: number | string;
  status?: string;
  external_reference?: string | null;
  transaction_amount?: number;
  payment_type_id?: string;
  date_of_expiration?: string | null;
  point_of_interaction?: { transaction_data?: { qr_code?: string } };
  transaction_details?: { external_resource_url?: string | null };
  barcode?: { content?: string };
}

const emCentavos = (reais: number | undefined): number => Math.round((reais ?? 0) * 100);
const emReais = (centavos: number): number => Number((centavos / 100).toFixed(2));

function separarNome(nome: string): { first_name: string; last_name: string } {
  const partes = nome.trim().split(/\s+/);
  return {
    first_name: partes[0] ?? nome,
    last_name: partes.slice(1).join(' ') || partes[0] || nome,
  };
}

function mapear(bruto: MpPagamentoBruto): PagamentoMp {
  return {
    id: String(bruto.id ?? ''),
    status: bruto.status ?? 'unknown',
    referencia: bruto.external_reference ?? '',
    valorCentavos: emCentavos(bruto.transaction_amount),
    pixCopiaECola: bruto.point_of_interaction?.transaction_data?.qr_code,
    boletoCodigo: bruto.barcode?.content,
    boletoUrl: bruto.transaction_details?.external_resource_url ?? undefined,
    vencimentoIso: bruto.date_of_expiration ?? undefined,
  };
}

export class MercadoPagoGateway {
  constructor(private readonly config: MercadoPagoConfig) {}

  private async chamar<T>(
    metodo: 'GET' | 'POST',
    caminho: string,
    corpo?: unknown,
    idempotencia?: string,
  ): Promise<T> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.config.accessToken}`,
      'content-type': 'application/json',
    };
    if (idempotencia) headers['x-idempotency-key'] = idempotencia;
    let resposta: Response;
    try {
      resposta = await fetch(`${this.config.apiBase}${caminho}`, {
        method: metodo,
        headers,
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'sem resposta';
      throw new ProviderError(`Mercado Pago: ${msg}`, 'Mercado Pago');
    }
    const texto = await resposta.text();
    if (!resposta.ok) {
      throw new ProviderError(
        `Mercado Pago respondeu ${resposta.status}: ${texto.slice(0, 300)}`,
        'Mercado Pago',
      );
    }
    return (texto ? JSON.parse(texto) : {}) as T;
  }

  async criarPagamento(input: PagamentoMpInput): Promise<PagamentoMp> {
    const { pagador } = input;
    const corpoPagador: Record<string, unknown> = {
      email: pagador.email,
      ...separarNome(pagador.nome),
    };
    if (input.metodo === 'boleto' && pagador.cpf && pagador.endereco) {
      corpoPagador.identification = { type: 'CPF', number: pagador.cpf };
      corpoPagador.address = {
        zip_code: pagador.endereco.cep,
        street_name: pagador.endereco.rua,
        street_number: pagador.endereco.numero,
        neighborhood: pagador.endereco.bairro,
        city: pagador.endereco.cidade,
        federal_unit: pagador.endereco.uf,
      };
    }
    const bruto = await this.chamar<MpPagamentoBruto>(
      'POST',
      '/v1/payments',
      {
        transaction_amount: emReais(input.valorCentavos),
        description: input.descricao,
        payment_method_id: input.metodo === 'pix' ? 'pix' : 'bolbradesco',
        external_reference: input.referencia,
        notification_url: input.notificationUrl,
        date_of_expiration: input.expiraEm.toISOString().replace('Z', '+00:00'),
        payer: corpoPagador,
      },
      `pagro-${input.referencia}-${input.metodo}`,
    );
    return mapear(bruto);
  }

  async criarPreferenciaCartao(
    input: PreferenciaCartaoInput,
  ): Promise<{ id: string; url: string }> {
    const bruto = await this.chamar<{
      id?: string;
      init_point?: string;
      sandbox_init_point?: string;
    }>('POST', '/checkout/preferences', {
      items: [
        {
          title: input.descricao,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: emReais(input.valorCentavos),
        },
      ],
      payer: input.email ? { email: input.email } : undefined,
      external_reference: input.referencia,
      notification_url: input.notificationUrl,
      back_urls: {
        success: input.retornoUrl,
        pending: input.retornoUrl,
        failure: input.retornoUrl,
      },
      auto_return: 'approved',
      payment_methods: {
        excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }, { id: 'atm' }],
        installments: 1,
      },
    });
    const teste = this.config.accessToken.startsWith('TEST-');
    const url = teste ? (bruto.sandbox_init_point ?? bruto.init_point) : bruto.init_point;
    if (!bruto.id || !url) {
      throw new ProviderError(
        'Mercado Pago: preferência criada sem link de pagamento.',
        'Mercado Pago',
      );
    }
    return { id: bruto.id, url };
  }

  async buscarPagamento(id: string): Promise<PagamentoMp> {
    return mapear(
      await this.chamar<MpPagamentoBruto>('GET', `/v1/payments/${encodeURIComponent(id)}`),
    );
  }

  async reembolsar(params: {
    paymentId: string;
    valorCentavos: number;
    idempotencyKey: string;
  }): Promise<{ refundId: string }> {
    const bruto = await this.chamar<{ id?: number | string }>(
      'POST',
      `/v1/payments/${encodeURIComponent(params.paymentId)}/refunds`,
      { amount: emReais(params.valorCentavos) },
      params.idempotencyKey,
    );
    return { refundId: String(bruto.id ?? '') };
  }

  /** Soma bruta (centavos) de Pix e boleto aprovados entre as datas ISO informadas. */
  async somarRecebimentos(inicioIso: string, fimIso: string): Promise<RecebimentosMp> {
    const total: RecebimentosMp = { pixCentavos: 0, boletoCentavos: 0, cartaoCentavos: 0 };
    for (let offset = 0; offset < LIMITE_LISTAGEM; offset += POR_PAGINA) {
      const consulta = new URLSearchParams({
        range: 'date_created',
        begin_date: inicioIso,
        end_date: fimIso,
        status: 'approved',
        limit: String(POR_PAGINA),
        offset: String(offset),
      });
      const pagina = await this.chamar<{ results?: MpPagamentoBruto[] }>(
        'GET',
        `/v1/payments/search?${consulta.toString()}`,
      );
      const resultados = pagina.results ?? [];
      for (const p of resultados) {
        if (p.payment_type_id === 'bank_transfer')
          total.pixCentavos += emCentavos(p.transaction_amount);
        if (p.payment_type_id === 'ticket')
          total.boletoCentavos += emCentavos(p.transaction_amount);
        if (p.payment_type_id === 'credit_card' || p.payment_type_id === 'debit_card') {
          total.cartaoCentavos += emCentavos(p.transaction_amount);
        }
      }
      if (resultados.length < POR_PAGINA) break;
    }
    return total;
  }
}

export function mercadoPagoGateway(env: Env): MercadoPagoGateway {
  return new MercadoPagoGateway(mercadoPagoConfig(env));
}
