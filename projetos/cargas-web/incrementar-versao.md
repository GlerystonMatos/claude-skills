Esquema: semver

# Incrementar versão — Cargas Web

- **Arquivos de versão** (sempre iguais): `cargas-front/package.json` (principal), `cargas-front/package-lock.json` (topo e
  `packages[""]`) e `cargas-back/Directory.Build.props` (`<Version>`).
- **Changelog** (O que há de novo): `cargas-front/src/features/novidades/versoes/<versão>.md`, um por versão, nunca apagar; siga o formato
  do arquivo da última versão.
- **Cuidado com o rebase**: o `gm/projetos` também incrementa a versão. Confira a última de lá antes de escolher o número.
- **Validação**: builds e `npm test`; `node cargas-testes/api.mjs` compara a versão do front e do back.
