import { execFileSync } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import defaultTaxas from '../config/taxas.json';
import { DEFAULT_CHAVES, DEMO_LOJISTA_ID, hashPassword } from '../src/auth';
import seedData from './seed-data.json';

function sqlStr(value: string | null): string {
  if (value === null) return 'NULL';
  return `'${value.replace(/'/g, "''")}'`;
}

async function main(): Promise<void> {
  if (process.env.APP_ENV === 'production') {
    process.stderr.write('Seed recusado em APP_ENV=production.\n');
    process.exit(1);
  }

  const now = '2026-12-09T14:32:00-03:00';
  const senhaHash = await hashPassword('fita-demo');

  const statements: string[] = [
    'DELETE FROM rate_limits;',
    'DELETE FROM eventos;',
    'DELETE FROM extratos;',
    'DELETE FROM webhook_events;',
    'DELETE FROM reembolsos;',
    'DELETE FROM assinaturas;',
    'DELETE FROM parcelas;',
    'DELETE FROM faturas;',
    'DELETE FROM vendas;',
    'DELETE FROM produtos;',
    'DELETE FROM tokens_reset;',
    'DELETE FROM sessoes;',
    'DELETE FROM lojistas;',
  ];

  statements.push(
    `INSERT INTO lojistas (id, nome_loja, email, senha_hash, plano_id, assinatura_status, proxima_cobranca, cartao_resumo, taxas_json, chaves_json, is_demo, criado_em) VALUES (${sqlStr(DEMO_LOJISTA_ID)}, 'Papelaria Aurora', 'aurora@demo.fita.app', ${sqlStr(senhaHash)}, 'pro', 'ativa', '01/jan/2027', 'cartão •••• 4242', ${sqlStr(JSON.stringify(defaultTaxas))}, ${sqlStr(JSON.stringify(DEFAULT_CHAVES))}, 1, ${sqlStr(now)});`,
  );

  for (const p of seedData.produtos) {
    statements.push(
      `INSERT INTO produtos (id, lojista_id, slug, nome, descricao, preco_centavos, ciclo, assinantes_qtd, destaque, criado_em) VALUES (${sqlStr(p.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(p.slug)}, ${sqlStr(p.nome)}, ${sqlStr(p.desc)}, ${p.preco}, ${sqlStr(p.ciclo)}, ${p.assinantes}, ${p.destaque}, ${sqlStr(now)});`,
    );
  }

  for (const v of seedData.vendas) {
    statements.push(
      `INSERT INTO vendas (id, lojista_id, produto_id, cliente_nome, item_nome, valor_centavos, taxa_centavos, metodo, metodo_label, status, parcelas, provider, provider_ref, hora_label, criado_em) VALUES (${sqlStr(v.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(v.prod)}, ${sqlStr(v.cliente)}, ${sqlStr(v.item)}, ${v.valor}, ${v.taxa}, ${sqlStr(v.metodo)}, ${sqlStr(v.label)}, ${sqlStr(v.status)}, ${v.parcelas}, ${sqlStr(v.prov)}, ${sqlStr(v.ref)}, ${sqlStr(v.hora)}, ${sqlStr(v.criado)});`,
    );
  }

  for (const f of seedData.faturas) {
    statements.push(
      `INSERT INTO faturas (id, lojista_id, numero, venda_id, cliente_nome, item_nome, metodo_label, valor_centavos, valor_reembolsado_centavos, status, vencimento, data_label, criado_em) VALUES (${sqlStr(f.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(f.num)}, ${sqlStr(f.venda)}, ${sqlStr(f.cliente)}, ${sqlStr(f.item)}, ${sqlStr(f.metodo)}, ${f.valor}, ${f.reemb}, ${sqlStr(f.status)}, ${sqlStr(f.venc)}, ${sqlStr(f.data)}, ${sqlStr(f.criado)});`,
    );
  }

  for (const a of seedData.assinaturas) {
    statements.push(
      `INSERT INTO assinaturas (id, lojista_id, plano_id, cliente_ref, cliente_nome, desde_label, proximo_ciclo, preco_centavos, status, criado_em) VALUES (${sqlStr(a.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, 'clube', ${sqlStr(a.ref)}, ${sqlStr(a.nome)}, ${sqlStr(a.desde)}, ${sqlStr(a.prox)}, ${a.preco}, ${sqlStr(a.status)}, ${sqlStr(now)});`,
    );
  }

  for (const r of seedData.reembolsos) {
    statements.push(
      `INSERT INTO reembolsos (id, lojista_id, fatura_id, fatura_numero, cliente_nome, metodo_label, valor_centavos, motivo, tipo, status, data_label, criado_em) VALUES (${sqlStr(r.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(r.fatId)}, ${sqlStr(r.num)}, ${sqlStr(r.cliente)}, ${sqlStr(r.metodo)}, ${r.valor}, ${sqlStr(r.motivo)}, 'total', 'concluido', ${sqlStr(r.data)}, ${sqlStr(r.criado)});`,
    );
  }

  for (const e of seedData.extratos) {
    statements.push(
      `INSERT INTO extratos (id, lojista_id, fonte, metodo_kind, sistema_centavos, extrato_centavos, divergencia_centavos, status, observacao, resolvido_motivo, atualizado_em) VALUES (${sqlStr(e.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(e.fonte)}, ${sqlStr(e.kind)}, ${e.sis}, ${e.ext}, ${e.diff}, ${sqlStr(e.status)}, ${sqlStr(e.obs)}, '', ${sqlStr(now)});`,
    );
  }

  for (const w of seedData.webhooks) {
    const idemp = `${w.origem.toLowerCase()}:${w.extId}`;
    statements.push(
      `INSERT INTO webhook_events (id, lojista_id, evento_externo_id, origem, tipo, payload_json, status_http, tentativas, idempotency_key, hora_label, processado_em, criado_em) VALUES (${sqlStr(w.id)}, ${sqlStr(DEMO_LOJISTA_ID)}, ${sqlStr(w.extId)}, ${sqlStr(w.origem)}, ${sqlStr(w.tipo)}, ${sqlStr(JSON.stringify(w.payload))}, ${w.status}, ${w.tent}, ${sqlStr(idemp)}, ${sqlStr(w.hora)}, ${w.status === 200 ? sqlStr(w.criado) : 'NULL'}, ${sqlStr(w.criado)});`,
    );
  }

  const tmpSql = join(process.cwd(), '.seed-local.sql');
  writeFileSync(tmpSql, `${statements.join('\n')}\n`, 'utf-8');
  try {
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'fita-db', '--local', '--file', tmpSql], {
      stdio: 'inherit',
    });
  } finally {
    unlinkSync(tmpSql);
  }
  process.stdout.write('Seed local concluído (Papelaria Aurora — dados de demonstração).\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
