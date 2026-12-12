# Decisões de Arquitetura — Pagro

## 1. Modelo unificado para Stripe e Mercado Pago
Em vez de separar tabelas por gateway, `vendas`, `faturas`, `parcelas`, `reembolsos`, `webhook_events` e `extratos` usam um único modelo com `provider` (`Stripe` | `Mercado Pago`) e `metodo` (`cartao` | `pix` | `boleto`). Isso permite conciliação, recibos e CSV sem duplicação de lógica.

## 2. Dinheiro estritamente em centavos inteiros
Todos os valores monetários no banco D1 e nas funções de `src/billing/money.ts` são inteiros em centavos (`valor_centavos`). No parcelamento (2–12×), o resto da divisão é ajustado deterministicamente na última parcela; no 50%+50%, a 2ª metade vira uma linha na tabela `parcelas` com vencimento +30 dias.

## 3. Sem guard, sem simulador
A versão 1.0.0 exigia `APP_ENV=test` e devolvia "aprovado" por um simulador. Na 1.1.0 isso foi removido: o provedor é escolhido pelas variáveis de ambiente (`src/config.ts`), falta de credencial vira `ConfigError` (HTTP 503 citando as variáveis) e falha do provedor vira `ProviderError` (HTTP 502). Chaves de teste (`sk_test_…`, `TEST-…`) usam exatamente o mesmo código das de produção; só o dublê dos testes troca a URL base (`STRIPE_API_BASE`, `MP_API_BASE`).

## 4. Pagamento só é "pago" com confirmação do provedor
Cartão usa o checkout hospedado da Stripe (ou a preferência do Checkout Pro com `CARD_PROVIDER=mercadopago`), então a Pagro nunca vê o PAN (fora do escopo PCI-DSS de cartão). Pix e boleto usam `POST /v1/payments` do Mercado Pago. A parcela só vira `paga` por webhook assinado ou por consulta ao provedor (`/checkout/retorno`, `/api/parcelas/:id/status`); o preço vem sempre do produto no banco, nunca do cliente.

## 4.1 Parcelamento e pagamento parcial como carnê
Parcelas 2–12× sem juros e 50% + 50% são parcelas da Pagro (`parcelas`), cada uma com cobrança real própria: a 1ª no checkout e as demais por `/checkout?parcela=<id>`. Isso evita depender de parcelamento do emissor (que muda taxa e prazo de repasse) e permite pagar o restante por outro método.

## 4.2 Reembolso
Distribuído pelas parcelas pagas, da mais recente para a mais antiga, usando `provider_payment_ref` de cada uma e chave de idempotência `pagro-<reembolso>-<parcela>`; se tudo que foi pago voltou, as parcelas pendentes são canceladas.

## 4.3 Recuperação de senha
SMTP via `cloudflare:sockets` (TLS implícito na 465, STARTTLS nas demais; texto puro só em loopback para testes). A configuração é exigida antes de qualquer outra coisa: sem SMTP a rota falha com 503; se o envio falha, o token gravado é apagado. O token nunca é devolvido ao navegador nem escrito em log.

## 5. Idempotência e verificação HMAC de webhooks
`/webhooks/stripe` valida `Stripe-Signature` (HMAC-SHA256 WebCrypto, janela de 5 min) e `/webhooks/mercadopago` valida `x-signature`. A chave única `webhook_events.idempotency_key` (registro inserido como falha, efeito aplicado, depois marcado 200) impede que reprocessamentos dupliquem vendas, faturas ou estornos.

## 6. Visual: campo ocre e fita serrilhada
CSS único em `public/css/pagro.css`, fontes locais (`Archivo` e `Spline Sans Mono`), zero CDN. Campo `#B7791F` (landing, barra lateral, cabeçalho e barra inferior no mobile); superfícies em fita de papel `#FBF3DF` com dentes de bobina no topo e na base (`--dente-*`, raio 0) e tinta `#241A08`. Estados de pagamento em trio semântico, sempre ícone + rótulo: pago `#14663D` (carimbo), pendente `#8A5A00` (carimbo vazado), falhou `#B3261E` (carimbo riscado). Texto secundário usa tinta pura sobre o ocre (4,7:1) e `#5C4A28` sobre o creme. Indicadores do painel formam uma só fita, não uma grade de cartões.

## 7. O que saiu junto com o simulador (e seus testes)
Removidos por existirem só para a demonstração: gerador local de Pix EMV e de boleto (módulo 10/11), validação de cartão/Luhn (o cartão agora é digitado no provedor), pró-rata do plano do próprio lojista, chaves de exemplo e rotação, conta demo pública, página `/estados`, alternância modo teste/produção, métricas e meta fixas do dashboard. Os testes desses trechos foram removidos junto com o código; o que continua existindo (HMAC, CRC16 do Pix, dinheiro, reembolso, PBKDF2, idempotência) ficou coberto e ganhou testes sobre as rotas reais.

## 8. Estratégia de testes
Dublês só em `test/`: servidores HTTP de Stripe e Mercado Pago (`test/support/fake-*.ts`), servidor SMTP, D1 sobre `node:sqlite` aplicando as migrações reais e `cloudflare:sockets` por alias no Vitest. No e2e, `playwright.config.ts` sobe os fakes e o `wrangler dev` com segredos descartáveis passados por `--var`. O código de `src/` não conhece nenhum dublê.

## 9. Banco
`wrangler.jsonc` sem `database_id`: cada instalação cria o seu (`wrangler d1 create pagro-db`) e cola o id. Migrações em `drizzle/` aplicadas por `wrangler d1 migrations apply`.

## Referência de código limpo (`medir_codigo.py`)

| Métrica | Meta | Medido na Pagro |
|---|---|---:|
| Arquivos de produção > 300 linhas | 0 | 0 |
| Arquivos de produção > 500 linhas | 0 | 0 |
| Escapes de tipo (`any`, `@ts-ignore`) | 0 | 0 |
| `console.log` em produção | 0 | 0 |
| `TODO` / `FIXME` em produção | 0 | 0 |
