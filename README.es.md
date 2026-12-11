<div align="center">

<h1>FITA</h1>

<p><strong>Recibo, concilio y compruebo.</strong><br>
Base reutilizable de pagos que unifica <strong>Stripe</strong> (tarjeta y suscripciones) y <strong>Mercado Pago</strong> (Pix y boleto) en Cloudflare Workers + D1.</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.pt-BR.md">Português (Brasil)</a>
</p>

</div>

---

## Qué es

**Fita** unifica checkout de tarjeta en la página alojada del proveedor (contado, 2–12× sin interés o 50% + 50%), Pix con QR, boleto, suscripciones, reembolsos con motivo obligatorio, webhooks firmados e idempotentes y conciliación con los extractos de Stripe y Mercado Pago. Un pago solo pasa a `paga` tras un webhook firmado o tras consultar al proveedor; la Fita nunca ve el número de la tarjeta.

## Inicio rápido

```bash
npm ci
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

La lista completa de variables (`STRIPE_*`, `MP_*`, `SMTP_*`, `APP_URL`, `CARD_PROVIDER`), cómo obtener cada credencial y los comandos exactos de despliegue (`wrangler d1 create`, `wrangler d1 migrations apply`, `wrangler secret put`, `wrangler deploy`) están en [README.md](README.md). El seed es opcional y exige `SEED_EMAIL` y `SEED_PASSWORD` en el entorno.

Validación completa (mismo comando del CI):

```bash
npm ci && npm run check && npm test && npm run test:e2e
```

Licencia [MIT](LICENSE).
