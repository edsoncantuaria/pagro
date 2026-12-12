import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import defaultTaxas from '../config/taxas.json';
import { hashPassword } from '../src/auth';
import seedData from './seed-data.json';

/**
 * Seed opcional do banco LOCAL: cria uma conta de lojista e dois produtos de exemplo.
 * E-mail e senha vêm de SEED_EMAIL e SEED_PASSWORD; nada é gravado no repositório.
 */
function sqlStr(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main(): Promise<void> {
  const email = process.env.SEED_EMAIL?.trim().toLowerCase();
  const senha = process.env.SEED_PASSWORD;
  if (!email || !senha || senha.length < 8) {
    process.stderr.write('Defina SEED_EMAIL e SEED_PASSWORD (mínimo de 8 caracteres).\n');
    process.exit(1);
  }

  const now = new Date().toISOString();
  const lojistaId = `loj_${randomUUID().slice(0, 8)}`;
  const senhaHash = await hashPassword(senha);

  const statements = [
    `DELETE FROM lojistas WHERE email = ${sqlStr(email)};`,
    `INSERT INTO lojistas (id, nome_loja, email, senha_hash, taxas_json, criado_em) VALUES (${sqlStr(lojistaId)}, 'Minha loja', ${sqlStr(email)}, ${sqlStr(senhaHash)}, ${sqlStr(JSON.stringify(defaultTaxas))}, ${sqlStr(now)});`,
    ...seedData.produtos.map(
      (p) =>
        `INSERT INTO produtos (id, lojista_id, slug, nome, descricao, preco_centavos, ciclo, destaque, criado_em) VALUES (${sqlStr(`prd_${randomUUID().slice(0, 8)}`)}, ${sqlStr(lojistaId)}, ${sqlStr(p.slug)}, ${sqlStr(p.nome)}, ${sqlStr(p.desc)}, ${p.preco}, ${sqlStr(p.ciclo)}, ${p.destaque}, ${sqlStr(now)});`,
    ),
  ];

  const tmpSql = join(process.cwd(), '.seed-local.sql');
  writeFileSync(tmpSql, `${statements.join('\n')}\n`, 'utf-8');
  try {
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'pagro-db', '--local', '--file', tmpSql], {
      stdio: 'inherit',
    });
  } finally {
    unlinkSync(tmpSql);
  }
  process.stdout.write(`Seed local concluído para ${email}.\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
