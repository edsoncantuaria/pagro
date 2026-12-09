import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createId, resolveLojista } from '../auth';
import { registrarEvento } from '../billing/audit';
import { ProductionGuardError, enforceTestGuard } from '../billing/guard';
import { calcularProRataCentavos, formatBrlCentavos } from '../billing/money';
import { getPaymentProvider } from '../billing/provider';
import { getDb } from '../db/client';
import { assinaturas, lojistas } from '../db/schema';
import type { Env, TaxasConfig } from '../types';

export const planosConfigRoutes = new Hono<{ Bindings: Env }>();

planosConfigRoutes.post('/api/planos/assinar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await enforceTestGuard(
      db,
      c.env,
      loj.id,
      'esta assinatura',
      typeof body.clientMode === 'string' ? body.clientMode : 'teste',
    );
  } catch (err) {
    if (err instanceof ProductionGuardError) {
      return c.json({ ok: false, guardBlocked: true, erro: err.message }, 403);
    }
    throw err;
  }

  const provider = getPaymentProvider(c.env);
  const sub = await provider.criarAssinatura({
    planoNome: 'Clube Aurora',
    clienteNome: String(body.clienteNome ?? 'Novo assinante demo'),
    precoCentavos: 4900,
  });

  await db.insert(assinaturas).values({
    id: createId('sub'),
    lojistaId: loj.id,
    planoId: 'clube',
    clienteRef: `cus_${createId('c').slice(-4)}`,
    clienteNome: String(body.clienteNome ?? 'Novo assinante demo'),
    desdeLabel: 'dez/2026',
    proximoCiclo: '09/jan/2027',
    precoCentavos: 4900,
    status: 'ativa',
    criadoEm: new Date().toISOString(),
  });

  return c.json({
    ok: true,
    assinaturaRef: sub.assinaturaRef,
    mensagem: 'Assinatura criada em modo teste — bem-vindo ao Clube Aurora.',
  });
});

planosConfigRoutes.post('/api/planos/trocar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await enforceTestGuard(
      db,
      c.env,
      loj.id,
      'a troca de plano',
      typeof body.clientMode === 'string' ? body.clientMode : 'teste',
    );
  } catch (err) {
    if (err instanceof ProductionGuardError) {
      return c.json({ ok: false, guardBlocked: true, erro: err.message }, 403);
    }
    throw err;
  }

  const proRata = calcularProRataCentavos(4900, 19900, 21.8, 31);
  await db
    .update(lojistas)
    .set({ planoId: 'empresarial', assinaturaStatus: 'ativa' })
    .where(eq(lojistas.id, loj.id));

  await registrarEvento(db, {
    lojistaId: loj.id,
    tipo: 'assinatura',
    acao: 'Plano trocado para Empresarial',
    alvo: `Pró-rata ${formatBrlCentavos(proRata)}`,
  });

  return c.json({
    ok: true,
    planoId: 'empresarial',
    proRataCentavos: proRata,
    mensagem: `Plano trocado para Empresarial (demonstração). Pró-rata de ${formatBrlCentavos(proRata)} registrado.`,
  });
});

planosConfigRoutes.post('/api/planos/cancelar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  await db
    .update(lojistas)
    .set({ assinaturaStatus: 'cancelada_fim_ciclo' })
    .where(eq(lojistas.id, loj.id));

  await registrarEvento(db, {
    lojistaId: loj.id,
    tipo: 'assinatura',
    acao: 'Cancelamento agendado no fim do ciclo',
    alvo: '31/dez/2026',
  });

  return c.json({
    ok: true,
    mensagem: 'Assinatura cancelada no fim do ciclo — 31/dez/2026. Dá para reativar.',
  });
});

planosConfigRoutes.post('/api/assinaturas/:id/acao', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const id = c.req.param('id');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const acao = String(body.acao ?? '');

  const rows = await db
    .select()
    .from(assinaturas)
    .where(and(eq(assinaturas.id, id), eq(assinaturas.lojistaId, loj.id)))
    .limit(1);
  const sub = rows[0];
  if (!sub) return c.json({ ok: false, erro: 'Assinatura não encontrada.' }, 404);

  let novoStatus = sub.status;
  let mensagem = '';
  if (acao === 'pausar') {
    novoStatus = 'pausada';
    mensagem = `Assinatura de ${sub.clienteNome} pausada por 30 dias (demonstração).`;
  } else if (acao === 'retentar') {
    novoStatus = 'ativa';
    mensagem = `Nova tentativa de cobrança agendada para ${sub.clienteNome}.`;
  } else if (acao === 'reativar') {
    novoStatus = 'ativa';
    mensagem = `Assinatura de ${sub.clienteNome} reativada — próxima cobrança em 01/jan/2027.`;
  } else {
    return c.json({ ok: false, erro: 'Ação inválida.' }, 400);
  }

  await db
    .update(assinaturas)
    .set({ status: novoStatus, precoCentavos: novoStatus === 'ativa' ? 4900 : sub.precoCentavos })
    .where(and(eq(assinaturas.id, id), eq(assinaturas.lojistaId, loj.id)));

  return c.json({ ok: true, status: novoStatus, mensagem });
});

planosConfigRoutes.post('/api/configuracoes/taxas', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const cartaoPct = Number(body.cartaoPct);
  const cartaoFixaCentavos = Math.round(Number(body.cartaoFixaCentavos));
  const pixPct = Number(body.pixPct);
  const boletoPct = Number(body.boletoPct);
  const descontoPixPct = Number(body.descontoPixPct);

  if (
    !Number.isFinite(cartaoPct) ||
    cartaoPct < 0 ||
    !Number.isFinite(cartaoFixaCentavos) ||
    cartaoFixaCentavos < 0 ||
    !Number.isFinite(pixPct) ||
    pixPct < 0 ||
    !Number.isFinite(boletoPct) ||
    boletoPct < 0 ||
    !Number.isFinite(descontoPixPct) ||
    descontoPixPct < 0 ||
    descontoPixPct > 50
  ) {
    return c.json({ ok: false, erro: 'Valores de taxa inválidos.' }, 400);
  }

  const novasTaxas: TaxasConfig = {
    cartaoPct,
    cartaoFixaCentavos,
    pixPct,
    boletoPct,
    descontoPixPct,
  };
  await db
    .update(lojistas)
    .set({ taxasJson: JSON.stringify(novasTaxas) })
    .where(eq(lojistas.id, loj.id));

  return c.json({ ok: true, taxas: novasTaxas, mensagem: 'Configurações de taxas salvas.' });
});

planosConfigRoutes.post('/api/configuracoes/chaves/rotacionar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const keyId = body.id;
  const atualizadas = loj.chaves.map((k) => {
    if (k.id !== keyId) return k;
    const ver = k.ver + 1;
    const suf = String(ver).padStart(4, '0');
    const full =
      k.id === 'mp-token'
        ? `TEST-exemplo-fita-${suf}-demo`
        : k.id === 'stripe-pk'
          ? `pk_test_exemplo_fita_${suf}_demo`
          : `sk_test_exemplo_fita_${suf}_demo`;
    return { ...k, ver, full };
  });

  await db
    .update(lojistas)
    .set({ chavesJson: JSON.stringify(atualizadas) })
    .where(eq(lojistas.id, loj.id));

  return c.json({ ok: true, chaves: atualizadas, mensagem: 'Nova chave de exemplo gerada.' });
});
