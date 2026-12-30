Base: argos

# Antes do commit — Caronte

Vale para a recriação no padrão do Argos (branch `gm/projeto`). `<doc>` = `caronte-doc`, `<back>` = `caronte-back` (`Caronte.slnx`,
testes em `Caronte.Testes`), `<front>` = `caronte-front`. Enquanto não houver `<doc>/dados.md`, `<doc>/arquitetura.md` ou
`<doc>/padroes.md`, os itens da base que os citam valem para o `CLAUDE.md` e o `caronte-back/README.md`.

1. **Contrato das integrações é congelado**: mexeu em rota, texto de erro, claim ou formato usado pelo Cargas e pelos outros sistemas →
   comparar com `<doc>/analises/recriacao/contrato-referencia.json` (`capturar-contrato.mjs`). A resposta tem de ser igual, inclusive
   em erro. O token do painel continua separado do token das integrações.
2. **Documento do armazenamento**: atualizar também o cache de `ArmazenamentoComCache`, se for documento fixo lido com frequência.
3. **Menu**: tela nova → incluir a seção em `SECOES_PRONTAS` (`components/gruposMenu.tsx`) e no `App.tsx`.
4. **Variáveis**: variável nova ou renomeada na API → `docker-compose.yml`, `.env.example` e a tabela do `README.md` da raiz.
5. **Versão**: `version` de `caronte-front/package.json` = `<Version>` de `caronte-back/Directory.Build.props` (teste
   `VersaoBackFrontTestes`). Não mude a versão sem pedido.
6. **Validação**: além da base, `npm test` no `<front>`. Nunca usar dados reais nos testes; `.env`, `certificado/` e `dados/` ficam
   fora do commit.
