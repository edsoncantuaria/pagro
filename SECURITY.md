# Política de Segurança

## Escopo de cobrança

A **Fita** foi construída com um guard rígido (`src/billing/guard.ts`) que impede cobranças reais:

- Qualquer cobrança ou reembolso exige `APP_ENV=test` explícito e modo `teste`.
- Chaves Stripe `sk_live_` / `rk_live_` e tokens Mercado Pago `APP_USR-` são rejeitados antes de qualquer chamada externa.
- Webhooks exigem assinatura HMAC-SHA256 válida (`Stripe-Signature` com janela de 5 minutos e `x-signature` do Mercado Pago).
- Senhas são armazenadas com PBKDF2-SHA256 (100.000 iterações) e sessões usam cookies `HttpOnly` + `SameSite=Lax`.

## Como reportar uma vulnerabilidade

Não abra issue pública para falhas de segurança. Entre em contato diretamente com o mantenedor (Edson Cantuaria) descrevendo os passos de reprodução e o impacto estimado.
