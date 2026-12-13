import { type Page, expect, test } from '@playwright/test';
import { assinarStripe } from '../support/assinaturas';
import { E2E } from '../support/e2e-config';

const CONTROLE = `http://127.0.0.1:${E2E.controle}`;
const PAGES = [
  '/dashboard',
  '/checkout',
  '/planos',
  '/faturas',
  '/reembolso',
  '/conciliacao',
  '/webhooks',
  '/configuracoes',
];

async function entrar(page: Page, email: string = E2E.seedEmail, senha: string = E2E.seedSenha) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.fill('#email', email);
  await page.fill('#senha', senha);
  await page.click('#btn-login');
  await page.waitForURL('**/dashboard');
}

async function preencherCliente(page: Page) {
  await page.fill('#cli-nome', 'Maria Souza');
  await page.fill('#cli-email', 'maria@cliente.test');
}

test.describe('acesso', () => {
  test('páginas internas redirecionam para o login sem sessão e a página Estados não existe', async ({
    request,
    page,
  }) => {
    for (const caminho of PAGES) {
      const res = await request.get(caminho, { maxRedirects: 0 });
      expect(res.status(), caminho).toBe(302);
      expect(res.headers().location).toBe('/login');
    }
    expect((await request.get('/estados')).status()).toBe(404);
    await page.goto('/login');
    await expect(page.locator('body')).not.toContainText(/demo|modo teste|pagro-demo/i);
  });

  test('login com a conta do seed, e-mail ou senha errados são recusados', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#email', E2E.seedEmail);
    await page.fill('#senha', 'senha-errada-123');
    await page.click('#btn-login');
    await expect(page.locator('#auth-err')).toBeVisible();
    await entrar(page);
  });

  test('cadastro de novo lojista', async ({ page }) => {
    await page.goto('/cadastro', { waitUntil: 'networkidle' });
    await page.fill('#nome-loja', 'Cafeteria Teste');
    await page.fill('#email', `loja_${Date.now()}@pagro.test`);
    await page.fill('#senha', 'senha-forte-123');
    await page.click('#btn-cadastro');
    await page.waitForURL('**/dashboard');
    await expect(page.locator('.brand-sub')).toContainText('Cafeteria Teste');
  });
});

test.describe('layout', () => {
  test('landing e páginas internas carregam sem erros nem overflow em 1440 e 390; 404 correto', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await entrar(page);

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      for (const path of ['/', ...PAGES]) {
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

    const res404 = await page.goto('/pagina-inexistente', { waitUntil: 'networkidle' });
    expect(res404?.status()).toBe(404);
    await expect(page.locator('.stamp')).toContainText('Não encontrada');
  });

  test('landing bobina: troca método para pendente, webhook assinado carimba PAGO e Esc fecha popover devolvendo foco', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('.fita-cta')).toHaveAttribute('href', '/cadastro');
    await expect(page.locator('#demo-stamp')).toContainText('Pago');

    await page.click('[data-demo-method="boleto"]');
    await expect(page.locator('#demo-line')).toHaveAttribute('data-state', 'pendente');
    await expect(page.locator('#demo-stamp')).toContainText('Pendente');
    await expect(page.locator('#demo-wh-route')).toContainText('/webhooks/mercadopago');

    await page.click('#demo-wh-trigger');
    await expect(page.locator('#demo-line')).toHaveAttribute('data-state', 'pago');
    await expect(page.locator('#demo-stamp')).toContainText('Pago');

    await page.click('[data-demo-method="cartao"]');
    await expect(page.locator('#demo-line')).toHaveAttribute('data-state', 'pendente');
    await expect(page.locator('#demo-wh-route')).toContainText('/webhooks/stripe');

    const infoBtn = page.locator('#info-stack > button');
    await infoBtn.click();
    await expect(page.locator('#info-stack .pop')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#info-stack .pop')).toBeHidden();
    await expect(infoBtn).toBeFocused();
  });
});

test.describe('pagamentos com provedores de teste', () => {
  test.beforeEach(async ({ page }) => {
    await entrar(page);
  });

  test('Pix: gera o QR, só confirma depois que o Mercado Pago aprova e o webhook/consulta chega', async ({
    page,
    request,
  }) => {
    await page.goto('/checkout?produto=produto-avulso', { waitUntil: 'networkidle' });
    await page.click('.pay-tab[data-tab="pix"]');
    await preencherCliente(page);
    await page.click('#btn-pagar');
    await expect(page.locator('#pix-copia')).not.toBeEmpty();
    await expect(page.locator('#qr-box svg')).toBeVisible();
    await expect(page.locator('#pix-ok')).toBeHidden();

    const pagamentos = (await (await request.get(`${CONTROLE}/mp/pagamentos`)).json()) as Array<{
      id: number;
      status: string;
    }>;
    const ultimo = pagamentos.at(-1);
    expect(ultimo?.status).toBe('pending');
    await request.post(`${CONTROLE}/mp/aprovar?id=${ultimo?.id}`);
    await expect(page.locator('#pix-ok')).toBeVisible({ timeout: 15_000 });
  });

  test('boleto exige CPF e endereço e mostra a linha digitável do provedor', async ({ page }) => {
    await page.goto('/checkout?produto=produto-avulso', { waitUntil: 'networkidle' });
    await page.click('.pay-tab[data-tab="boleto"]');
    await preencherCliente(page);
    await page.click('#btn-pagar');
    await expect(page.locator('#f-cpf')).toHaveClass(/invalid/);

    await page.fill('#cli-cpf', '529.982.247-25');
    await page.fill('#cli-cep', '01310-100');
    await page.fill('#cli-rua', 'Av. Paulista');
    await page.fill('#cli-numero', '1000');
    await page.fill('#cli-bairro', 'Bela Vista');
    await page.fill('#cli-cidade', 'São Paulo');
    await page.fill('#cli-uf', 'SP');
    await page.click('#btn-pagar');
    await expect(page.locator('#linha-digitavel')).not.toBeEmpty();
  });

  test('cartão 3×: redireciona ao checkout hospedado e a fatura só vira paga com webhook assinado da Stripe', async ({
    page,
    request,
  }) => {
    await page.route('https://checkout.stripe.test/**', (rota) =>
      rota.fulfill({ contentType: 'text/html', body: '<h1>Checkout hospedado</h1>' }),
    );
    await page.goto('/checkout?produto=produto-avulso', { waitUntil: 'networkidle' });
    await preencherCliente(page);
    await page.locator('.field:has(#parcelas) .ui-select-btn').click();
    await page.getByRole('option', { name: /^3×/ }).click();
    await page.click('#btn-pagar');
    await page.waitForURL('https://checkout.stripe.test/**');

    const sessoes = (await (await request.get(`${CONTROLE}/stripe/sessoes`)).json()) as Array<{
      id: string;
      metadata: Record<string, string>;
    }>;
    const sessao = sessoes.at(-1);
    expect(sessao?.metadata.parcela).toBeTruthy();

    const corpo = JSON.stringify({
      id: `evt_e2e_${Date.now()}`,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: sessao?.id,
          mode: 'payment',
          payment_status: 'paid',
          payment_intent: 'pi_e2e',
          metadata: sessao?.metadata,
        },
      },
    });
    const semAssinatura = await request.post('/webhooks/stripe', {
      data: corpo,
      headers: { 'content-type': 'application/json' },
    });
    expect(semAssinatura.status()).toBe(400);
    const valido = await request.post('/webhooks/stripe', {
      data: corpo,
      headers: {
        'content-type': 'application/json',
        'stripe-signature': assinarStripe(corpo, E2E.stripeWebhook),
      },
    });
    expect(valido.status()).toBe(200);

    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await expect(page.locator('#faturas-body tr').first()).toContainText(/parcial/i);
  });

  test('nome do cliente e motivo com HTML aparecem como texto, sem virar elemento', async ({
    page,
    request,
  }) => {
    const nome = 'Eva <img src=x data-xss="nome">';
    const motivo = '<b data-xss="motivo">"duplicado"</b>';
    const injetados = page.locator('[data-xss]');

    await page.goto('/checkout?produto=produto-avulso', { waitUntil: 'networkidle' });
    await page.click('.pay-tab[data-tab="pix"]');
    await preencherCliente(page);
    await page.fill('#cli-nome', nome);
    await page.click('#btn-pagar');
    await expect(page.locator('#pix-copia')).not.toBeEmpty();
    const pagamentos = (await (await request.get(`${CONTROLE}/mp/pagamentos`)).json()) as Array<{
      id: number;
    }>;
    await request.post(`${CONTROLE}/mp/aprovar?id=${pagamentos.at(-1)?.id}`);
    await expect(page.locator('#pix-ok')).toBeVisible({ timeout: 15_000 });

    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await page.locator('#faturas-body tr', { hasText: nome }).first().click();
    await expect(page.locator('#drawer-receipt')).toContainText(nome);
    await expect(injetados).toHaveCount(0);

    await page.goto('/reembolso', { waitUntil: 'networkidle' });
    const fatura = await page
      .locator('.field:has(#sel-fatura) [role="option"]', { hasText: nome })
      .first()
      .getAttribute('data-value');
    await page.locator('.field:has(#sel-fatura) .ui-select-btn').click();
    await page.locator(`.ui-select-list [data-value="${fatura}"]`).click();
    await page.locator('.field:has(#sel-motivo) .ui-select-btn').click();
    await page.getByRole('option', { name: 'Outro', exact: true }).click();
    await page.fill('#txt-outro', motivo);
    await page.click('#form-reembolso [type="submit"]');
    await expect(page.locator('#mcr-resumo')).toContainText(nome);
    await expect(page.locator('#mcr-resumo')).toContainText(motivo);
    await expect(injetados).toHaveCount(0);

    await page.click('#btn-confirmar-reemb');
    await expect(page.locator('#hist-body tr').first()).toContainText(motivo);
    await expect(page.locator('#hist-body tr').first()).toContainText(nome);
    await expect(injetados).toHaveCount(0);
  });

  test('webhooks: lista eventos recebidos e a configuração mostra integrações sem expor segredos', async ({
    page,
  }) => {
    await page.goto('/webhooks', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText('checkout.session.completed');
    await page.goto('/configuracoes', { waitUntil: 'networkidle' });
    const html = await page.content();
    expect(html).not.toContain(E2E.stripeWebhook);
    expect(html).not.toContain('sk_test_e2e_descartavel');
  });
});

test.describe('recuperação de senha por e-mail', () => {
  test('o link chega por SMTP, redefine a senha e a nova senha entra', async ({
    page,
    request,
  }) => {
    const email = `recuperar_${Date.now()}@pagro.test`;
    await page.goto('/cadastro', { waitUntil: 'networkidle' });
    await page.fill('#nome-loja', 'Loja Recuperar');
    await page.fill('#email', email);
    await page.fill('#senha', 'senha-original-1');
    await page.click('#btn-cadastro');
    await page.waitForURL('**/dashboard');
    await page.context().clearCookies();

    await page.goto('/recuperar', { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.click('button[type="submit"]');
    await expect(page.locator('#auth-ok')).toBeVisible();
    await expect(page.locator('#auth-ok')).not.toContainText('token');

    const emails = (await (await request.get(`${CONTROLE}/emails`)).json()) as Array<{
      para: string;
      texto: string;
    }>;
    const link = /https?:\/\/\S+\/redefinir\?token=[0-9a-f]+/.exec(
      emails.filter((e) => e.para === email).at(-1)?.texto ?? '',
    )?.[0];
    expect(link).toBeTruthy();

    await page.goto(
      new URL(new URL(link ?? '').pathname + new URL(link ?? '').search, E2E.appUrl).toString(),
      { waitUntil: 'networkidle' },
    );
    await page.fill('#senha', 'senha-nova-segura-2');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/login');
    await entrar(page, email, 'senha-nova-segura-2');
  });
});

test.describe('fluxos clean UX', () => {
  test('estado vazio exibe checklist de ativação com CTA, sem painéis vazios e sem banner quando provedor está configurado', async ({
    page,
  }) => {
    await page.goto('/cadastro', { waitUntil: 'networkidle' });
    await page.fill('#nome-loja', 'Loja Checklist');
    await page.fill('#email', `check_${Date.now()}@pagro.test`);
    await page.fill('#senha', 'senha-forte-123');
    await page.click('#btn-cadastro');
    await page.waitForURL('**/dashboard');

    await expect(page.locator('#checklist-ativacao')).toBeVisible();
    await expect(page.locator('#cta-nova-cobranca')).toHaveText('Nova cobrança');
    await expect(page.locator('#chart')).toHaveCount(0);
    await expect(page.locator('[data-banner="sem-provedor"]')).toHaveCount(0);

    // menu secundário "…"
    await page.locator('.topbar .ui-menu-btn').click();
    await expect(page.locator('.topbar .ui-menu-list')).toBeVisible();
    await expect(page.locator('.topbar .ui-menu-list')).toContainText('Ver faturas');
    await page.keyboard.press('Escape');
    await expect(page.locator('.topbar .ui-menu-list')).toBeHidden();

    // planos: criar produto via modal, sem tabela vazia de assinantes
    await page.goto('/planos', { waitUntil: 'networkidle' });
    await expect(page.locator('#assinantes-body')).toHaveCount(0);
    await page.click('#btn-novo-produto');
    await expect(page.locator('#modal-produto')).toHaveClass(/open/);
    await page.fill('#pr-nome', 'Consultoria avulsa');
    await page.fill('#pr-preco', '99.90');
    await page.fill('#pr-desc', 'Sessão de 1 hora');
    await page.click('#form-produto button[type="submit"]');
    await expect(page.locator('#planos-grid')).toContainText('Consultoria avulsa');

    // faturas, reembolso e webhooks vazios não renderizam painéis vazios
    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await expect(page.locator('#faturas-vazio')).toBeVisible();
    await expect(page.locator('#fechamento')).toHaveCount(0);

    await page.goto('/reembolso', { waitUntil: 'networkidle' });
    await expect(page.locator('#reembolso-vazio')).toBeVisible();
    await expect(page.locator('#form-reembolso')).toHaveCount(0);

    await page.goto('/webhooks', { waitUntil: 'networkidle' });
    await expect(page.locator('#wh-vazio')).toBeVisible();
    await expect(page.locator('#wh-detail')).toHaveCount(0);
    await page.click('#btn-ver-endpoints');
    await expect(page.locator('#modal-endpoints')).toHaveClass(/open/);
  });

  test('faturas e webhooks: filtro por busca, combobox próprio, chip removível e drawer sob demanda', async ({
    page,
  }) => {
    await entrar(page);
    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await expect(page.locator('#faturas-busca')).toBeVisible();
    await page.locator('.toolbar-select:has(#faturas-status) .ui-select-btn').click();
    await page.locator('.toolbar-select:has(#faturas-status) [data-value="paga"]').click();
    await expect(page.locator('#faturas-filtros .filter-chip')).toContainText('Pagas');
    await page.locator('#faturas-filtros .filter-chip button').click();
    await expect(page.locator('#faturas-filtros .filter-chip')).toHaveCount(0);

    // menu "…" abre modal de fechamento do mês
    await page.locator('.topbar .ui-menu-btn').click();
    await page.click('#btn-ver-fechamento');
    await expect(page.locator('#modal-fechamento')).toHaveClass(/open/);
    await page.keyboard.press('Escape');

    // webhooks: clicar na linha abre payload JSON no drawer sob demanda
    await page.goto('/webhooks', { waitUntil: 'networkidle' });
    await expect(page.locator('#wh-detail')).toHaveCount(0);
    await page.locator('#wh-body tr.wh-row').first().click();
    await expect(page.locator('#drawer-recibo')).toHaveClass(/open/);
    await expect(page.locator('#det-json')).toContainText('checkout.session.completed');
  });

  test('onda B2: zero selects nativos, drawer de extrato, popover de prazos, chip clicável e voz neutra', async ({
    page,
  }) => {
    await entrar(page);

    // dashboard: líquido no mês em linha discreta e resumo do extrato em drawer sob demanda
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await expect(page.locator('#resumo-mes-linha')).toBeVisible();
    await expect(page.locator('#saldo-liq')).toHaveCount(0);
    await page.click('#btn-resumo-extrato');
    await expect(page.locator('#drawer-recibo')).toHaveClass(/open/);
    await expect(page.locator('#saldo-liq')).toBeVisible();
    await page.keyboard.press('Escape');

    // faturas: sem topbarSub com contagens duplicadas e combobox próprio sem <select>
    await page.goto('/faturas', { waitUntil: 'networkidle' });
    await expect(page.locator('#page-sub')).toHaveCount(0);
    await expect(page.locator('#faturas-total')).toBeVisible();
    await expect(page.locator('select')).toHaveCount(0);
    await expect(
      page.locator('.toolbar-select:has(#faturas-status) [role="combobox"]'),
    ).toBeVisible();

    // checkout: voz neutra na aba Pix e combobox próprio de parcelas
    await page.goto('/checkout?produto=produto-avulso', { waitUntil: 'networkidle' });
    await expect(page.locator('select')).toHaveCount(0);
    await expect(page.locator('.field:has(#parcelas) [role="combobox"]')).toBeVisible();
    await page.click('.pay-tab[data-tab="pix"]');
    await expect(page.locator('#panel-pix')).toContainText('recebimento na hora');
    await expect(page.locator('#panel-pix')).not.toContainText(/\beu\b/i);

    // conciliação: popover ⓘ no título, sem card Prazos de liberação, chip clicável de divergência
    await page.goto('/conciliacao', { waitUntil: 'networkidle' });
    await expect(page.locator('h3', { hasText: 'Prazos de liberação' })).toHaveCount(0);
    await page.locator('#info-prazos > button').click();
    await expect(page.locator('#info-prazos .pop')).toBeVisible();
    await expect(page.locator('#info-prazos .pop')).toContainText('D+2 (2 dias úteis)');
    await page.keyboard.press('Escape');
    await expect(page.locator('#info-prazos .pop')).toBeHidden();

    // sincroniza extrato nos fakes para exercitar linha discreta + chip clicável + combobox
    await page.click('#btn-sincronizar');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#k-sistema')).toBeVisible();
    await expect(page.locator('#k-extrato')).toBeVisible();
    await expect(page.locator('select')).toHaveCount(0);
    const chipDiv = page.locator('#kpi-filtrar-diverge');
    await expect(chipDiv).toHaveAttribute('aria-pressed', 'false');
    await chipDiv.click();
    await expect(chipDiv).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#conc-filtros .filter-chip')).toContainText('Divergem');
    await chipDiv.click();
    await expect(chipDiv).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#conc-filtros .filter-chip')).toHaveCount(0);

    // webhooks, planos e reembolso sem <select> nativo
    for (const rota of ['/webhooks', '/planos', '/reembolso']) {
      await page.goto(rota, { waitUntil: 'networkidle' });
      await expect(page.locator('select'), `Sem <select> nativo em ${rota}`).toHaveCount(0);
    }
  });
});
