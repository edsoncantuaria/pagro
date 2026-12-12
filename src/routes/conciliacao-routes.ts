import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { resolveLojista } from '../auth';
import {
  calcularResumoConciliacao,
  gerarCsvConciliacao,
  montarCsv,
  resolverDivergencia,
} from '../conciliacao/service';
import { sincronizarExtratos } from '../conciliacao/sync';
import { getDb } from '../db/client';
import { extratos, vendas } from '../db/schema';
import type { AppEnv } from '../types';

export const conciliacaoRoutes = new Hono<AppEnv>();

conciliacaoRoutes.post('/api/conciliacao/:id/resolver', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const id = c.req.param('id');
  const body = (await c.req.json().catch(() => ({}))) as Record<string, string>;
  const motivo = String(body.motivo ?? '');

  const atualizado = await resolverDivergencia(db, loj.id, id, motivo);
  if (!atualizado) {
    return c.json({ ok: false, erro: 'Linha de extrato não encontrada.' }, 404);
  }

  const todas = await db.select().from(extratos).where(eq(extratos.lojistaId, loj.id));
  const resumo = calcularResumoConciliacao(todas);

  return c.json({
    ok: true,
    linha: atualizado,
    resumo,
    mensagem: `Divergência resolvida — conciliação em ${resumo.percentualTexto}.`,
  });
});

conciliacaoRoutes.post('/api/conciliacao/sincronizar', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.json({ ok: false, erro: 'Sessão inválida.' }, 401);

  const linhas = await sincronizarExtratos(db, c.env, loj);
  return c.json({
    ok: true,
    resumo: calcularResumoConciliacao(linhas),
    mensagem: 'Extratos sincronizados com os provedores.',
  });
});

conciliacaoRoutes.get('/api/conciliacao/export.csv', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.text('Não autorizado', 401);

  const linhas = await db.select().from(extratos).where(eq(extratos.lojistaId, loj.id));
  const csv = gerarCsvConciliacao(linhas);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="pagro-conciliacao.csv"',
    },
  });
});

conciliacaoRoutes.get('/api/conciliacao/extrato-contabil.csv', async (c) => {
  const db = getDb(c.env.DB);
  const loj = await resolveLojista(c, db);
  if (!loj) return c.text('Não autorizado', 401);

  const lista = await db.select().from(vendas).where(eq(vendas.lojistaId, loj.id));
  const linhas: string[][] = [
    [
      'id',
      'cliente',
      'item',
      'provedor',
      'metodo',
      'status',
      'bruto_brl',
      'taxa_brl',
      'liquido_brl',
      'data',
    ],
  ];
  for (const v of lista) {
    const liq = v.valorCentavos - v.taxaCentavos;
    linhas.push([
      v.id,
      v.clienteNome,
      v.itemNome,
      v.provider,
      v.metodoLabel,
      v.status,
      (v.valorCentavos / 100).toFixed(2).replace('.', ','),
      (v.taxaCentavos / 100).toFixed(2).replace('.', ','),
      (liq / 100).toFixed(2).replace('.', ','),
      v.horaLabel,
    ]);
  }
  const csv = montarCsv(linhas);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="pagro-extrato-contabil.csv"',
    },
  });
});
