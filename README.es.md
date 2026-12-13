<div align="center">

<img src="public/assets/logo.svg" alt="Pagro" width="220" height="64">

<p><strong>Starter de pagos para Cloudflare Workers + D1.</strong><br>
Base reutilizable de pagos que unifica <strong>Stripe</strong> (tarjeta y suscripciones) y <strong>Mercado Pago</strong> (Pix y boleto) en Cloudflare Workers + D1.</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.pt-BR.md">Português (Brasil)</a>
</p>

</div>

---

## Qué es

**Pagro** unifica checkout de tarjeta en la página alojada del proveedor (contado, 2–12× sin interés o 50% + 50%), Pix con QR, boleto, suscripciones, reembolsos con motivo obligatorio, webhooks firmados e idempotentes y conciliación con los extractos de Stripe y Mercado Pago. Un pago solo pasa a `paga` tras un webhook firmado o tras consultar al proveedor; Pagro nunca ve el número de la tarjeta.

## Reutilizarlo como base

La ruta del pago es: `POST /api/checkout` → adaptador del proveedor (`src/billing/gateways/`) → webhook firmado (`/webhooks/stripe`, `/webhooks/mercadopago`) → libro de cuotas (`src/billing/ledger.ts`) → conciliación (`src/conciliacao/`). Haz el fork, cambia productos y tarifas (`config/taxas.json`), define las variables y mantén la ruta. La interfaz usa campo ocre saturado (`#B7791F`), cinta continua de papel crema serrada (`#FBF3DF`), fuentes locales `Archivo` + `Spline Sans Mono` y estados siempre con icono + etiqueta: **pagado**, **pendiente** y **fallido**.

### Actualizar una instalación anterior a la 1.2.0

El Worker ahora es `pagro` y la base D1 `pagro-db` en `wrangler.jsonc`. Una D1 remota creada con el nombre anterior necesita un ajuste **antes** del despliegue: vuelve `database_name` a la base existente o crea `pagro-db` y migra los datos. El nombre nuevo crea un Worker nuevo, así que hay que definir los secretos otra vez con `wrangler secret put`; la cookie de sesión también cambió y hay que iniciar sesión de nuevo. Detalles en el [CHANGELOG](CHANGELOG.md).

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
