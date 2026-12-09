# Decisões de Arquitetura — Fita

## 1. Modelo unificado para Stripe e Mercado Pago
Em vez de separar tabelas por gateway, `vendas`, `faturas`, `parcelas`, `reembolsos`, `webhook_events` e `extratos` usam um único modelo com `provider` (`Stripe` | `Mercado Pago`) e `metodo` (`cartao` | `pix` | `boleto`). Isso permite conciliação, recibos e CSV sem duplicação de lógica.

## 2. Dinheiro estritamente em centavos inteiros
Todos os valores monetários no banco D1 e nas funções de `src/billing/money.ts` são inteiros em centavos (`valor_centavos`). No parcelamento (2–12×), o resto da divisão é ajustado deterministicamente na última parcela; no 50%+50%, a 2ª metade vira uma linha na tabela `parcelas` com vencimento +30 dias.

## 3. Guard de produção por ambiente e chave
`src/billing/guard.ts` exige `APP_ENV=test` explícito e modo `teste` para qualquer cobrança ou reembolso. Chaves `sk_live_`, `rk_live_` ou `APP_USR-` disparam `ProductionGuardError` (HTTP 403) e registram evento na tabela `eventos`.

## 4. Provedor plugável (`StripeProvider` vs. `SimuladorProvider`)
`src/billing/provider.ts` define `PaymentProvider`. Quando há uma chave `sk_test_` real (sem `exemplo`), usa o SDK `stripe` v18 com `createFetchHttpClient()`; caso contrário, opera no `SimuladorProvider` determinístico, sempre rotulado como `MODO TESTE / SIMULAÇÃO`.

## 5. Idempotência e verificação HMAC de webhooks
`/webhooks/stripe` valida `Stripe-Signature` (HMAC-SHA256 WebCrypto, janela de 5 min) e `/webhooks/mercadopago` valida `x-signature`. A chave única `webhook_events.idempotency_key` impede que reprocessamentos dupliquem vendas, faturas ou estornos.

## 6. Visual "papel em primeiro lugar"
CSS único em `public/css/fita.css`, fontes locais (`Archivo` e `Spline Sans Mono`), zero CDN, zero verde neon (`#2BE080` proibido). Aplicados os 7 ajustes finais (base fechada nos cards, container do checkout unificado, cabeçalho Mensalidade alinhado à direita, textos terciários mais escuros, respiro nos 9 itens + sombra seca no recibo, ocre unificado entre TESTE e MODO TESTE + respiro na sidebar, títulos peso 800 com tracking mais aberto).

## Referência de código limpo (`medir_codigo.py`)

| Métrica | Meta | Medido na Fita |
|---|---|---:|
| Arquivos de produção > 300 linhas | 0 | 0 |
| Arquivos de produção > 500 linhas | 0 | 0 |
| Escapes de tipo (`any`, `@ts-ignore`) | 0 | 0 |
| `console.log` em produção | 0 | 0 |
| `TODO` / `FIXME` em produção | 0 | 0 |
