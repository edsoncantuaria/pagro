# Changelog

Todas as mudanças relevantes da **Fita** são documentadas aqui.

## [1.0.0] — 2026-12-09

### Adicionado
- **Fundação Workers + D1 + Hono + Drizzle**: modelo unificado (`lojistas`, `sessoes`, `tokens_reset`, `produtos`, `vendas`, `faturas`, `parcelas`, `assinaturas`, `reembolsos`, `webhook_events`, `extratos`, `eventos`, `rate_limits`).
- **Autenticação do lojista**: cadastro, login e recuperação de senha com PBKDF2-SHA256 (100.000 iterações), cookie `httpOnly`, rate limit e proteção contra IDOR.
- **Guard de produção rígido**: bloqueia qualquer cobrança/reembolso fora de `APP_ENV=test` e recusa chaves `sk_live_`, `rk_live_` ou `APP_USR-`.
- **Stripe (modo teste/simulador)**: checkout cartão à vista, parcelado 2–12× sem juros (ajuste de centavos na última parcela) e 50% agora + 50% em 30 dias; assinaturas com pró-rata, pausa, retentativa, reativação e cancelamento no fim do ciclo; reembolso total/parcial com motivo obrigatório; webhook `/webhooks/stripe` com `Stripe-Signature` HMAC-SHA256 e idempotência.
- **Mercado Pago (sandbox/simulador)**: Pix com desconto de 5%, payload EMV determinístico com CRC16 e QR SVG; boleto com linha digitável módulo 10/11 válidos e vencimento em 3 dias úteis; estorno Pix; webhook `/webhooks/mercadopago` com `x-signature` HMAC-SHA256.
- **Conciliação e exportação**: cruzamento sistema × extrato por fonte, barra segmentada de 50 blocos, resolução de divergências com motivo, exportação CSV de faturas, conciliação e extrato contábil, além de download `.txt` de recibos.
- **Visual "papel em primeiro lugar"**: 10 telas do app + página 404 ("Papel rasgado") + 4 páginas de auth, tipografia auto-hospedada (`Archivo` + `Spline Sans Mono`), zero CDN e zero verde neon.
