<div align="center">

<img src="public/assets/logo.svg" alt="Pagro" width="220" height="64">

<p><strong>Starter de pagamentos para Cloudflare Workers + D1.</strong><br>
Base reutilizável de pagamentos que unifica <strong>Stripe</strong> (cartão e assinaturas) e <strong>Mercado Pago</strong> (Pix e boleto) em um único modelo em Cloudflare Workers + D1.</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.es.md">Español</a>
</p>

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0B0F14?style=flat-square)

</div>

---

## O que é

A **Pagro** é um app de cobrança full-stack em **Cloudflare Workers + D1 + Hono + Drizzle ORM**. Modela vendas, faturas numeradas, parcelas, assinaturas, reembolsos, entregas de webhook e conciliação de extratos em um só schema, seja o pagamento por cartão (Stripe ou Mercado Pago), Pix ou boleto (Mercado Pago).

O dinheiro só se move pelas APIs reais dos provedores. Um pagamento só vira `paga` depois de um **webhook assinado** ou depois que a Pagro **consulta o provedor** e ele confirma. Dados de cartão nunca passam pela Pagro: o cartão é pago no checkout hospedado do provedor.

A interface é construída como uma bobina de caixa sobre campo ocre saturado (`#B7791F`): uma fita contínua de papel creme com serrilha (`#FBF3DF` / `#FFFAEA`, raio 0, linhas pontilhadas de extrato e carimbos rotacionados com borda dupla) na landing, sidebar ocre serrilhada e carimbos de estado no app logado, fontes `Archivo` + `Spline Sans Mono` auto-hospedadas e zero CDN em runtime. Os estados de pagamento são sempre ícone + rótulo: **pago**, **pendente** e **falhou**.

## Reaproveitando como base

A rota do pagamento é: `POST /api/checkout` → adaptador do provedor (`src/billing/gateways/`) → webhook assinado (`/webhooks/stripe`, `/webhooks/mercadopago`) → livro de parcelas (`src/billing/ledger.ts`) → conciliação (`src/conciliacao/`). Faça o fork, troque produtos e taxas (`config/taxas.json`), defina as variáveis abaixo e mantenha a rota. Veja o [guia de reaproveitamento](docs/guia-reaproveitamento.md).

### Atualizando uma instalação anterior à 1.2.0

O Worker agora é `pagro` e o banco D1 `pagro-db` no `wrangler.jsonc`. Um D1 remoto criado com o nome anterior precisa de ajuste **antes** do deploy: aponte `database_name` de volta para o banco existente ou crie `pagro-db` e migre os dados. O nome novo cria um Worker novo, então os segredos precisam ser definidos de novo com `wrangler secret put`; o cookie de sessão também mudou, e quem estava logado entra outra vez. Detalhes no [CHANGELOG](CHANGELOG.md).

## O que não é

- Não é ERP contábil nem emissor de nota fiscal (NF-e/NFS-e).
- Não é motor de split de marketplace.
- Não é cofre de cartões: nunca guarda nem vê o número do cartão.

## Início rápido (local)

```bash
npm ci
cp .dev.vars.example .dev.vars        # preencha as variáveis que for usar (veja abaixo)
npm run db:migrate:local              # aplica drizzle/*.sql no D1 local
SEED_EMAIL=voce@exemplo.com SEED_PASSWORD='escolha-uma-senha' npm run seed   # opcional
npm run dev                           # http://127.0.0.1:8788
```

O `npm run seed` é opcional e só mexe no banco **local**: cria uma conta de lojista com o e-mail e a senha que você passar no ambiente, mais dois produtos de exemplo. Sem ele, crie sua conta em `/cadastro`.

## Configuração

Toda variável é lida do ambiente do Worker. Localmente use `.dev.vars` (fora do git); em produção, `wrangler secret put <NOME>`. O `.env.example` / `.dev.vars.example` lista só os nomes.

| Variável | Obrigatória | Função |
|---|---|---|
| `APP_URL` | recomendada | Origem pública (`https://pagamentos.exemplo.com`), usada nas URLs de retorno/webhook e nos links dos e-mails. Sem ela, usa a origem da requisição. |
| `CARD_PROVIDER` | não | `stripe` (padrão) ou `mercadopago`: quem cobra o cartão. |
| `STRIPE_SECRET_KEY` | com Stripe | Chave `sk_…` ou restrita `rk_…`. |
| `STRIPE_WEBHOOK_SECRET` | com Stripe | Segredo de assinatura `whsec_…` do endpoint de webhook. |
| `MP_ACCESS_TOKEN` | com Mercado Pago | Access token da sua aplicação no Mercado Pago. |
| `MP_WEBHOOK_SECRET` | com Mercado Pago | Assinatura secreta das notificações. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | sim | Conta SMTP usada na recuperação de senha. Porta `465` = TLS implícito; as demais usam STARTTLS. |
| `STRIPE_API_BASE`, `MP_API_BASE` | não | Trocam a URL base da API do provedor (usadas só pelos testes automatizados). |
| `SEED_EMAIL`, `SEED_PASSWORD` | não | Lidas só pelo `npm run seed`. |

Sem as variáveis de um provedor, tudo que depende dele responde **503** citando os nomes que faltam (`/health` mostra quais integrações estão configuradas, nunca os segredos). Sem SMTP, a recuperação de senha falha de forma visível: nunca diz que enviou sem enviar.

### Onde obter cada credencial

- **Stripe**: Dashboard → *Developers → API keys* → *Secret key* (ou chave restrita com escrita em Checkout Sessions, Refunds, Subscriptions e Invoices e leitura em PaymentIntents). Depois *Developers → Webhooks → Add endpoint*: URL `https://<seu-dominio>/webhooks/stripe`, eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`. Copie o *Signing secret* (`whsec_…`) para `STRIPE_WEBHOOK_SECRET`. Use chaves `sk_test_…` para testar e troque por `sk_live_…` ao entrar em produção.
- **Mercado Pago**: *Suas integrações* → criar aplicação → *Credenciais* → *Access Token* (`TEST-…` para testes, token de produção para valer). Na página *Webhooks* da aplicação, informe a URL `https://<seu-dominio>/webhooks/mercadopago` para o tópico *Pagamentos* e copie a *Assinatura secreta* para `MP_WEBHOOK_SECRET`. O Pix exige uma chave Pix cadastrada na conta dona do token. O boleto exige CPF e endereço do pagador (o checkout pede).
- **SMTP**: qualquer provedor (seu host de e-mail, Amazon SES, Brevo, Mailgun…): host, porta, usuário, senha e um remetente `From` autorizado na conta.

## Deploy na Cloudflare

```bash
npx wrangler login
npx wrangler d1 create pagro-db
```

O `d1 create` imprime um `database_id`. Cole-o no `wrangler.jsonc` como `"database_id"` dentro da entrada de `d1_databases` (o arquivo vem sem id de propósito; não commite um id que não seja seu). Depois:

```bash
npx wrangler d1 migrations apply pagro-db --remote
npx wrangler secret put APP_URL
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put MP_ACCESS_TOKEN
npx wrangler secret put MP_WEBHOOK_SECRET
npx wrangler secret put SMTP_HOST
npx wrangler secret put SMTP_PORT
npx wrangler secret put SMTP_USER
npx wrangler secret put SMTP_PASS
npx wrangler secret put SMTP_FROM
npx wrangler deploy
```

Pule os segredos do provedor que você não usa (e defina `CARD_PROVIDER=mercadopago` se o cartão passar pelo Mercado Pago). Após o primeiro deploy, cadastre as duas URLs de webhook nos painéis dos provedores. Confira `https://<seu-dominio>/health`.

## Funcionalidades

- **Checkout (`/checkout`)**: cartão na página hospedada do provedor (à vista, 2–12× sem juros ou 50% agora + 50% depois), Pix com copia e cola + QR e desconto configurável, boleto com a linha digitável do provedor. O preço sempre vem do produto no banco. Parcelamento e pagamento parcial são um *carnê* gerido pela Pagro: cada parcela é uma cobrança real separada, a primeira no checkout e as demais em `/checkout?parcela=<id>`.
- **Assinaturas (`/planos`)**: produtos recorrentes no Stripe Checkout; pausar, retentar, reativar e cancelar no fim do ciclo; cada ciclo pago é registrado uma única vez.
- **Faturas e recibos (`/faturas`)**: filtros, gaveta do recibo, download `.txt` e exportação CSV.
- **Reembolsos (`/reembolso`)**: total ou parcial, motivo obrigatório, distribuído pelas parcelas pagas via API de reembolso do provedor.
- **Conciliação (`/conciliacao`)**: compara o que a Pagro registrou como pago com o que Stripe e Mercado Pago informam no mês, aponta divergências e permite resolvê-las com motivo (valores nunca são sobrescritos); exportações CSV e contábil.
- **Webhooks (`/webhooks`)**: `/webhooks/stripe` (`Stripe-Signature`, janela de 5 minutos) e `/webhooks/mercadopago` (`x-signature`) assinados, comparação em tempo constante, chave de idempotência por evento, reenvio de entregas com falha.
- **Autenticação**: PBKDF2-SHA256 (100.000 iterações), cookies `HttpOnly`, rate limit, isolamento por lojista, link de redefinição de uso único enviado por SMTP (o token nunca volta ao navegador).

## O que valida

| Comportamento | Arquivo de teste |
|---|---|
| Webhooks assinados nas rotas reais (sem assinatura, inválida ou expirada é rejeitada; válida baixa parcela e fatura; reenvio é no-op) | [test/unit/webhooks-rotas.test.ts](test/unit/webhooks-rotas.test.ts) |
| Checkout contra servidores falsos de Stripe/Mercado Pago: cartão hospedado, Pix, boleto, 2–12×, 50%+50%, pagamento do restante, reembolsos, falha do provedor | [test/unit/checkout-parcelas.test.ts](test/unit/checkout-parcelas.test.ts) |
| Recuperação de senha com SMTP falso (token só no e-mail, 503 sem SMTP, nenhum token sobra em falha) e o cliente SMTP | [test/unit/recuperacao-senha.test.ts](test/unit/recuperacao-senha.test.ts) |
| Assinaturas e conciliação contra os provedores | [test/unit/assinaturas-conciliacao.test.ts](test/unit/assinaturas-conciliacao.test.ts) |
| Idempotência de webhooks em banco SQLite real | [test/unit/idempotencia.test.ts](test/unit/idempotencia.test.ts) |
| Centavos, taxas, configuração por ambiente, CPF/CEP, limites de reembolso, PBKDF2 | [test/unit/money-validacoes.test.ts](test/unit/money-validacoes.test.ts) |
| HMAC, CRC16 do Pix, resumo de conciliação | [test/unit/webhooks-conciliacao.test.ts](test/unit/webhooks-conciliacao.test.ts) |
| Fluxos no navegador: login, cadastro, Pix aprovado, boleto, cartão hospedado + webhook assinado, recuperação de senha, layout em 1440px e 390px | [test/e2e/pagro.spec.ts](test/e2e/pagro.spec.ts) |

Os testes automatizados nunca chamam um provedor real: `test/support/` tem dublês em processo de Stripe, Mercado Pago e de um servidor SMTP, acessados por `STRIPE_API_BASE`, `MP_API_BASE` e `SMTP_*`. O código da aplicação não tem modo de simulação.

## Capturas

| Landing | Painel | Checkout |
|---|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Painel](docs/screenshots/02-dashboard.png) | ![Checkout](docs/screenshots/03-checkout.png) |

## Como testar

O mesmo pipeline que o CI roda em clone limpo:

```bash
npm ci && npm run check && npm test && npm run test:e2e
```

(`npm run check` já inclui lint, formatação, typecheck, testes unitários, E2E e o build seco.)

## Requisitos

- Node.js 24+ e npm 10+ (`node:sqlite` é usado pelo banco dos testes)
- Chromium do Playwright (testes E2E e capturas)

## Decisões e guias

- [Decisões de arquitetura e de produção](docs/decisions.md)
- [Rubrica de revisão](docs/revisao.md)
- [Guia de reaproveitamento](docs/guia-reaproveitamento.md)

## Perguntas frequentes

- **A Pagro processa dinheiro real?** Sim, quando você configura credenciais de produção dos provedores. Nada no código bloqueia nem simula cobranças.
- **E se um webhook chegar duas vezes?** `webhook_events.idempotency_key` evita efeito duplicado depois que o evento respondeu HTTP 200.
- **Como preços e taxas são alterados?** Produtos são criados em `/planos`; taxas e desconto Pix em `/configuracoes` (padrões em `config/taxas.json`).

## Contribuição, licença e privacidade

Veja [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) e [LICENSE](LICENSE) (MIT). Sem analytics, sem CDN externo, sem telemetria.
