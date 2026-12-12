# Guia de Reaproveitamento — Pagro

A **Pagro** foi desenhada para ser reutilizada como base de pagamentos em novos projetos.

## 0. Rota do pagamento

`POST /api/checkout` → adaptador do provedor (`src/billing/gateways/`) → webhook assinado (`src/routes/webhook-routes.ts`) → livro de parcelas (`src/billing/ledger.ts`) → conciliação (`src/conciliacao/`). Ao reaproveitar, mantenha essa rota e troque produtos, taxas e telas.

## 1. Configuração por loja

- Taxas e desconto Pix: padrões em `config/taxas.json` (`cartaoPct`, `cartaoFixaCentavos`, `pixPct`, `boletoPct`, `descontoPixPct`); cada lojista ajusta em `/configuracoes`.
- Produtos e planos: cadastrados em `/planos` (preço em centavos inteiros; `ciclo` `mês` para recorrente).

## 2. Banco D1 e migrações

1. Crie o banco e cole o id em `wrangler.jsonc`:

```bash
npx wrangler d1 create pagro-db
```

2. Aplique as migrações (local e remoto):

```bash
npm run db:migrate:local
npx wrangler d1 migrations apply pagro-db --remote
```

3. Opcional, só local: `SEED_EMAIL=… SEED_PASSWORD=… npm run seed` cria uma conta e produtos de exemplo (`scripts/seed-data.json`).

## 3. Credenciais (nunca no git)

Copie `.dev.vars.example` para `.dev.vars` (já no `.gitignore`) e preencha só os nomes que for usar; em produção use `wrangler secret put`. A lista completa e a origem de cada credencial estão no README.
