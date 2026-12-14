Esquema: semver

# Incrementar versão — emissor-veica

Configuração lida pela skill global `incrementar-versao`. Prevalece sobre a seção B da skill no que divergir.

- **Arquivos de versão** (andam juntos): `Emissor.Api/appsettings.json` e `Documentos.Api/appsettings.json`, chave `"Version"`
  (o da Emissor.Api vira o `verProc` do CT-e/MDF-e). Troque só essa linha, mantendo o final de linha de cada arquivo, e confira com
  `git diff`.
- **Formato `X.Y`, com o `Y` inteiro**: toda versão nova sobe 1 no `Y`, seja implementação ou correção (3.9 → 3.10 → 3.11). O `X`
  só sobe a pedido. Não há patch.
- **Sem changelog**: o texto das mudanças fica só no commit (skill `texto-commit`).
- **Branch publicada**: `origin/hom` (homologação; `main` é produção). Se a versão atual ainda não estiver em `origin/hom`,
  pergunte antes de subir de novo.
- **Validação**: `dotnet build Veica.sln` (0 warnings) e `dotnet test Veica.sln`.
