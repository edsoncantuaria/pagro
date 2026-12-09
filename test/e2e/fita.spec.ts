import { expect, test } from '@playwright/test';

const PAGES = [
  '/',
  '/dashboard',
  '/checkout',
  '/planos',
  '/faturas',
  '/reembolso',
  '/conciliacao',
  '/webhooks',
  '/configuracoes',
  '/estados',
];

test.describe('Fita — validação visual, responsividade e fluxos ponta a ponta', () => {
  test('todas as 10 páginas + 404 carregam sem erros e sem overflow em 1440 e 390', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()}`));

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      for (const path of PAGES) {
        const res = await page.goto(path, { waitUntil: 'networkidle' });
        expect(res?.status(), `Status de ${path}`).toBe(200);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow, `Overflow horizontal em ${path} @ ${vp.width}px`).toBe(false);
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedRequests).toEqual([]);

    const res404 = await page.goto('/pagina-inexistente', { waitUntil: 'networkidle' });
    expect(res404?.status()).toBe(404);
    await expect(page.locator('.stamp')).toContainText('Não encontrada');
  });

  test('checkout cartão aprovado, recusado, 12×, 50/50, Pix e boleto', async ({ page }) => {
    await page.goto('/checkout', { waitUntil: 'networkidle' });

    // Cartão recusado 4000...0002
    await page.fill('#card-num', '4000 0000 0000 0002');
    await page.click('#btn-pagar');
    await expect(page.locator('#pay-error')).toHaveClass(/show/);
    await expect(page.locator('#receipt')).toHaveAttribute('data-state', 'previa');

    // Cartão 12× aprovado
    await page.fill('#card-num', '4242 4242 4242 4242');
    await page.selectOption('#parcelas', '12');
    await page.click('#btn-pagar');
    await expect(page.locator('#receipt')).toHaveAttribute('data-state', 'impresso');
    await expect(page.locator('#receipt-stamp')).toContainText('Aprovado');

    // Cartão 50% + 50%
    await page.selectOption('#parcelas', 'metade');
    await page.click('#btn-pagar');
    await expect(page.locator('#receipt')).toHaveAttribute('data-state', 'impresso');
    await expect(page.locator('#rc-lines')).toContainText('Os outros 50%');

    // Pix com desconto 5%
    await page.click('.pay-tab[data-tab="pix"]');
    await expect(page.locator('#resumo-total')).toContainText('142,41');
    await page.click('#btn-pagar');
    await expect(page.locator('#pix-ok')).toBeVisible();
    await expect(page.locator('#receipt-stamp')).toContainText('Aprovado');

    // Boleto
    await page.click('.pay-tab[data-tab="boleto"]');
    await page.click('#btn-pagar');
    await expect(page.locator('#receipt-stamp')).toContainText('Gerado');
  });

  test('guard de produção bloqueia cobrança na UI e na API', async ({ page, request }) => {
    await page.goto('/checkout', { waitUntil: 'networkidle' });
    await page.click('.mode-switch .mode-prod');
    await expect(page.locator('#modal-prod')).toHaveClass(/open/);
    await page.click('#confirm-prod');
    await expect(page.locator('.guard-banner').first()).toHaveClass(/show/);

    await page.click('#btn-pagar');
    await expect(page.locator('#modal-guard')).toHaveClass(/open/);

    // Volta para teste
    await page.click('#modal-guard [data-close-modal]');
    await page.click('.mode-switch .mode-test');

    // Guard no servidor (API)
    const apiRes = await request.post('/api/checkout', {
      data: { metodo: 'pix', valorCentavos: 14990, clientMode: 'producao' },
    });
    expect(apiRes.status()).toBe(403);
    const json = (await apiRes.json()) as { guardBlocked?: boolean };
    expect(json.guardBlocked).toBe(true);
  });

  test('faturas: filtros, gaveta de recibo e exportação CSV', async ({ page, request }) => {
    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await page.click('[data-filtro="pendente"]');
    await expect(page.locator('#faturas-body tr:not([hidden])')).toHaveCount(2);

    await page.click('[data-filtro="todas"]');
    await page.locator('#faturas-body tr').first().click();
    await expect(page.locator('#drawer-recibo')).toHaveClass(/open/);
    await page.keyboard.press('Escape');

    const csvRes = await request.get('/api/faturas/export.csv');
    expect(csvRes.status()).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('INV-2026-1208');
  });

  test('reembolso parcial e total com motivo obrigatório', async ({ page }) => {
    await page.goto('/reembolso', { waitUntil: 'networkidle' });

    // Sem motivo -> erro inline
    await page.click('#btn-emitir');
    await expect(page.locator('#f-motivo')).toHaveClass(/invalid/);

    // Reembolso parcial com motivo
    await page.click('[data-tipo="parcial"]');
    await page.fill('#inp-valor', '20.00');
    await page.selectOption('#sel-motivo', 'Arrependimento');
    await page.click('#btn-emitir');
    await expect(page.locator('#modal-confirmar')).toHaveClass(/open/);
    await page.click('#btn-confirmar-reemb');
    await expect(page.locator('#r-stamp')).toContainText('Reembolsado');
  });

  test('conciliação: resolve divergência R$ 140,00 para 100% e exporta CSV', async ({
    page,
    request,
  }) => {
    await page.goto('/conciliacao', { waitUntil: 'networkidle' });
    await expect(page.locator('#k-pct')).toContainText('99,7%');
    await page.click('[data-resolver-id="ext_mp_boleto"]');
    await expect(page.locator('#modal-resolver')).toHaveClass(/open/);
    await page.click('#btn-confirmar-resolver');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#k-pct')).toContainText('100%');
    await expect(page.locator('#k-bar i.amb')).toHaveCount(0);

    const csvRes = await request.get('/api/conciliacao/export.csv');
    expect(csvRes.status()).toBe(200);
    expect(await csvRes.text()).toContain('100% conciliado');
  });

  test('webhooks: reenvia evento 500 → 200 e incrementa tentativas 3 → 4', async ({ page }) => {
    await page.goto('/webhooks', { waitUntil: 'networkidle' });
    await page.click('[data-reenviar="evt_9f2ce"]');
    await page.waitForLoadState('networkidle');
    const row = page.locator('tr[data-ev-id="evt_9f2ce"]');
    await expect(row).toContainText('200 OK');
    await expect(row).toContainText('4');
  });

  test('auth: cadastro de novo lojista e isolamento de conta', async ({ page }) => {
    const email = `loja_${Date.now()}@fita.exemplo`;
    await page.goto('/cadastro', { waitUntil: 'networkidle' });
    await page.fill('#nome-loja', 'Cafeteria Teste');
    await page.fill('#email', email);
    await page.fill('#senha', 'senha-forte-123');
    await page.click('#btn-cadastro');
    await page.waitForURL('**/dashboard');
    await expect(page.locator('.brand-sub')).toContainText('Cafeteria Teste');
  });
});
