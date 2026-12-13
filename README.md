<div align="center">

<img src="public/assets/logo.svg" alt="Pagro" width="220" height="64">

<p><strong>Payments starter for Cloudflare Workers + D1.</strong><br>
Reusable base unifying <strong>Stripe</strong> (card &amp; subscriptions) and <strong>Mercado Pago</strong> (Pix &amp; boleto) under a single Cloudflare Workers + D1 model.</p>

<p>
  <a href="README.pt-BR.md">Português (Brasil)</a> ·
  <a href="README.es.md">Español</a>
</p>

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0B0F14?style=flat-square)

</div>

---

## What it is

**Pagro** is a full-stack billing app built on **Cloudflare Workers + D1 + Hono + Drizzle ORM**. It models sales, numbered invoices, installments, subscriptions, refunds, webhook deliveries and statement reconciliation in one schema, whether the customer paid by card (Stripe or Mercado Pago), Pix or boleto (Mercado Pago).

Money only moves through the providers' real APIs. A payment becomes `paga` only after a **signed webhook** or after Pagro **queries the provider** and the provider confirms it. Card data never touches Pagro: cards are paid on the provider's hosted checkout.

The interface is built as a cash-register tape over a saturated ocher field (`#B7791F`): a continuous cream serrated paper strip (`#FBF3DF` / `#FFFAEA`, zero radius, dotted-leader statement lines, double-bordered rotated stamps) on the landing page, an ocher serrated sidebar and status stamps in the logged-in app, self-hosted `Archivo` + `Spline Sans Mono` fonts and no runtime CDNs. Payment states are always an icon plus a label: **paid**, **pending** and **failed**.

## Reusing it as a base

The payment route is: `POST /api/checkout` → provider adapter (`src/billing/gateways/`) → signed webhook (`/webhooks/stripe`, `/webhooks/mercadopago`) → installment ledger (`src/billing/ledger.ts`) → reconciliation (`src/conciliacao/`). Fork it, replace the products and fees (`config/taxas.json`), set the variables below and keep the route. See the [reuse guide](docs/guia-reaproveitamento.md).

### Upgrading an install older than 1.2.0

The Worker is now `pagro` and the D1 database `pagro-db` in `wrangler.jsonc`. A remote D1 created under the previous name needs adjusting **before** deploying: either point `database_name` back to your existing database or create `pagro-db` and migrate the data. The new Worker name creates a new Worker, so secrets must be set again with `wrangler secret put`; the session cookie changed too, so users sign in again. Details in the [CHANGELOG](CHANGELOG.md).

## What it is not

- Not an accounting ERP or a fiscal invoice (NF-e/NFS-e) issuer.
- Not a marketplace split engine.
- Not a card vault: it never stores or sees card numbers.

## Quickstart (local)

```bash
npm ci
cp .dev.vars.example .dev.vars        # fill in the variables you need (see below)
npm run db:migrate:local              # applies drizzle/*.sql to the local D1
SEED_EMAIL=you@example.com SEED_PASSWORD='choose-a-password' npm run seed   # optional
npm run dev                           # http://127.0.0.1:8788
```

`npm run seed` is optional and only touches the **local** database: it creates one merchant account with the e-mail and password you pass in the environment, plus two sample products. Without it, create your account at `/cadastro`.

## Configuration

Every variable is read from the Worker environment. Locally put them in `.dev.vars` (git-ignored); in production use `wrangler secret put <NAME>`. `.env.example` / `.dev.vars.example` list the names only.

| Variable | Required | Purpose |
|---|---|---|
| `APP_URL` | recommended | Public origin (`https://pay.example.com`), used in return/webhook URLs and links in e-mails. Falls back to the request origin. |
| `CARD_PROVIDER` | no | `stripe` (default) or `mercadopago`: who charges cards. |
| `STRIPE_SECRET_KEY` | for Stripe | `sk_…` or restricted `rk_…` key. |
| `STRIPE_WEBHOOK_SECRET` | for Stripe | `whsec_…` signing secret of the webhook endpoint. |
| `MP_ACCESS_TOKEN` | for Mercado Pago | Access token of your Mercado Pago application. |
| `MP_WEBHOOK_SECRET` | for Mercado Pago | Secret signature of the webhook notifications. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | yes | SMTP account used for password recovery. Port `465` = implicit TLS; other ports use STARTTLS. |
| `STRIPE_API_BASE`, `MP_API_BASE` | no | Override the provider API base URL (only used by the automated tests). |
| `SEED_EMAIL`, `SEED_PASSWORD` | no | Read only by `npm run seed`. |

Without the variables of a provider, anything that needs it answers **503** naming the missing variables (`/health` shows which integrations are configured, never the secrets). Without SMTP, password recovery fails visibly: it never reports success without sending the e-mail.

### Where to get each credential

- **Stripe**: Dashboard → *Developers → API keys* → *Secret key* (or create a restricted key with write access to Checkout Sessions, Refunds, Subscriptions and Invoices and read access to PaymentIntents). Then *Developers → Webhooks → Add endpoint*: URL `https://<your-domain>/webhooks/stripe`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy the endpoint's *Signing secret* (`whsec_…`) to `STRIPE_WEBHOOK_SECRET`. Use `sk_test_…` keys while testing and swap to `sk_live_…` when going live.
- **Mercado Pago**: *Your integrations* → create an application → *Credentials* → *Access Token* (`TEST-…` for tests, production token to go live). In the application's *Webhooks* page, set the URL `https://<your-domain>/webhooks/mercadopago` for the *Payments* topic and copy the *Secret signature* to `MP_WEBHOOK_SECRET`. Pix needs a Pix key registered in the Mercado Pago account that owns the token. Boleto requires the payer's CPF and address (the checkout asks for them).
- **SMTP**: any provider (your mail host, Amazon SES, Brevo, Mailgun…): host, port, user, password and a `From` address allowed by that account.

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler d1 create pagro-db
```

`d1 create` prints a `database_id`. Paste it into `wrangler.jsonc` as `"database_id"` inside the `d1_databases` entry (the file ships without one on purpose; do not commit an id that is not yours). Then:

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

Skip the secrets of a provider you do not use (and set `CARD_PROVIDER=mercadopago` if cards go through Mercado Pago). After the first deploy, register the two webhook URLs above with the provider dashboards. Check `https://<your-domain>/health`.

## Features

- **Checkout (`/checkout`)**: card on the provider's hosted page (one-shot, 2–12× interest-free, or 50% now + 50% later), Pix with copy-and-paste + QR and a configurable discount, boleto with the provider's barcode line. Price always comes from the product in the database. Installments and partial payment are a Pagro-managed *carnê*: every installment is a separate real charge, the first at checkout, the rest from `/checkout?parcela=<id>`.
- **Subscriptions (`/planos`)**: recurring products on Stripe Checkout; pause, retry, reactivate and cancel at period end; each paid cycle is recorded once.
- **Invoices & receipts (`/faturas`)**: filters, receipt drawer, `.txt` download and CSV export.
- **Refunds (`/reembolso`)**: total or partial, mandatory reason, spread over the paid installments through the provider's refund API.
- **Reconciliation (`/conciliacao`)**: compares what Pagro recorded as paid with what Stripe and Mercado Pago report for the month, flags divergences and lets you resolve them with a reason (values are never overwritten); CSV and accounting exports.
- **Webhooks (`/webhooks`)**: signed `/webhooks/stripe` (`Stripe-Signature`, 5-minute window) and `/webhooks/mercadopago` (`x-signature`), constant-time comparison, idempotency key per event, retry of failed deliveries.
- **Auth**: PBKDF2-SHA256 (100,000 iterations), `HttpOnly` cookies, rate limiting, tenant isolation, single-use password-reset links sent by SMTP (the token is never returned to the browser).

## What it validates

| Behavior | Test file |
|---|---|
| Signed webhooks over the real routes (missing/invalid/expired signature is rejected; valid one settles the installment and invoice; replays are no-ops) | [test/unit/webhooks-rotas.test.ts](test/unit/webhooks-rotas.test.ts) |
| Checkout against fake Stripe/Mercado Pago servers: hosted card, Pix, boleto, 2–12×, 50%+50%, partial payment of the rest, refunds, provider failure | [test/unit/checkout-parcelas.test.ts](test/unit/checkout-parcelas.test.ts) |
| Password recovery over a fake SMTP server (token only in the e-mail, 503 without SMTP, no token left on failure) and the SMTP client | [test/unit/recuperacao-senha.test.ts](test/unit/recuperacao-senha.test.ts) |
| Subscriptions and reconciliation against the providers | [test/unit/assinaturas-conciliacao.test.ts](test/unit/assinaturas-conciliacao.test.ts) |
| Webhook idempotency on a real SQLite database | [test/unit/idempotencia.test.ts](test/unit/idempotencia.test.ts) |
| Cents arithmetic, fees, environment configuration, CPF/CEP, refund limits, PBKDF2 | [test/unit/money-validacoes.test.ts](test/unit/money-validacoes.test.ts) |
| HMAC verification, Pix CRC16, reconciliation summary | [test/unit/webhooks-conciliacao.test.ts](test/unit/webhooks-conciliacao.test.ts) |
| Browser flows: login, signup, Pix approval, boleto, hosted card + signed webhook, password recovery, layout at 1440px and 390px | [test/e2e/pagro.spec.ts](test/e2e/pagro.spec.ts) |

The automated tests never call a real provider: `test/support/` holds in-process fakes of Stripe, Mercado Pago and an SMTP server, reached through `STRIPE_API_BASE`, `MP_API_BASE` and `SMTP_*`. The application code has no simulation mode.

## Screenshots

| Landing | Dashboard | Checkout |
|---|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Dashboard](docs/screenshots/02-dashboard.png) | ![Checkout](docs/screenshots/03-checkout.png) |

| Reconciliation | Webhooks | Mobile (390px) |
|---|---|---|
| ![Reconciliation](docs/screenshots/07-conciliacao.png) | ![Webhooks](docs/screenshots/08-webhooks.png) | ![Mobile](docs/screenshots/mobile-dashboard.png) |

## Requirements

- Node.js 24+ and npm 10+ (`node:sqlite` is used by the test database)
- Playwright Chromium (E2E tests and screenshots)

## How to test

The exact pipeline CI runs on a clean clone:

```bash
npm ci && npm run check && npm test && npm run test:e2e
```

(`npm run check` already includes lint, format check, typecheck, unit tests, E2E and the dry-run build.)

## Decisions & guides

- [Architecture & production decisions](docs/decisions.md)
- [Self-review rubric](docs/revisao.md)
- [Reuse guide](docs/guia-reaproveitamento.md)

## i18n

The application UI and domain copy are in Brazilian Portuguese (`pt-BR`), matching local payment methods (Pix, boleto, BRL cents). Documentation is in English, Portuguese and Spanish.

## FAQ

- **Can Pagro process real money?** Yes, once you configure live provider credentials. Nothing in the code blocks or simulates charges.
- **What if a webhook is delivered twice?** `webhook_events.idempotency_key` prevents duplicate side effects once an event returned HTTP 200.
- **How are prices and fees changed?** Products are created in `/planos`; fees and the Pix discount in `/configuracoes` (defaults in `config/taxas.json`).

## Contributing, License & Privacy

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [LICENSE](LICENSE) (MIT). No analytics, no external CDNs, no telemetry.
