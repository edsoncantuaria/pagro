# Contribuindo com a Pagro

Contribuições são bem-vindas desde que respeitem as regras do projeto:

1. **Nenhum segredo no git**: nunca commite chaves, tokens ou senhas (nem de teste). `.env.example` e `.dev.vars.example` contêm apenas nomes de variáveis.
2. **Sem simulação no código de produção**: dublês de provedor ficam só em `test/support/` e entram por variável de ambiente de teste (`STRIPE_API_BASE`, `MP_API_BASE`, `SMTP_*`).
3. **Centavos inteiros**: todo cálculo monetário deve usar inteiros em centavos (`src/billing/money.ts`), nunca float.
4. **Qualidade e tamanho**: arquivo de produção (`.ts` / `.js`) com no máximo 300 linhas (acima de 500 é defeito), sem `any`, sem `console.log` e sem `TODO`.
5. **Validação obrigatória antes de abrir PR** (mesmo pipeline do CI):

```bash
npm ci && npm run check && npm test && npm run test:e2e
```

O `check` executa lint, formatação, typecheck, testes unitários (Vitest), testes ponta a ponta (Playwright) e build seco do Worker.
