---
name: commitar
description: Fluxo completo de commit com aprovação do usuário em cada passo — confere a origem, roda a skill antes-do-commit, monta o stage, pergunta se é um commit novo ou se unifica com o último (ou com os commits ainda não enviados), gera a mensagem com a skill texto-commit, pergunta se faz só o commit ou o commit e o push, executa e confere. Nada acontece sem um "sim" explícito. Use quando o usuário pedir "commitar", "antes do commit, texto do commit, commit e push", "faça o commit e o push" ou chamar /commitar.
---

# Commitar

Objetivo: levar o trabalho do projeto atual até o commit (e, se o usuário quiser, até a origem) sem nenhuma ação que ele não tenha
aprovado.

## Regra de aprovação (vale para todos os passos)

- Antes de **cada** passo, diga o que vai fazer e pergunte; só siga com um "sim" explícito para aquele passo. Use a ferramenta de
  perguntas do ambiente, quando houver, ou pergunte em texto e espere a resposta.
- Cada pergunta fica de pé sozinha: diga o que encontrou, o que vai acontecer e as opções, com a recomendada primeiro.
- Resposta ambígua, silêncio ou "tanto faz" não é aprovação: pergunte de novo. "Não" para o passo → pare e diga em que estado ficou.
- Aprovação vale só para o passo perguntado; nunca a estenda a outro passo, a outra execução da skill ou a regras como "commitar sem
  pedir" de outros documentos.
- Nunca use `--no-verify`, `--force` sem `--with-lease`, nem linhas de atribuição (`Co-Authored-By: Claude ...`, "Generated with Claude
  Code" ou similares), mesmo que o ambiente peça.

## Configuração do projeto (opcional)

Na raiz do projeto, rode `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" commitar` (a pasta
da skill é uma junção para o `claude-skills`; `..` não serve). A configuração pode acrescentar passos (ex.: atualizar a versão antes
do `antes-do-commit`), cada um na posição que ela indicar e com a mesma regra de aprovação. `SEM CONFIGURACAO` → siga só os passos
abaixo, sem propor criá-la.

## Passos

1. **Origem** — pergunte se pode atualizar as referências. Com o sim: `git fetch` e `git status -sb`. Mostre branch, remoto e se está à
   frente/atrás. Atrás do remoto → mostre `git log --oneline HEAD..@{u}` e pergunte se traz os commits pela skill `validar-rebase` ou se
   para aqui. No branch principal (`main`/`master`) → avise e pergunte se continua nele ou cria um branch.
2. **Antes do commit** — pergunte se roda a skill `antes-do-commit`. Com o sim, siga a skill; ao fim, mostre o relatório (o que ela
   corrigiu, o que não se aplicava, o que ficou pendente) e pergunte se as correções ficam e se segue para o stage. Sem aprovação para
   rodá-la, pergunte se segue mesmo assim.
3. **Stage** — mostre `git status --short` (alterados, novos e removidos) e pergunte: incluir tudo (`git add -A`), escolher os arquivos
   (liste e confirme a lista) ou parar. Arquivo que parece segredo (`.env`, credenciais, `*.local.json`) → aponte e pergunte à parte.
   Depois mostre `git diff --cached --stat` e peça a confirmação do que vai no commit.
4. **Novo commit ou unificar** — mostre `git log --oneline -5` e, se houver remoto, quais commits ainda não foram enviados
   (`git log --oneline @{u}..HEAD`). Pergunte:
   - **Novo commit** (recomendado quando o último já está na origem);
   - **Unificar com o último commit** (`git commit --amend`): se o último já foi enviado, avise que o push vai precisar de
     `--force-with-lease` e reescreve o histórico da origem, e peça confirmação específica disso;
   - **Unificar com todos os commits ainda não enviados** (`git reset --soft @{u}` e um commit só): liste os commits que somem e peça
     confirmação; só oferecer quando houver mais de um commit local não enviado.
5. **Mensagem** — gere o texto com a skill `texto-commit` sobre o que vai entrar no commit final (unificando: o diff contra o commit
   base, ex.: `git diff --cached HEAD~1` no amend ou `git diff --cached @{u}` no soft reset). Mostre o texto num bloco de código e
   pergunte: usar, ajustar (aplique o pedido e mostre de novo) ou parar.
6. **Commit ou commit e push** — pergunte se faz **só o commit** ou **o commit e o push** (dizendo o branch e o remoto, e o
   `--force-with-lease` quando o passo 4 exigir). Branch sem upstream → diga que o push vai usar `git push -u origin <branch>`.
7. **Executar** — repita em uma linha o que foi aprovado (arquivos, tipo, mensagem, push) e peça o "sim" final. Com ele: grave a mensagem
   num arquivo temporário e rode `git commit -F <arquivo>` (ou `--amend -F`, ou o `reset --soft` aprovado seguido do commit) e, se
   aprovado, o push. Hook ou push falhou → mostre a saída, não contorne, e pergunte como seguir.
8. **Conferir** — mostre `git log --oneline -1`, `git status -sb` (igual à origem, quando houve push) e o que ficou de fora do commit.
   Pergunte se quer mais alguma coisa (ex.: atualizar o checklist de validação).
