# Contribuindo com a Fita

Contribuições são bem-vindas desde que respeitem as regras do projeto:

1. **Zero cobrança real**: nunca commite chaves reais (`sk_live_`, `APP_USR-`, tokens de produção). Use apenas credenciais de exemplo contendo `exemplo` em `.env.example`.
2. **Centavos inteiros**: todo cálculo monetário deve usar inteiros em centavos (`src/billing/money.ts`), nunca float.
3. **Qualidade e tamanho**: cada arquivo de produção (`.ts` / `.js`) deve ter no máximo 300 linhas, sem `any`, sem `console.log` e sem `TODO`.
4. **Validação obrigatória antes de abrir PR**:

```bash
npm run check
```

Este comando executa lint, formatação, typecheck, testes unitários (Vitest), testes ponta a ponta (Playwright) e build seco do Cloudflare Worker.
