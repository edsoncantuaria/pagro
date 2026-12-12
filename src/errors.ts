/** Variáveis de ambiente ausentes ou inválidas: o operador precisa agir. */
export class ConfigError extends Error {
  readonly code = 'PAGRO-CONFIG';
  constructor(
    message: string,
    readonly faltando: string[],
  ) {
    super(message);
    this.name = 'ConfigError';
  }
}

/** Falha ao falar com Stripe, Mercado Pago ou SMTP. */
export class ProviderError extends Error {
  readonly code = 'PAGRO-PROVIDER';
  constructor(
    message: string,
    readonly provedor: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

/** Entrada inválida do cliente com mensagem pronta para a tela. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly campo?: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}
