import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:8788';
const SEED_EMAIL = process.env.SEED_EMAIL;
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const OUT_DIR = join(process.cwd(), 'docs/screenshots');
const FORBIDDEN = [
  { label: 'lorem ipsum', re: /lorem\s+ipsum/i },
  { label: 'undefined', re: /\bundefined\b/ },
  { label: 'NaN', re: /\bNaN\b/ },
  { label: '[object Object]', re: /\[object Object\]/ },
];

async function waitForHealth() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return;
    } catch {
      /* wait */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Servidor local não respondeu em /health.');
}

async function assertClean(page, name) {
  const text = await page.evaluate(() => document.body.innerText);
  for (const bad of FORBIDDEN) {
    if (bad.re.test(text)) {
      throw new Error(`Texto proibido "${bad.label}" detectado em "${name}".`);
    }
  }
}

async function main() {
  if (!SEED_EMAIL || !SEED_PASSWORD) {
    throw new Error('Defina SEED_EMAIL e SEED_PASSWORD (conta criada pelo npm run seed).');
  }
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(join(process.cwd(), 'public/assets'), { recursive: true });
  execFileSync('npm', ['run', 'db:migrate:local'], { stdio: 'pipe' });
  execFileSync('npm', ['run', 'seed'], { stdio: 'pipe' });

  const server = spawn('npx', ['wrangler', 'dev', '--port', '8788'], {
    stdio: 'pipe',
    detached: true,
  });

  try {
    await waitForHealth();
    const browser = await chromium.launch();
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', SEED_EMAIL);
    await page.fill('#senha', SEED_PASSWORD);
    await page.click('#btn-login');
    await page.waitForURL('**/dashboard');

    const shoot = async (url, filename, fullPage = false) => {
      await page.goto(`${BASE_URL}${url}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(450);
      await assertClean(page, filename);
      await page.screenshot({ path: join(OUT_DIR, filename), fullPage });
      process.stdout.write(`Screenshot: docs/screenshots/${filename}\n`);
    };

    const telas = [
      ['/', '01-landing.png'],
      ['/dashboard', '02-dashboard.png'],
      ['/checkout', '03-checkout.png'],
      ['/planos', '04-planos.png'],
      ['/faturas', '05-faturas.png'],
      ['/reembolso', '06-reembolso.png'],
      ['/conciliacao', '07-conciliacao.png'],
      ['/webhooks', '08-webhooks.png'],
      ['/configuracoes', '09-configuracoes.png'],
    ];

    for (const [url, file] of telas) {
      await shoot(url, file);
    }

    // Mobile 390x844 das principais telas
    await page.setViewportSize({ width: 390, height: 844 });
    await shoot('/', 'mobile-landing.png');
    await shoot('/dashboard', 'mobile-dashboard.png');
    await shoot('/checkout', 'mobile-checkout.png');

    // OG 1280x640
    await page.setViewportSize({ width: 1280, height: 640 });
    await shoot('/', 'og.png');
    copyFileSync(join(OUT_DIR, 'og.png'), join(process.cwd(), 'public/assets/og.png'));

    await browser.close();
  } finally {
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {
        server.kill('SIGKILL');
      }
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
