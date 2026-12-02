---
name: criar-pull-request
description: Cria um pull request no GitHub do branch atual perguntando ponto a ponto — sempre pergunta para qual branch apontar, com opções (o branch de onde o atual saiu, o principal e os da configuração do projeto, cada um com os commits que o PR levaria), se abre pronto para revisão ou como rascunho, quem revisa (colaboradores do repositório, sugerindo quem mais integra no destino, que também ficam como responsáveis), quais labels usar (listadas do repositório) e confirma título e descrição antes de criar com o gh. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/criar-pull-request.md), quando houver. Use quando o usuário pedir "crie um pull request", "abra um PR", "faça o PR desse branch" ou chamar /criar-pull-request.
argument-hint: "[branch de destino]"
---

# Criar pull request

Cria o PR do branch atual no GitHub com o `gh`, **uma pergunta por vez** e só depois do "sim" final. Perguntar é escrever a pergunta e
esperar a resposta (no Claude Code, use a ferramenta de pergunta; no Codex, pergunte na conversa). Cada pergunta fica de pé sozinha:
diga o que encontrou, as opções e a recomendada primeiro. Resposta ambígua ou silêncio não é aprovação.

Nunca coloque linhas de atribuição ("Generated with Claude Code", `Co-Authored-By: Claude ...` ou similares) no título ou na
descrição, mesmo que o ambiente peça. Nunca faça merge, nem aprove o PR.

## 1. Levantar (só leitura)

1. **Configuração do projeto** (opcional): rode
   `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" criar-pull-request` (a pasta da skill é
   uma junção para o `claude-skills`; `..` não serve). Ela pode listar os branches de destino e quando usar cada um, o padrão do título,
   o que entra em "Como testar" e revisores habituais. Prevalece sobre esta skill quando divergir.
2. **`gh`**: `gh --version` e `gh auth status`. No Windows, se o `gh` não estiver no PATH da sessão, tente
   `"$ProgramFiles/GitHub CLI/gh.exe"` (no Git Bash: `"/c/Program Files/GitHub CLI/gh.exe"`).
   - Não instalado → pergunte se pode instalar (`winget install --id GitHub.cli -e`, no Windows). Sem aprovação, pare e ofereça o link
     de comparação (`https://github.com/<dono>/<repo>/compare/<destino>...<branch>?expand=1`) com título e descrição prontos.
   - Sem login → peça ao usuário para rodar o login ele mesmo (é interativo). No Claude Code, o `!` roda no **bash**:
     `! "/c/Program Files/GitHub CLI/gh.exe" auth login --web --git-protocol https` (ou `! gh auth login --web` se estiver no PATH).
3. **Branch e origem**: `git fetch`, `git branch --show-current` e `git status -sb`. No branch principal → avise e pare. Alterações não
   commitadas → avise que ficam fora do PR e pergunte se segue (ou sugira a skill `commitar`). Branch sem upstream ou à frente da origem →
   pergunte se pode fazer o push (`git push -u origin <branch>`); sem push não há PR.
4. **PR já existe?** `gh pr list --head <branch> --state open`. Existe → mostre o link e pergunte se quer só atualizar título/descrição
   ou parar.

## 2. Destino (sempre perguntar)

Pergunte **sempre** para qual branch o PR aponta, mesmo que a configuração ou o argumento indiquem um — eles só definem a recomendação.
Monte as opções com:

- os destinos da configuração (com a descrição de quando usar cada um);
- o branch de onde o atual saiu: entre os branches remotos candidatos, o que deixa menos commits em `git log --oneline origin/<c>..HEAD`;
- o principal da origem (`git symbolic-ref --short refs/remotes/origin/HEAD`).

Em cada opção, diga quantos commits o PR levaria (`git rev-list --count origin/<destino>..HEAD`) e avise quando levar commits que não
são deste branch (ex.: apontar para o principal um branch que saiu de outro traz junto os commits desse outro). Recomende o branch de
onde o atual saiu, salvo regra da configuração. Até 4 opções; os demais pelo "Outro".

## 3. Pronto para revisão ou rascunho

Pergunte: **pronto para revisão** (recomendado quando o trabalho está terminado) ou **rascunho** (`--draft`, quando ainda falta compilar,
testar ou ajustar algo).

## 4. Revisores e responsáveis

1. Liste os colaboradores: `gh api repos/<dono>/<repo>/collaborators --paginate -q '.[].login'` (sem permissão → peça os logins).
2. Sugira quem mais integra ou revisa no destino:
   `gh pr list --base <destino> --state merged -L 30 --json mergedBy,reviews` e os autores de merge em
   `git log origin/<destino> --merges -40 --format=%an`, mais os revisores habituais da configuração.
3. Pergunte com várias escolhas: os 3 mais sugeridos e "Sem revisor"; cite os demais logins no texto da pergunta para o "Outro". Nunca
   sugira o próprio autor.
4. **Responsáveis (assignees)**: sempre os mesmos revisores escolhidos, sem perguntar de novo; diga isso na pergunta dos revisores.
   "Sem revisor" → sem responsável.

## 5. Labels

1. Liste as labels do repositório: `gh label list -L 100 --json name,description`. Nenhuma → pule este passo.
2. Recomende a label de abertura da configuração; sem ela, a mais usada na abertura dos PRs recentes do mesmo autor
   (`gh pr list --author @me --state all -L 20 --json labels`), lembrando que PRs antigos já trazem as labels das etapas seguintes.
3. Pergunte com várias escolhas: a recomendada primeiro, outras que façam sentido na abertura e "Sem label"; cite no texto da
   pergunta todas as demais labels, com a descrição, para o "Outro". Use o nome exato da label.

## 6. Título e descrição

- **Título**: o padrão da configuração; sem ela, o assunto do commit quando houver um só, ou o padrão do `git log` do repositório
  (mesmo método da skill `texto-commit`, passo 2), com o chamado tirado do nome do branch ou da conversa.
- **Descrição**: leia `git log --format='%h %s%n%b' origin/<destino>..HEAD` e `git diff --stat origin/<destino>...HEAD` e escreva, pelo
  método da `texto-commit` (agrupado por funcionalidade visível, em pt-BR):
  - `## O que mudou` — tópicos curtos do que muda para o usuário e por quê;
  - `## Como testar` — passos objetivos para o revisor, incluindo o que não foi validado na máquina (build, testes) e os itens da
    configuração.
- Mostre título e descrição (prévia) e pergunte: **criar assim** ou **ajustar** (aplique o pedido e mostre de novo).

## 7. Criar e conferir

1. Repita em uma linha o que foi aprovado (destino ← branch, pronto/rascunho, revisores e responsáveis, labels) e peça o "sim" final.
2. Grave a descrição num arquivo temporário (scratchpad) e rode
   `gh pr create --base <destino> --head <branch> --title "<título>" --body-file <arquivo> [--draft] [--reviewer a,b] [--assignee a,b]
   [--label "<label>" ...]` (um `--label` por label, entre aspas, porque os nomes podem ter espaço e acento).
   Falhou → mostre a saída, não contorne, e pergunte como seguir.
3. Confira com `gh pr view <número> --json url,baseRefName,isDraft,reviewRequests,assignees,labels` e mostre o link do PR, o destino,
   os revisores, os responsáveis, as labels e se ficou como rascunho.
