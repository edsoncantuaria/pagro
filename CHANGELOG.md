# Changelog

Todas as mudanças relevantes do projeto são documentadas aqui. Até a 1.1.0 o projeto se chamava **Fita**; a partir da 1.2.0 é **Pagro**.

## [1.2.0] — 2026-12-12

Rebrand de Fita para Pagro e nova identidade visual. Sem mudança de lógica de negócio, API ou provedores.

### Alterado
- **Nome**: Fita → Pagro em título, logo, landing, app, e-mails, metadados, READMEs, docs, `package.json` e testes. Worker `pagro` e D1 `pagro-db` em `wrangler.jsonc` (um D1 remoto antigo precisa de ajuste antes do deploy; ver README), cookie `pagro_session`, códigos de erro `PAGRO-CONFIG`/`PAGRO-PROVIDER`, prefixo de logs `[pagro]`, chaves de idempotência `pagro-*`, CSVs `pagro-*.csv`, `public/css/pagro.css`, `public/js/pagro.js`, `test/e2e/pagro.spec.ts`. Não existiam variáveis `FITA_*`; as variáveis de ambiente não mudam.
- **Identidade**: campo ocre `#B7791F` na landing e nas superfícies principais do app (barra lateral, cabeçalho, barra inferior no mobile); fita de papel creme serrilhada; trio pago/pendente/falhou com ícone e rótulo; landing própria em uma coluna com a rota do pagamento, módulos, estados e variáveis; indicadores do painel em uma só fita.
- Logo e favicon novos (`public/assets/logo.svg`); capturas e `og.png` regeneradas.
- Instalação existente: o D1 remoto antigo (`fita-db`) exige ajustar `database_name` ou migrar para `pagro-db` antes do deploy.

### Corrigido
- Telas vazias não afirmam mais um estado que não existe: sem carimbo "Conferido" em faturas, sem "Paga" no reembolso sem fatura, sem "100% conciliado" sem extrato; faturas, webhooks e reembolsos ganharam estado vazio.
- "Mais vendido" (sem venda que o sustentasse) virou "Destaque"; a data da linha de reembolso recém-emitido era fixa e agora é a do dia.
- O risco de "falhou" ficou só em pagamento ou entrega com falha; reembolso tem selo próprio.
- Mobile: conteúdo deixava de vazar sob a barra inferior, item atual visível nela, cabeçalho da landing em uma linha e linhas de integrações sem sobreposição.

## [1.1.0] — 2026-12-11

Rodada de produção: a Fita deixa de ser vitrine e passa a cobrar de verdade, sem mudar o visual.

### Adicionado
- **Stripe real**: checkout hospedado (`mode=payment` e `mode=subscription`), consulta de sessão, reembolso com chave de idempotência, pausa/retentativa/cancelamento de assinatura e soma de recebimentos para conciliação (`src/billing/gateways/stripe.ts`).
- **Mercado Pago real**: Pix e boleto por `POST /v1/payments`, preferência de cartão (`CARD_PROVIDER=mercadopago`), consulta, estorno e busca de pagamentos (`src/billing/gateways/mercadopago.ts`).
- **Parcelamento 2–12× e pagamento parcial (50% + 50%)** como carnê gerido pela Fita: cada parcela é uma cobrança real; o restante é pago em `/checkout?parcela=<id>`.
- **Webhooks assinados com efeito real**: `Stripe-Signature` e `x-signature` do Mercado Pago, comparação em tempo constante, rejeição sem assinatura válida, idempotência por evento e atualização de parcela, fatura, venda e assinatura.
- **Recuperação de senha por SMTP real** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) via `cloudflare:sockets`; sem SMTP a API responde 503 e nunca finge sucesso; o token só viaja no e-mail.
- **Conciliação real**: `POST /api/conciliacao/sincronizar` compara o pago na Fita com Stripe e Mercado Pago; resolver exige motivo e não sobrescreve valores.
- Migração `drizzle/0001_producao.sql`, `/health` com o estado das integrações (sem segredos), `.dev.vars.example`.
- Seed opcional e explícito (`npm run seed`) com `SEED_EMAIL`/`SEED_PASSWORD`; infraestrutura de testes com dublês de Stripe, Mercado Pago, SMTP e D1 em `test/support/`.

### Alterado
- Recibos sem texto de demonstração; dashboard calculado dos dados reais (sem métricas ou meta fixas); páginas internas exigem sessão.
- `database_id` do D1 removido do `wrangler.jsonc`: criar com `wrangler d1 create` e colar (README).
- Migrações passam a ser aplicadas com `wrangler d1 migrations apply`; `schema.sql` removido.
- README em inglês, português e espanhol com variáveis, origem das credenciais e deploy; sem credencial de demo.

### Removido
- Guard de sandbox (`APP_ENV=test`), `SimuladorProvider`, gerador local de Pix/boleto, validação de cartão/Luhn, pró-rata do plano do lojista, chaves de exemplo, conta demo pública, página `/estados`, modo teste/produção na interface, `config/planos.json`, GIF e capturas de demonstração.

## [1.0.0] — 2026-12-09

### Adicionado
- **Fundação Workers + D1 + Hono + Drizzle**: modelo unificado (`lojistas`, `sessoes`, `tokens_reset`, `produtos`, `vendas`, `faturas`, `parcelas`, `assinaturas`, `reembolsos`, `webhook_events`, `extratos`, `eventos`, `rate_limits`).
- **Autenticação do lojista**: cadastro, login e recuperação de senha com PBKDF2-SHA256 (100.000 iterações), cookie `httpOnly`, rate limit e proteção contra IDOR.
- **Guard de produção rígido**: bloqueia qualquer cobrança/reembolso fora de `APP_ENV=test` e recusa chaves `sk_live_`, `rk_live_` ou `APP_USR-`.
- **Stripe (modo teste/simulador)**: checkout cartão à vista, parcelado 2–12× sem juros (ajuste de centavos na última parcela) e 50% agora + 50% em 30 dias; assinaturas com pró-rata, pausa, retentativa, reativação e cancelamento no fim do ciclo; reembolso total/parcial com motivo obrigatório; webhook `/webhooks/stripe` com `Stripe-Signature` HMAC-SHA256 e idempotência.
- **Mercado Pago (sandbox/simulador)**: Pix com desconto de 5%, payload EMV determinístico com CRC16 e QR SVG; boleto com linha digitável módulo 10/11 válidos e vencimento em 3 dias úteis; estorno Pix; webhook `/webhooks/mercadopago` com `x-signature` HMAC-SHA256.
- **Conciliação e exportação**: cruzamento sistema × extrato por fonte, barra segmentada de 50 blocos, resolução de divergências com motivo, exportação CSV de faturas, conciliação e extrato contábil, além de download `.txt` de recibos.
- **Visual "papel em primeiro lugar"**: 10 telas do app + página 404 ("Papel rasgado") + 4 páginas de auth, tipografia auto-hospedada (`Archivo` + `Spline Sans Mono`), zero CDN e zero verde neon.
