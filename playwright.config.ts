import { defineConfig } from '@playwright/test';
import { E2E } from './test/support/e2e-config';

const vars = Object.entries({
  APP_URL: E2E.appUrl,
  STRIPE_SECRET_KEY: 'sk_test_e2e_descartavel',
  STRIPE_WEBHOOK_SECRET: E2E.stripeWebhook,
  STRIPE_API_BASE: `http://127.0.0.1:${E2E.stripePorta}`,
  MP_ACCESS_TOKEN: 'TEST-e2e-descartavel',
  MP_WEBHOOK_SECRET: E2E.mpWebhook,
  MP_API_BASE: `http://127.0.0.1:${E2E.mpPorta}`,
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(E2E.smtpPorta),
  SMTP_USER: 'e2e',
  SMTP_PASS: 'e2e-descartavel',
  SMTP_FROM: 'Pagro <no-reply@pagro.test>',
})
  .map(([k, v]) => `--var "${k}:${v}"`)
  .join(' ');

export default defineConfig({
  testDir: './test/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: E2E.appUrl,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npx tsx test/support/e2e-stack.ts',
      url: `http://127.0.0.1:${E2E.controle}/pronto`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `npm run db:migrate:local && npm run seed && npx wrangler dev --port 8788 ${vars}`,
      url: `${E2E.appUrl}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { SEED_EMAIL: E2E.seedEmail, SEED_PASSWORD: E2E.seedSenha },
    },
  ],
});
