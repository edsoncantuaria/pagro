import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { join } from 'node:path';

/** Dublê de D1 sobre node:sqlite: executa o SQL real das migrações, só para testes. */
class Statement {
  private params: SQLInputValue[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
  ) {}

  bind(...params: unknown[]): this {
    this.params = params as SQLInputValue[];
    return this;
  }

  async run() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return {
      success: true,
      results: [],
      meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) },
    };
  }

  async all<T = Record<string, unknown>>() {
    const results = this.db.prepare(this.sql).all(...this.params) as T[];
    return { success: true, results, meta: { changes: 0 } };
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const stmt = this.db.prepare(this.sql);
    stmt.setReturnArrays(true);
    return stmt.all(...this.params) as unknown as T[];
  }

  async first<T = Record<string, unknown>>(coluna?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as
      Record<string, unknown> | undefined;
    if (!row) return null;
    return (coluna ? row[coluna] : row) as T;
  }
}

export interface BancoTeste {
  d1: D1Database;
  sqlite: DatabaseSync;
}

export function criarBancoTeste(): BancoTeste {
  const sqlite = new DatabaseSync(':memory:');
  const pasta = join(process.cwd(), 'drizzle');
  for (const arquivo of readdirSync(pasta)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    sqlite.exec(readFileSync(join(pasta, arquivo), 'utf-8'));
  }
  const d1 = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    batch: async (stmts: Statement[]) => Promise.all(stmts.map((s) => s.run())),
    exec: async (sql: string) => {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
  } as unknown as D1Database;
  return { d1, sqlite };
}
