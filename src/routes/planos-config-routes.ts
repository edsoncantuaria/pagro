import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createId, resolveLojista } from '../auth';
import { lerCliente } from '../billing/cliente';
import {
  type AcaoAssinatura,
  criarAssinatura,
  executarAcaoAssinatura,
} from '../billing/subscription-service';
import { origemPublica } from '../config';
import { getDb } from '../db/client';
import { lojistas, produtos } from '../db/schema';
import { RequestError } from '../errors';
import type { TaxasConfig, AppEnv } from '../types';

export const planosConfigRoutes = new Hono<AppEnv>();

const ACOES: AcaoAssinatura[] = ['pausar', 'retentar', 'reativar', 'cancelar'];
const MENSAGENS: Record<AcaoAssinatura, (nome: string) => string> = {
  pausar: (nome) => `Cobrança de ${nome} pausada na Stripe.`,
  retentar: (nome) => `Nova tentativa de cobrança enviada para ${nome}.`,
  reativar: (nome) => `Assinatura de ${nome} reativada.`,
  cancelar: (nome) => `Assinatura de ${nome} cancelada no fim do ciclo.`,
};

function slugificar(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

planosConfigRoutes.post('/api/produtos', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const nome = String(body.nome ?? '').trim();
  const descricao = String(body.descricao ?? '').trim();
  const precoCentavos = Math.round(Number(body.precoCentavos));
  const recorrente = body.ciclo === 'mês';
  const imagem = typeof body.imagem === 'string' && body.imagem ? body.imagem : null;
  if (
    imagem &&
    (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(imagem) ||
      imagem.length > 220_000)
  ) {
    throw new RequestError('Foto do produto inválida ou maior que o limite.', 'imagem');
  }
  if (nome.length < 2 || nome.length > 80) {
    throw new RequestError('Informe o nome do produto (2 a 80 caracteres).', 'nome');
  }
  if (!Number.isInteger(precoCentavos) || precoCentavos < 50) {
    throw new RequestError('O preço mínimo é R$ 0,50.', 'preco');
  }

  const base = slugificar(nome) || 'produto';
  const existentes = await db
    .select({ slug: produtos.slug })
    .from(produtos)
    .where(eq(produtos.lojistaId, loj.id));
  const usados = new Set(existentes.map((p) => p.slug));
  let slug = base;
  for (let i = 2; usados.has(slug); i += 1) slug = `${base}-${i}`;

  const id = createId('prd');
  await db.insert(produtos).values({
    id,
    lojistaId: loj.id,
    slug,
    nome,
    descricao: descricao.slice(0, 200),
    precoCentavos,
    ciclo: recorrente ? 'mês' : 'único',
    assinantesQtd: 0,
    destaque: 0,
    imagem,
    criadoEm: new Date().toISOString(),
  });
  return c.json({ ok: true, id, slug, mensagem: `Produto "${nome}" cadastrado.` }, 201);
});

planosConfigRoutes.post('/api/planos/assinar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const res = await criarAssinatura(db, c.env, loj, {
    produtoId: String(body.produtoId ?? ''),
    cliente: lerCliente(body, 'cartao'),
    origem: origemPublica(c.env, c.req.url),
  });
  return c.json({
    ok: true,
    assinaturaId: res.assinaturaId,
    redirectUrl: res.redirectUrl,
    mensagem: 'Abrindo o checkout seguro da Stripe para confirmar a assinatura.',
  });
});

planosConfigRoutes.post('/api/assinaturas/:id/acao', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const acao = ACOES.find((a) => a === body.acao);
  if (!acao) return c.json({ ok: false, erro: 'Ação inválida.' }, 400);

  const res = await executarAcaoAssinatura(db, c.env, loj, c.req.param('id'), acao);
  return c.json({ ok: true, status: res.status, mensagem: MENSAGENS[acao](res.clienteNome) });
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

  const invalido = [cartaoPct, cartaoFixaCentavos, pixPct, boletoPct, descontoPixPct].some(
    (v) => !Number.isFinite(v) || v < 0,
  );
  if (invalido || descontoPixPct > 50) {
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
