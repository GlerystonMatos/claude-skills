Esquema: semver

# Incrementar versão — Íris

Configuração lida pela skill global `incrementar-versao`.

- **Arquivos de versão** (sempre iguais): `iris-front/package.json` (`version`, arquivo principal), `iris-front/package-lock.json`
  (raiz: topo e `packages[""]`) e `iris-back/Directory.Build.props` (`<Version>`, também mostrada no Swagger).
- **Branch publicada**: `origin/deploy`.
- **Changelog** (O que há de novo, visto só no Painel administrativo): um arquivo por versão em
  `iris-front/src/features/novidades/versoes/<versão>.md`, lido pelo `versoesNovidades.ts`; nunca apagar os antigos. Formato (LF, sem BOM):
  ```markdown
  ---
  data: AAAA-MM-DD
  ---
  ## <Área ou tela>
  - Frase curta na linguagem do usuário, com o caminho de menu (Configurações → Geral) e telas/botões em **negrito**.
  ```
  Seções pelas áreas do produto (Manual interativo, Atualizadores, Portal do cliente, Cadastros e configurações…) ou pela tela;
  correções num grupo **Correções**.
- **Acompanha a versão**: itens no checklist de validação do branch (skill `checklist-prompt`): rodapé, Sobre e Swagger com a versão
  nova e O que há de novo abrindo com ela no Painel; seção da versão em `iris-doc/progresso.md`.
- **Validação**: `dotnet build iris-back/Iris.slnx` (0 warnings), `dotnet test iris-back/Iris.Testes` (`VersaoBackFrontTestes` compara
  back e front), `npm run build` e `npm run lint` em `iris-front`.
- **Commit** (só com pedido): `feat: versão X.Y.Z com <principais mudanças>`.
