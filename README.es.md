<div align="center">

<h1>FITA</h1>

<p><strong>Recibo, concilio y compruebo.</strong><br>
Starter reutilizable de pagos que unifica <strong>Stripe</strong> (tarjeta y suscripciones) y <strong>Mercado Pago</strong> (Pix y boleto) en Cloudflare Workers + D1 — con guardia estricta de modo prueba/sandbox.</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.pt-BR.md">Português (Brasil)</a>
</p>

![Fita demo preview](docs/assets/preview.gif)

</div>

---

## Qué es

**Fita** unifica checkout de tarjeta (contado, cuotas 2–12× sin interés, 50%+50%), Pix con 5% de descuento y QR EMV, boleto con línea digitável válida (módulo 10/11), suscripciones con prorrateo, reembolsos con motivo obligatorio, monitor de webhooks con idempotencia HMAC-SHA256 y conciliación diaria con exportación CSV.

## Inicio rápido

```bash
npm ci
npm run db:migrate:local
npm run seed
npm run dev
```

Credenciales demo del seed: `aurora@demo.fita.app` / `fita-demo`.
Validación completa (mismo comando del CI):

```bash
npm run check
```

Licencia [MIT](LICENSE). Todos los datos son ficticios (*Papelaria Aurora*) y no se procesa ningún cobro real.
