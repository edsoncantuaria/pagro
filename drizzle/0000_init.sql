CREATE TABLE IF NOT EXISTS lojistas (
  id TEXT PRIMARY KEY,
  nome_loja TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  plano_id TEXT NOT NULL DEFAULT 'pro',
  assinatura_status TEXT NOT NULL DEFAULT 'ativa',
  proxima_cobranca TEXT NOT NULL DEFAULT '01/jan/2027',
  cartao_resumo TEXT NOT NULL DEFAULT 'cartão •••• 4242',
  taxas_json TEXT NOT NULL,
  chaves_json TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessoes (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tokens_reset (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  usado_em TEXT,
  expira_em TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS produtos (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL,
  preco_centavos INTEGER NOT NULL,
  ciclo TEXT NOT NULL,
  assinantes_qtd INTEGER NOT NULL DEFAULT 0,
  destaque INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendas (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  produto_id TEXT NOT NULL,
  cliente_nome TEXT NOT NULL,
  item_nome TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  taxa_centavos INTEGER NOT NULL DEFAULT 0,
  metodo TEXT NOT NULL,
  metodo_label TEXT NOT NULL,
  status TEXT NOT NULL,
  parcelas INTEGER NOT NULL DEFAULT 1,
  provider TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  hora_label TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faturas (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  numero TEXT NOT NULL,
  venda_id TEXT NOT NULL,
  cliente_nome TEXT NOT NULL,
  item_nome TEXT NOT NULL,
  metodo_label TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  valor_reembolsado_centavos INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  vencimento TEXT NOT NULL,
  data_label TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parcelas (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  venda_id TEXT NOT NULL,
  fatura_id TEXT NOT NULL,
  numero INTEGER NOT NULL,
  total INTEGER NOT NULL,
  valor_centavos INTEGER NOT NULL,
  vencimento TEXT NOT NULL,
  status TEXT NOT NULL,
  pago_em TEXT
);

CREATE TABLE IF NOT EXISTS assinaturas (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  plano_id TEXT NOT NULL,
  cliente_ref TEXT NOT NULL,
  cliente_nome TEXT NOT NULL,
  desde_label TEXT NOT NULL,
  proximo_ciclo TEXT NOT NULL,
  preco_centavos INTEGER NOT NULL,
  status TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reembolsos (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  fatura_id TEXT NOT NULL,
  fatura_numero TEXT NOT NULL,
  cliente_nome TEXT NOT NULL,
  metodo_label TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  motivo TEXT NOT NULL,
  tipo TEXT NOT NULL,
  status TEXT NOT NULL,
  data_label TEXT NOT NULL,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  evento_externo_id TEXT NOT NULL,
  origem TEXT NOT NULL,
  tipo TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status_http INTEGER NOT NULL,
  tentativas INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT NOT NULL UNIQUE,
  hora_label TEXT NOT NULL,
  processado_em TEXT,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS extratos (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  fonte TEXT NOT NULL,
  metodo_kind TEXT NOT NULL,
  sistema_centavos INTEGER NOT NULL,
  extrato_centavos INTEGER NOT NULL,
  divergencia_centavos INTEGER NOT NULL,
  status TEXT NOT NULL,
  observacao TEXT NOT NULL,
  resolvido_motivo TEXT NOT NULL DEFAULT '',
  atualizado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS eventos (
  id TEXT PRIMARY KEY,
  lojista_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  acao TEXT NOT NULL,
  alvo TEXT NOT NULL,
  detalhes_json TEXT NOT NULL DEFAULT '{}',
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  chave TEXT PRIMARY KEY,
  contagem INTEGER NOT NULL DEFAULT 0,
  janela_expira_em INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vendas_lojista ON vendas(lojista_id, criado_em);
CREATE INDEX IF NOT EXISTS idx_faturas_lojista ON faturas(lojista_id, criado_em);
CREATE INDEX IF NOT EXISTS idx_assinaturas_lojista ON assinaturas(lojista_id);
CREATE INDEX IF NOT EXISTS idx_reembolsos_lojista ON reembolsos(lojista_id, criado_em);
CREATE INDEX IF NOT EXISTS idx_webhooks_lojista ON webhook_events(lojista_id, criado_em);
CREATE INDEX IF NOT EXISTS idx_extratos_lojista ON extratos(lojista_id);
