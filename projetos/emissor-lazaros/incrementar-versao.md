Esquema: semver

# Incrementar versão — emissor-lazaros

Configuração lida pela skill global `incrementar-versao`. Prevalece sobre a seção B da skill no que divergir.

- **Arquivo de versão**: só `src/uhttpapp.pas`, linha `const VERSAO = 'X.Y';` (mostrada na página inicial do emissor). CRLF, ASCII:
  troque só essa linha (`perl -pi`, que mantém o CRLF) e confira com `file` e `git diff`.
- **Formato `X.Y`, com um dígito depois do ponto**: toda versão nova sobe 0.1, seja implementação ou correção, e depois do 9 vira a
  dezena (3.8 → 3.9 → 4.0). Não há patch nem major separado.
- **Sem changelog**: o texto das mudanças fica só no commit (skill `texto-commit`).
- **Sem branch publicada a conferir**: as branches `gm/<assunto>` vão para `hom` e depois para `main`. Suba a versão uma vez por
  branch de trabalho; se a versão atual ainda não estiver em `origin/hom`, pergunte antes de subir de novo.
- **Validação**: compile o `console/emissor.lpi` (lazbuild) ou a imagem do `Dockerfile.dev` quando houver mudança de código.
