/** Portas e segredos descartáveis do ambiente de e2e: existem só no config de teste. */
export const E2E = {
  appUrl: 'http://127.0.0.1:8788',
  controle: 48794,
  stripePorta: 48791,
  mpPorta: 48792,
  smtpPorta: 48793,
  stripeWebhook: 'whsec_e2e_descartavel',
  mpWebhook: 'mp_e2e_descartavel',
  seedEmail: 'e2e@pagro.test',
  seedSenha: 'senha-e2e-descartavel',
} as const;
