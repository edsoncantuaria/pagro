import { and, eq, gte } from 'drizzle-orm';
import { registrarEvento } from '../billing/audit';
import { inicioDoMes } from '../billing/dates';
import { mercadoPagoGateway } from '../billing/gateways/mercadopago';
import { stripeGateway } from '../billing/gateways/stripe';
import { formatBrlCentavos } from '../billing/money';
import { statusIntegracoes } from '../config';
import type { AppDb } from '../db/client';
import { extratos, parcelas } from '../db/schema';
import type { Env, LojistaContext } from '../types';
import type { LinhaConciliacao } from './service';

interface Fonte {
  chave: string;
  rotulo: string;
  kind: 'cartao' | 'pix' | 'boleto';
  provider: 'Stripe' | 'Mercado Pago';
}

const FONTES: Fonte[] = [
  { chave: 'stripe_cartao', rotulo: 'Stripe · cartão', kind: 'cartao', provider: 'Stripe' },
  { chave: 'mp_cartao', rotulo: 'Mercado Pago · cartão', kind: 'cartao', provider: 'Mercado Pago' },
  { chave: 'mp_pix', rotulo: 'Mercado Pago · Pix', kind: 'pix', provider: 'Mercado Pago' },
  { chave: 'mp_boleto', rotulo: 'Mercado Pago · boleto', kind: 'boleto', provider: 'Mercado Pago' },
];

/**
 * Compara, no mês corrente, o que a Pagro registrou como pago com o que o provedor informa.
 * Fontes de provedores não configurados ficam de fora; resolver divergência não altera os valores.
 */
export async function sincronizarExtratos(
  db: AppDb,
  env: Env,
  lojista: LojistaContext,
  agora = new Date(),
): Promise<LinhaConciliacao[]> {
  const inicio = inicioDoMes(agora);
  const pagas = await db
    .select()
    .from(parcelas)
    .where(
      and(
        eq(parcelas.lojistaId, lojista.id),
        eq(parcelas.status, 'paga'),
        gte(parcelas.pagoEm, inicio.toISOString()),
      ),
    );
  const sistema = (f: Fonte): number =>
    pagas
      .filter((p) => p.provider === f.provider && p.metodo === f.kind)
      .reduce((a, p) => a + p.valorCentavos, 0);

  const config = statusIntegracoes(env);
  const doStripe = config.stripe.configurado
    ? await stripeGateway(env).somarRecebimentos(
        Math.floor(inicio.getTime() / 1000),
        Math.floor(agora.getTime() / 1000),
      )
    : null;
  const doMp = config.mercadopago.configurado
    ? await mercadoPagoGateway(env).somarRecebimentos(inicio.toISOString(), agora.toISOString())
    : null;
  const extrato = (f: Fonte): number | null => {
    if (f.provider === 'Stripe') return f.kind === 'cartao' ? doStripe : null;
    if (!doMp) return null;
    return f.kind === 'pix'
      ? doMp.pixCentavos
      : f.kind === 'boleto'
        ? doMp.boletoCentavos
        : doMp.cartaoCentavos;
  };

  const anteriores = await db.select().from(extratos).where(eq(extratos.lojistaId, lojista.id));
  for (const fonte of FONTES) {
    const doProvedor = extrato(fonte);
    const noSistema = sistema(fonte);
    if (doProvedor === null) continue;
    if (fonte.chave === 'mp_cartao' && doProvedor === 0 && noSistema === 0) continue;

    const id = `ext_${lojista.id}_${fonte.chave}`;
    const anterior = anteriores.find((e) => e.id === id);
    const divergencia = Math.abs(noSistema - doProvedor);
    const mantemResolvido =
      anterior?.status === 'resolvido' && anterior.divergenciaCentavos === divergencia;
    const status = divergencia === 0 ? 'bate' : mantemResolvido ? 'resolvido' : 'diverge';
    const observacao =
      divergencia === 0
        ? 'Sistema e extrato do provedor conferem.'
        : mantemResolvido
          ? (anterior?.resolvidoMotivo ?? '')
          : `Diferença de ${formatBrlCentavos(divergencia)} entre a Pagro e o provedor.`;
    const valores = {
      lojistaId: lojista.id,
      fonte: fonte.rotulo,
      metodoKind: fonte.kind,
      sistemaCentavos: noSistema,
      extratoCentavos: doProvedor,
      divergenciaCentavos: divergencia,
      status,
      observacao,
      resolvidoMotivo: mantemResolvido ? (anterior?.resolvidoMotivo ?? '') : '',
      atualizadoEm: agora.toISOString(),
    };
    await db
      .insert(extratos)
      .values({ id, ...valores })
      .onConflictDoUpdate({ target: extratos.id, set: valores });
  }

  await registrarEvento(db, {
    lojistaId: lojista.id,
    tipo: 'conciliacao',
    acao: 'Extratos sincronizados',
    alvo: 'mês corrente',
  });
  return (await db
    .select()
    .from(extratos)
    .where(eq(extratos.lojistaId, lojista.id))) as LinhaConciliacao[];
}
