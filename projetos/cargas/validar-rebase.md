# Validar rebase — Cargas

Configuração lida pela skill global `validar-rebase`. Vale para os conflitos na `docs-kb/`, que é gerada pela skill `doc-sync`:
quando dois branches rodam a doc-sync sobre as mesmas telas, o rebase traz duas redações dos mesmos fatos.

- **Docs em `docs-kb/upload/`** (pares público e `-dev`): mantenha a versão da doc-sync mais nova (o `commit:` do front matter e a
  data no `_manifest.json` dizem qual é); juntar as duas redações duplica o texto. Antes, compare os lados por palavra
  (`git diff --no-index --word-diff`) e leve para a versão escolhida cada fato que só o outro lado tem, **depois de conferir no
  código**. Faça o mesmo no par (público e `-dev`).
- **`_para-enviar.md`**: una as listas dos dois lados por pasta do Drive (novos, alterados, obsoletos), sem repetir, com as contagens
  refeitas; diga no cabeçalho que juntou as duas atualizações.
- **`README.md` e `_mudancas.json`**: versão da doc-sync mais nova, a menos que o outro lado tenha criado doc novo (aí rode
  `kb-tools.ps1 readme`).
- **`_manifest.json`**: não escolha um lado. Com os docs resolvidos, rode `kb-tools.ps1 manifest` (scripts da `doc-sync`) para
  recalcular os hashes de docs e código; depois volte `commit` e `geradoEm` para os da doc-sync mais nova, troque `execucoes` pela
  união dos dois lados (sem repetir, por data) e grave em UTF-8 sem BOM com `ConvertTo-Json -Depth 6`, como o script faz.
- Rode `kb-tools.ps1 check` antes de `git rebase --continue`.
- **`cargas32.ver`**: as duas versões ficam, a mais nova em cima (ver skill `incrementar-versao`).
- Na prova do passo 3, as linhas que o `linhas-perdidas.mjs` aponta no `_manifest.json` (hashes recalculados, vírgula em lista de
  fontes) e no `_para-enviar.md` (cabeçalho e contagens) são esperadas; explique-as no relatório.
- Se o código fora da `docs-kb/` ficou igual ao do branch na origem antes do rebase (`git diff origin/<branch> HEAD -- . ':!docs-kb'`
  vazio), não precisa compilar de novo; senão, use a skill `compilar-delphi`.
