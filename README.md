<div align="center">

<h1>FITA</h1>

<p><strong>I receive. I reconcile. I prove.</strong><br>
Reusable payments starter unifying <strong>Stripe</strong> (card &amp; subscriptions) and <strong>Mercado Pago</strong> (Pix &amp; boleto) under a single Cloudflare Workers + D1 model — with a strict test/sandbox production guard.</p>

<p>
  <a href="README.pt-BR.md">Português (Brasil)</a> ·
  <a href="README.es.md">Español</a>
</p>

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)
![Billing Mode](https://img.shields.io/badge/Billing-Test%20%2F%20Sandbox%20Only-14663D?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0B0F14?style=flat-square)

<br>

![Fita demo preview](docs/assets/preview.gif)

</div>

---

## What it is

**Fita** is a full-stack, reusable billing starter built on **Cloudflare Workers + D1 + Hono + Drizzle ORM**. It models sales, numbered invoices, installments, subscriptions, refunds, webhook deliveries, and daily statement reconciliation in one schema — regardless of whether the customer paid via Stripe (credit card) or Mercado Pago (Pix or boleto).

Its visual identity follows a **paper-first** grammar: thermal receipt tape (`#ECE5D1` roll background, `#F6F2E7` cards/receipts, `#0B0F14` ink, `#14663D` stamp green), self-hosted `Archivo` + `Spline Sans Mono` fonts, zero runtime CDNs, and a signature receipt-printing interaction on checkout approval.

## What it is not

- **Not a live payment processor out of the box**: a hard production guard (`src/billing/guard.ts`) rejects any charge/refund unless `APP_ENV=test` is explicitly set and blocks `sk_live_`, `rk_live_`, and `APP_USR-` keys.
- **Not an accounting ERP or fiscal invoice (NF-e/NFS-e) issuer**.
- **Not a marketplace split engine**.
- **Not a pricing table**: all amounts shown (`R$ 149,90`, `R$ 49,00`, `5%` Pix discount) are demonstration data for the fictional store *Papelaria Aurora*, configurable via `config/planos.json` and `config/taxas.json`.

## Quickstart

```bash
npm ci
npm run db:migrate:local
npm run seed
npm run dev
```

Expected output:

```text
Seed local concluído (Papelaria Aurora — dados de demonstração).
Ready on http://127.0.0.1:8788
```

Demo merchant credentials (kept out of the UI): `aurora@demo.fita.app` / `fita-demo`.
Test cards: `4242 4242 4242 4242` (approves) and `4000 0000 0000 0002` (declines).

## Features

- **Triple Checkout (`/checkout`)**: Stripe card (one-shot, 2–12× interest-free with remainder on last installment, or 50% now + 50% in 30 days), Mercado Pago Pix (5% discount, deterministic EMV copia-e-cola with CRC16 + SVG QR), and Boleto (valid Mod-10/Mod-11 linha digitável, +3 business days due date).
- **Subscriptions (`/planos`)**: Create, pause, retry failed charge, reactivate, upgrade with pro-rata (`R$ 105,48`), and cancel at period end without deleting history.
- **Invoices & Receipts (`/faturas`)**: Status filters, paper receipt drawer, `.txt` receipt download, and CSV export (`faturas-dezembro-2026.csv`).
- **Refunds (`/reembolso`)**: Total or partial refunds with mandatory reason (including free text for "Outro"), balance limit enforcement, danger confirmation modal, and "Reembolsado" stamp.
- **Reconciliation (`/conciliacao`)**: System × provider statement comparison (Stripe card, MP Pix, MP boleto), 50-block thermal progress bar, automatic divergence detection (`R$ 140,00`), one-click resolution with reason, and CSV / accounting export.
- **Webhooks (`/webhooks`)**: Real `/webhooks/stripe` (`Stripe-Signature` HMAC-SHA256, 5-min window) and `/webhooks/mercadopago` (`x-signature` HMAC-SHA256) endpoints, idempotency key per event, JSON payload inspector, and retry (HTTP 500 → 200).
- **Auth & Security (`/login`, `/cadastro`, `/recuperar`)**: PBKDF2-SHA256 (100,000 iterations via WebCrypto), `HttpOnly` session cookies, single-use password reset token (logged to server console only in dev), rate limiting, and tenant IDOR protection.
- **System States (`/estados`) & 404**: Interactive showcase of all 9 system states (empty, filtered empty, completed, loading skeleton, error `FITA-NET-503` with retry, inline field error, partial failure, offline cache, no permission, success) plus torn-paper 404.

## What it validates

| Behavior | Test file |
|---|---|
| Integer cents, 2–12× remainder, 50/50 split, 5% Pix discount, fees, pro-rata | [test/unit/money-guard.test.ts](test/unit/money-guard.test.ts) |
| Production guard (`APP_ENV=production`, `sk_live_`, `APP_USR-`), Luhn, refund limits, PBKDF2 | [test/unit/money-guard.test.ts](test/unit/money-guard.test.ts) |
| Stripe & Mercado Pago HMAC-SHA256 webhook verification (valid, invalid, expired) | [test/unit/webhooks-boleto-conciliacao.test.ts](test/unit/webhooks-boleto-conciliacao.test.ts) |
| Pix EMV CRC16, Boleto Mod-10/11 linha digitável, reconciliation `R$ 140,00` → `100%` | [test/unit/webhooks-boleto-conciliacao.test.ts](test/unit/webhooks-boleto-conciliacao.test.ts) |
| Webhook idempotency (reprocessing 2× does not duplicate) | [test/unit/idempotencia.test.ts](test/unit/idempotencia.test.ts) |
| Full E2E flows across all 10 pages + 404, 1440px & 390px, 0 console/page/network errors | [test/e2e/fita.spec.ts](test/e2e/fita.spec.ts) |

## Screenshots

| Landing | Dashboard | Checkout |
|---|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Dashboard](docs/screenshots/02-dashboard.png) | ![Checkout](docs/screenshots/03-checkout.png) |

| Reconciliation | Webhooks | Mobile (390px) |
|---|---|---|
| ![Reconciliation](docs/screenshots/07-conciliacao.png) | ![Webhooks](docs/screenshots/08-webhooks.png) | ![Mobile](docs/screenshots/mobile-dashboard.png) |

## Requirements

- Node.js 24+
- npm 10+
- Playwright Chromium (for E2E tests and screenshots)
- `ffmpeg` (optional, only for regenerating `docs/assets/preview.gif`)

## How to test

Run the exact same command executed by CI (`.github/workflows/ci.yml`):

```bash
npm run check
```

## Decisions & Guides

- [Architecture & Clean Code Decisions](docs/decisions.md)
- [Self-Review Rubric](docs/revisao.md)
- [Reuse Guide for New Projects](docs/guia-reaproveitamento.md)

## i18n

The application UI and domain copy are in Brazilian Portuguese (`pt-BR`), matching local payment methods (Pix, Boleto, BRL cents). Documentation is provided in English, Portuguese (`README.pt-BR.md`), and Spanish (`README.es.md`).

## FAQ

- **Can Fita process real money right now?** No. The production guard blocks any attempt outside `APP_ENV=test` and rejects live keys.
- **What happens if a webhook is delivered twice?** `webhook_events.idempotency_key` prevents duplicate side effects when an event already returned HTTP 200.
- **How do I reuse Fita in another project?** Copy the repo, edit `config/planos.json` and `config/taxas.json`, and follow `docs/guia-reaproveitamento.md`.

## Roadmap

- [x] Unified D1 schema, PBKDF2 auth, rate limit, and IDOR checks
- [x] Strict test/sandbox production guard
- [x] Stripe card checkout (1×, 2–12×, 50/50), subscriptions, refunds, and HMAC webhooks
- [x] Mercado Pago Pix (EMV + QR) & Boleto (Mod-10/11), refunds, and HMAC webhooks
- [x] Daily reconciliation, divergence resolution, CSV & accounting exports
- [ ] Scheduled Cron Trigger for automatic daily Stripe/MP statement sync
- [ ] Production key vault activation flow (explicit opt-in outside pilot)

## Contributing, License & Privacy

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [LICENSE](LICENSE) (MIT).
**Privacy**: No analytics, no external CDNs, no telemetry, and no real customer data — all seeded records belong to the fictional store *Papelaria Aurora*.
