import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:8788';
const FRAMES_DIR = join(process.cwd(), '.gif-frames');
const OUT_GIF = join(process.cwd(), 'docs/assets/preview.gif');

async function waitForHealth() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${BASE_URL}/health`);
      if (r.ok) return;
    } catch {
      /* wait */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Servidor local não respondeu em /health.');
}

async function main() {
  mkdirSync(join(process.cwd(), 'docs/assets'), { recursive: true });
  rmSync(FRAMES_DIR, { recursive: true, force: true });
  mkdirSync(FRAMES_DIR, { recursive: true });
  execFileSync('npm', ['run', 'db:migrate:local'], { stdio: 'pipe' });
  execFileSync('npm', ['run', 'seed'], { stdio: 'pipe' });

  const server = spawn('npx', ['wrangler', 'dev', '--port', '8788'], {
    stdio: 'pipe',
    detached: true,
  });

  let frame = 0;
  try {
    await waitForHealth();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });

    const snap = async (repeat = 2) => {
      for (let i = 0; i < repeat; i += 1) {
        frame += 1;
        await page.screenshot({
          path: join(FRAMES_DIR, `frame_${String(frame).padStart(3, '0')}.png`),
        });
      }
    };

    // 1. Landing hero
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await snap(3);

    // 2. Dashboard
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await snap(3);

    // 3. Checkout -> aprova cartão e imprime a fita
    await page.goto(`${BASE_URL}/checkout`, { waitUntil: 'networkidle' });
    await snap(2);
    await page.click('#btn-pagar');
    await page.waitForSelector('#receipt[data-state="impresso"]');
    await page.waitForTimeout(650);
    await snap(4);

    // 4. Faturas
    await page.goto(`${BASE_URL}/faturas`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await snap(2);

    // 5. Conciliação -> resolve divergência R$ 140 -> 100%
    await page.goto(`${BASE_URL}/conciliacao`, { waitUntil: 'networkidle' });
    await snap(2);
    await page.click('[data-resolver-id="ext_mp_boleto"]');
    await page.waitForSelector('#modal-resolver.open');
    await snap(2);
    await page.click('#btn-confirmar-resolver');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(350);
    await snap(3);

    // 6. Webhooks
    await page.goto(`${BASE_URL}/webhooks`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);
    await snap(2);

    await browser.close();

    const palette = join(FRAMES_DIR, 'palette.png');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-framerate',
        '2.5',
        '-i',
        join(FRAMES_DIR, 'frame_%03d.png'),
        '-vf',
        'scale=760:-1:flags=lanczos,palettegen=stats_mode=diff',
        palette,
      ],
      { stdio: 'pipe' },
    );
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-framerate',
        '2.5',
        '-i',
        join(FRAMES_DIR, 'frame_%03d.png'),
        '-i',
        palette,
        '-lavfi',
        'scale=760:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3',
        '-loop',
        '0',
        OUT_GIF,
      ],
      { stdio: 'pipe' },
    );

    const sizeKb = Math.round(statSync(OUT_GIF).size / 1024);
    process.stdout.write(`GIF gerado: docs/assets/preview.gif (${sizeKb} KB, ${frame} quadros)\n`);
  } finally {
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {
        server.kill('SIGKILL');
      }
    }
    rmSync(FRAMES_DIR, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
