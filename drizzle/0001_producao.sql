-- Produção: referências reais dos provedores, valor pago por fatura e remoção das colunas de demonstração.
ALTER TABLE parcelas ADD COLUMN metodo TEXT NOT NULL DEFAULT 'cartao';
ALTER TABLE parcelas ADD COLUMN provider TEXT NOT NULL DEFAULT 'Stripe';
ALTER TABLE parcelas ADD COLUMN provider_ref TEXT;
ALTER TABLE parcelas ADD COLUMN provider_payment_ref TEXT;
ALTER TABLE parcelas ADD COLUMN valor_reembolsado_centavos INTEGER NOT NULL DEFAULT 0;
ALTER TABLE parcelas ADD COLUMN taxa_centavos INTEGER NOT NULL DEFAULT 0;
ALTER TABLE assinaturas ADD COLUMN provider_ref TEXT;
ALTER TABLE faturas ADD COLUMN valor_pago_centavos INTEGER NOT NULL DEFAULT 0;
UPDATE faturas SET valor_pago_centavos = valor_centavos WHERE status IN ('paga', 'reembolsada');

ALTER TABLE lojistas DROP COLUMN plano_id;
ALTER TABLE lojistas DROP COLUMN assinatura_status;
ALTER TABLE lojistas DROP COLUMN proxima_cobranca;
ALTER TABLE lojistas DROP COLUMN cartao_resumo;
ALTER TABLE lojistas DROP COLUMN chaves_json;
ALTER TABLE lojistas DROP COLUMN is_demo;

CREATE INDEX IF NOT EXISTS idx_parcelas_provider_ref ON parcelas(provider_ref);
CREATE INDEX IF NOT EXISTS idx_parcelas_payment_ref ON parcelas(provider_payment_ref);
CREATE INDEX IF NOT EXISTS idx_parcelas_fatura ON parcelas(fatura_id, numero);
CREATE INDEX IF NOT EXISTS idx_assinaturas_provider_ref ON assinaturas(provider_ref);
CREATE UNIQUE INDEX IF NOT EXISTS idx_faturas_numero ON faturas(lojista_id, numero);
CREATE UNIQUE INDEX IF NOT EXISTS idx_produtos_slug ON produtos(lojista_id, slug);
CREATE INDEX IF NOT EXISTS idx_parcelas_pago ON parcelas(lojista_id, status, pago_em);
