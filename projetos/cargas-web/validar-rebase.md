# Validar rebase — Cargas Web

Configuração lida pela skill global `validar-rebase`. Vale para trazer o `gm/projetos` (estrutura antiga) para o `gm/argos`, até a
estrutura nova ser liberada no `gm/projetos`; depois disso, apague este arquivo.

- **Roteiro**: siga `cargas-doc/rebase.md`, lido inteiro antes de começar. Ele traz o passo a passo, para onde foi cada arquivo, o que
  foi removido, como portar um cadastro novo e as armadilhas. Onde ele diverge da skill (ex.: `README.md` fica com o do `gm/argos`),
  vale ele.
- **Antes**: `node cargas-doc/rebase.mjs` lista os commits e o destino de cada arquivo; crie a tag `cargas-antes-rebase-AAAAMMDD`.
  Simule com `git -c merge.directoryRenames=true merge-tree --write-tree --messages --name-only HEAD origin/gm/projetos` e conte os
  `CONFLICT`. Se vier funcionalidade nova ou mudança de gravação, mostre o tamanho ao usuário antes de começar.
- **Depois do rebase**: `node cargas-doc/rebase.mjs mover`; `git ls-files back front docs testes` tem de sair vazio.
- **Portar em commits próprios**, um por assunto, com build e testes em cada um. A gravação, o login, as permissões e as telas seguem o
  `gm/argos`; do `gm/projetos` vem a regra, não a estrutura.
- **Prova do passo 3**: arquivo apagado no `gm/argos` não aparece como perda de linha. Confira cada um pela lista do `rebase.mjs`: a
  regra foi portada, já existia ou não se aplica, com o motivo no relatório.
- **Testes**: os comandos do `AGENTS.md` e os roteiros das áreas tocadas (`cargas-doc/testes.md`).
- **No fim**: atualize o último commit integrado no `rebase.md` e a situação no `progresso.md`. O `gm/argos` está na origem, então o
  envio depois do rebase reescreve o branch: só com autorização, por `git push --force-with-lease`.
