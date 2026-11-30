# Apagar branch — Frota

Configuração lida pela skill global `apagar-branch`. Vale para os dois clones do repositório (`Frota`, linha D7, e `FrotaXE6`, linha
XE6). O `origin/HEAD` aponta para `origin/master`, que é da linha D7; os branches XE6 nunca chegam nele.

- **Branches permanentes** (nunca são candidatos nem podem ser apagados): `master`, `suporte`, `masterxe6` e `suportexe6`.
- **Referência para conferir se está integrado**, pelo nome do branch (`<iniciais>/<linha>/<chamado>`):
  - linha XE6 (`supxe6`, `supx6`, `masterxe6`, `mstxe6` ou nome terminado em `_xe6`) → `origin/suportexe6`;
  - linha D7 (`sup`, `supd7`, `master`, `mst`, `masterd7`) → `origin/suporte`;
  - outros (ex.: `gm/<funcionalidade>`) → `origin/suportexe6` no clone `FrotaXE6` e `origin/suporte` no `Frota`.
- **Não integrado na referência**: confira também o outro branch da mesma linha (`origin/masterxe6` ou `origin/master`) e, com
  `git cherry <referência> <branch>`, se os commits entraram por cópia equivalente; só considere integrado o que aparecer com `-`.
- Prefixo de iniciais diferente de `gm/` indica branch de outra pessoa; diga isso na pergunta.
