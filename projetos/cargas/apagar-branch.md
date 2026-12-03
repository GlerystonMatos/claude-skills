# Apagar branch — Cargas

Configuração lida pela skill global `apagar-branch`. O `origin/HEAD` aponta para `origin/dev`, mas as correções de suporte entram
primeiro em `origin/suporte`, que depois é integrado no `dev`.

- **Branches permanentes** (nunca são candidatos nem podem ser apagados): `dev`, `suporte`, `master`, `hom`, `retroativo` e
  `caronte/prod`.
- **Referência para conferir se está integrado**: considere integrado o que estiver em `origin/dev` **ou** em `origin/suporte`, sem
  perguntar.
- **Não integrado por ancestralidade**: o Cargas integra muito por squash (ex.: o merge traz um commit único no lugar dos commits do
  branch). Antes de dar o branch como não integrado:
  - procure no `origin/suporte` o merge `Merge branch '<branch>' into suporte` e compare as linhas alteradas pelo branch
    (`git diff <base>..<branch>`) com as do merge (`git diff <merge>^1 <merge>`);
  - `git cherry origin/suporte <branch>`: commits com `-` já entraram por cópia equivalente.
  Diferença só no `.ver` (número/data da versão) não conta como trabalho perdido, se a versão do suporte for mais nova. Nesse caso,
  diga isso na pergunta e lembre que apagar o local exige `-D`.
- Prefixo de iniciais diferente de `gm/` indica branch de outra pessoa; diga isso na pergunta.
