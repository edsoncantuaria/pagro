# Política de Segurança

## Escopo

- Cobranças reais passam apenas pelas APIs da Stripe e do Mercado Pago; a Pagro nunca recebe nem guarda número de cartão (checkout hospedado).
- Segredos (`STRIPE_*`, `MP_*`, `SMTP_*`) vivem no ambiente do Worker (`wrangler secret put`) e nunca no repositório; `.env.example` e `.dev.vars.example` listam só nomes.
- Webhooks exigem assinatura válida (`Stripe-Signature` com janela de 5 minutos e `x-signature` do Mercado Pago), comparada em tempo constante; sem assinatura válida o evento é rejeitado e nada é alterado.
- O estado de um pagamento só muda por webhook assinado ou por consulta ao provedor; o valor cobrado vem do produto no banco.
- Senhas usam PBKDF2-SHA256 (100.000 iterações); sessões usam cookies `HttpOnly` + `SameSite=Lax` (`Secure` em HTTPS); a redefinição de senha usa token de uso único com validade, enviado só por e-mail.
- Dados de cada lojista são isolados por `lojista_id` em todas as consultas.

## Como reportar uma vulnerabilidade

Não abra issue pública para falhas de segurança. Entre em contato diretamente com o mantenedor (Edson Cantuaria) descrevendo os passos de reprodução e o impacto estimado.
