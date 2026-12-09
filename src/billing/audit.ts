import { createId } from '../auth';
import type { AppDb } from '../db/client';
import { eventos } from '../db/schema';

export async function registrarEvento(
  db: AppDb,
  params: {
    lojistaId: string;
    tipo: string;
    acao: string;
    alvo: string;
    detalhes?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(eventos).values({
    id: createId('ev'),
    lojistaId: params.lojistaId,
    tipo: params.tipo,
    acao: params.acao,
    alvo: params.alvo,
    detalhesJson: JSON.stringify(params.detalhes ?? {}),
    criadoEm: new Date().toISOString(),
  });
}
