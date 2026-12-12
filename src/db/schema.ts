import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const lojistas = sqliteTable('lojistas', {
  id: text('id').primaryKey(),
  nomeLoja: text('nome_loja').notNull(),
  email: text('email').notNull().unique(),
  senhaHash: text('senha_hash').notNull(),
  taxasJson: text('taxas_json').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const sessoes = sqliteTable('sessoes', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiraEm: text('expira_em').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const tokensReset = sqliteTable('tokens_reset', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  usadoEm: text('usado_em'),
  expiraEm: text('expira_em').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const produtos = sqliteTable('produtos', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  slug: text('slug').notNull(),
  nome: text('nome').notNull(),
  descricao: text('descricao').notNull(),
  precoCentavos: integer('preco_centavos').notNull(),
  ciclo: text('ciclo').notNull(),
  assinantesQtd: integer('assinantes_qtd').notNull().default(0),
  destaque: integer('destaque').notNull().default(0),
  imagem: text('imagem'),
  criadoEm: text('criado_em').notNull(),
});

export const vendas = sqliteTable('vendas', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  produtoId: text('produto_id').notNull(),
  clienteNome: text('cliente_nome').notNull(),
  itemNome: text('item_nome').notNull(),
  valorCentavos: integer('valor_centavos').notNull(),
  taxaCentavos: integer('taxa_centavos').notNull().default(0),
  metodo: text('metodo').notNull(),
  metodoLabel: text('metodo_label').notNull(),
  status: text('status').notNull(),
  parcelas: integer('parcelas').notNull().default(1),
  provider: text('provider').notNull(),
  providerRef: text('provider_ref').notNull(),
  horaLabel: text('hora_label').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const faturas = sqliteTable('faturas', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  numero: text('numero').notNull(),
  vendaId: text('venda_id').notNull(),
  clienteNome: text('cliente_nome').notNull(),
  itemNome: text('item_nome').notNull(),
  metodoLabel: text('metodo_label').notNull(),
  valorCentavos: integer('valor_centavos').notNull(),
  valorPagoCentavos: integer('valor_pago_centavos').notNull().default(0),
  valorReembolsadoCentavos: integer('valor_reembolsado_centavos').notNull().default(0),
  status: text('status').notNull(),
  vencimento: text('vencimento').notNull(),
  dataLabel: text('data_label').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const parcelas = sqliteTable('parcelas', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  vendaId: text('venda_id').notNull(),
  faturaId: text('fatura_id').notNull(),
  numero: integer('numero').notNull(),
  total: integer('total').notNull(),
  valorCentavos: integer('valor_centavos').notNull(),
  vencimento: text('vencimento').notNull(),
  status: text('status').notNull(),
  pagoEm: text('pago_em'),
  metodo: text('metodo').notNull().default('cartao'),
  provider: text('provider').notNull().default('Stripe'),
  providerRef: text('provider_ref'),
  providerPaymentRef: text('provider_payment_ref'),
  valorReembolsadoCentavos: integer('valor_reembolsado_centavos').notNull().default(0),
  taxaCentavos: integer('taxa_centavos').notNull().default(0),
});

export const assinaturas = sqliteTable('assinaturas', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  planoId: text('plano_id').notNull(),
  clienteRef: text('cliente_ref').notNull(),
  clienteNome: text('cliente_nome').notNull(),
  desdeLabel: text('desde_label').notNull(),
  proximoCiclo: text('proximo_ciclo').notNull(),
  precoCentavos: integer('preco_centavos').notNull(),
  status: text('status').notNull(),
  providerRef: text('provider_ref'),
  criadoEm: text('criado_em').notNull(),
});

export const reembolsos = sqliteTable('reembolsos', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  faturaId: text('fatura_id').notNull(),
  faturaNumero: text('fatura_numero').notNull(),
  clienteNome: text('cliente_nome').notNull(),
  metodoLabel: text('metodo_label').notNull(),
  valorCentavos: integer('valor_centavos').notNull(),
  motivo: text('motivo').notNull(),
  tipo: text('tipo').notNull(),
  status: text('status').notNull(),
  dataLabel: text('data_label').notNull(),
  criadoEm: text('criado_em').notNull(),
});

export const webhookEvents = sqliteTable('webhook_events', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  eventoExternoId: text('evento_externo_id').notNull(),
  origem: text('origem').notNull(),
  tipo: text('tipo').notNull(),
  payloadJson: text('payload_json').notNull(),
  statusHttp: integer('status_http').notNull(),
  tentativas: integer('tentativas').notNull().default(1),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  horaLabel: text('hora_label').notNull(),
  processadoEm: text('processado_em'),
  criadoEm: text('criado_em').notNull(),
});

export const extratos = sqliteTable('extratos', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  fonte: text('fonte').notNull(),
  metodoKind: text('metodo_kind').notNull(),
  sistemaCentavos: integer('sistema_centavos').notNull(),
  extratoCentavos: integer('extrato_centavos').notNull(),
  divergenciaCentavos: integer('divergencia_centavos').notNull(),
  status: text('status').notNull(),
  observacao: text('observacao').notNull(),
  resolvidoMotivo: text('resolvido_motivo').notNull().default(''),
  atualizadoEm: text('atualizado_em').notNull(),
});

export const eventos = sqliteTable('eventos', {
  id: text('id').primaryKey(),
  lojistaId: text('lojista_id').notNull(),
  tipo: text('tipo').notNull(),
  acao: text('acao').notNull(),
  alvo: text('alvo').notNull(),
  detalhesJson: text('detalhes_json').notNull().default('{}'),
  criadoEm: text('criado_em').notNull(),
});

export const rateLimits = sqliteTable('rate_limits', {
  chave: text('chave').primaryKey(),
  contagem: integer('contagem').notNull().default(0),
  janelaExpiraEm: integer('janela_expira_em').notNull(),
});
