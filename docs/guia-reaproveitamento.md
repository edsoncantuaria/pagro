# Guia de Reaproveitamento — Fita

A **Fita** foi desenhada para ser reutilizada como base de pagamentos em novos projetos (ex.: Quita, POS, Dia 20, Bancada).

## 1. Presets de configuração por loja

Edite os dois arquivos em `config/`:

- `config/planos.json`: defina os planos do lojista (`planosLojista`) e os produtos iniciais (`produtosDemo`) em centavos inteiros.
- `config/taxas.json`: ajuste `cartaoPct`, `cartaoFixaCentavos`, `pixPct`, `boletoPct` e `descontoPixPct`.

## 2. Banco D1 e migrações

1. Atualize `database_name` e `database_id` em `wrangler.jsonc`.
2. Rode a migração inicial:

```bash
npm run db:migrate:local
```

3. Adapte `scripts/seed-data.json` para os dados fictícios da nova loja e rode `npm run seed`.

## 3. Credenciais de teste (nunca no git)

Copie `.env.example` para `.dev.vars` (já no `.gitignore`) e informe chaves de teste reais apenas quando quiser testar contra a API sandbox da Stripe ou do Mercado Pago:

```env
APP_ENV=test
STRIPE_MODE=test
MP_MODE=test
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
MP_ACCESS_TOKEN=TEST-...
MP_WEBHOOK_SECRET=...
```

Sem chaves reais de teste, a Fita opera automaticamente no `SimuladorProvider` determinístico, claramente rotulado como `MODO TESTE / SIMULAÇÃO`.
