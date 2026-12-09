<div align="center">

<h1>FITA</h1>

<p><strong>Eu recebo. Eu concilio. Eu comprovo.</strong><br>
Starter reutilizável de pagamentos que unifica <strong>Stripe</strong> (cartão e assinaturas) e <strong>Mercado Pago</strong> (Pix e boleto) em um único modelo em Cloudflare Workers + D1 — com guard rígido de modo teste/sandbox.</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.es.md">Español</a>
</p>

![Fita demo preview](docs/assets/preview.gif)

</div>

---

## O que é

A **Fita** é um starter completo de pagamentos construído com **Cloudflare Workers + D1 + Hono + Drizzle ORM**. Vendas, faturas numeradas, parcelas, assinaturas, reembolsos, entregas de webhook e conciliação diária vivem sob o mesmo modelo — seja o pagamento feito na Stripe (cartão) ou no Mercado Pago (Pix ou boleto).

Visual **papel em primeiro lugar**: papel-bobina `#ECE5D1`, cards e recibos `#F6F2E7`, tinta `#0B0F14`, verde-carimbo `#14663D` como único acento, fontes auto-hospedadas (`Archivo` + `Spline Sans Mono`), zero CDN e a interação-assinatura onde a fita imprime linha a linha e bate o carimbo `APROVADO`.

## O que não é

- **Não cobra dinheiro real**: o guard (`src/billing/guard.ts`) exige `APP_ENV=test` explícito e bloqueia chaves `sk_live_`, `rk_live_` e `APP_USR-`.
- **Não é ERP contábil nem emissor de NF-e/NFS-e**.
- **Não faz split de marketplace**.
- **Os valores exibidos são de demonstração** (loja fictícia *Papelaria Aurora*), configuráveis em `config/planos.json` e `config/taxas.json`.

## Início rápido

```bash
npm ci
npm run db:migrate:local
npm run seed
npm run dev
```

Saída esperada:

```text
Seed local concluído (Papelaria Aurora — dados de demonstração).
Ready on http://127.0.0.1:8788
```

Credenciais demo do seed (nunca exibidas na tela): `aurora@demo.fita.app` / `fita-demo`.
Cartões de teste: `4242 4242 4242 4242` (aprova) e `4000 0000 0000 0002` (recusa).

## Como testar

O mesmo comando rodado no CI (`.github/workflows/ci.yml`):

```bash
npm run check
```

## Capturas

| Landing | Receitas | Checkout |
|---|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Dashboard](docs/screenshots/02-dashboard.png) | ![Checkout](docs/screenshots/03-checkout.png) |

| Conciliação | Webhooks | Mobile (390px) |
|---|---|---|
| ![Conciliação](docs/screenshots/07-conciliacao.png) | ![Webhooks](docs/screenshots/08-webhooks.png) | ![Mobile](docs/screenshots/mobile-dashboard.png) |

## Documentação adicional

- [Decisões de arquitetura e código limpo](docs/decisions.md)
- [Revisão e rubrica](docs/revisao.md)
- [Guia de reaproveitamento para novos projetos](docs/guia-reaproveitamento.md)
- [Changelog](CHANGELOG.md) · [Segurança](SECURITY.md) · [Licença MIT](LICENSE)
