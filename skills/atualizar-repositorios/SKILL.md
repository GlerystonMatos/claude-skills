---
name: atualizar-repositorios
description: Atualiza de uma vez todos os repositórios git da pasta dos projetos — busca a origem, avança os branches definidos para cada repositório, sem merge, usa os aliases prfull* onde configurado e termina no branch escolhido (gm/projeto sempre que existir); repositório com alteração sem commit ou commit não enviado não é tocado. Depois instala ou roda o processo de cada projeto (ex.: instalar.ps1, sincronizar o gitconfig), perguntando antes e guardando a decisão por máquina. As escolhas ficam no repositório claude-skills (projetos/<repo>/atualizar-repositorios.md). No fim, apaga com a skill apagar-branch os branches locais que não existem mais na origem, perguntando antes. Use quando o usuário pedir "atualize todos os repositórios", "atualize os projetos", "atualize e instale", "dê pull em tudo", "traga tudo da origem" ou quiser mudar o que é instalado nesta máquina.
---

# Atualizar os repositórios

Script da atualização: `node "<pasta desta skill>/scripts/atualizar.mjs" <ver|atualizar> [--so <pasta,pasta>] [--pasta <projetos>]`.
Procura os repositórios até 3 níveis abaixo da pasta dos projetos (`.pasta-projetos` do `claude-skills`, ou `C:\Projetos`) e trata 8
ao mesmo tempo. Sai com 1 quando há `AVISO`, o que não é falha: leia os avisos.

## 1. Atualizar

Antes, se o `claude-skills` não tiver alteração sem commit, atualize-o (`git fetch` e `git pull --ff-only`), para usar as
escolhas feitas em outra máquina. Depois rode `atualizar`; `ver` só busca a origem e mostra o que mudaria, para quando o usuário quiser conferir antes.

O que o script garante:

- alteração sem commit (inclusive arquivo novo) ou commit não enviado num branch configurado: o repositório inteiro é pulado;
- branch atrás da origem avança direto;
- origem reescrita (rebase feito em outra máquina) é alinhada só quando tudo o que há no branch local já esteve publicado; o hash
  anterior aparece na saída;
- fetch com falha ou rebase/merge em andamento: o repositório não é tocado.

**Regra geral do usuário**: onde existir `gm/projeto`, na máquina ou na origem, ele é atualizado (criado, se preciso) e o último
checkout fica nele, mesmo que a configuração diga outro.

## 2. Tratar os avisos

| Aviso | O que fazer |
|---|---|
| `SEM CONFIGURACAO` | Passo 3 para esse repositório. |
| `FORA DA CONFIGURACAO` | Pergunte se o branch entra em `Da máquina`. |
| `ORFAO` | Branch que não existe mais na origem: passo 5. |
| `PULADO` | Informe o motivo. Não faça commit, stash nem descarte para liberar o repositório. |
| `DIVERGENTE` | Mostre os commits dos dois lados e ofereça a skill `validar-rebase`. |
| `a enviar` | Só informe; não faça push. |
| fetch falhou | Informe o motivo (acesso, senha, rede); não peça nem guarde senha. |

## 3. Perguntar as escolhas

Um repositório por pergunta, mostrando os branches da máquina e da origem e o que o alias `prfull*` correspondente faz
(`git config --global --get-regexp '^alias\.prfull'`): quais são os principais, quais da máquina também são atualizados e em qual fica
o último checkout. Não pergunte sobre o `gm/projeto`: vale a regra geral. Grave em `projetos/<repo>/atualizar-repositorios.md`
(`<repo>` = nome no `origin`):

```
Principais: main, hom
Da máquina: gm/exemplo
Checkout: hom
Aliases: prfullmainhom
```

- `Da máquina` e `Aliases` são opcionais. Os aliases rodam na ordem escrita, antes do resto; use só quando o usuário pedir.
- `Checkout (<pasta>):` e `Aliases (<pasta>):` valem só para aquela pasta, quando o mesmo repositório está clonado em duas.
- `Processo`, opcional: o que fazer depois de atualizar. `instalar.ps1` (script `.ps1` do repositório) ou `skill <nome>`.
- `Atualizar: não` deixa o repositório fora da rotina.

Depois rode `atualizar --so <pasta>` e siga as regras do `claude-skills` (LF, commit com a `texto-commit` e push).

## 4. Processo de cada projeto

Depois da atualização, rode `node "<pasta desta skill>/scripts/processos.mjs" ver` (aceita `--so`), que lista os repositórios com
`Processo`. Não siga com um repositório cujo fetch falhou no passo 1.

| Situação | O que fazer |
|---|---|
| `PERGUNTAR` | Pergunte, um projeto por vez, se o processo deve ser feito nesta máquina, dizendo o que ele faz. Grave com `processos.mjs decidir <pasta> <sim\|não>` e, se for sim, siga a linha abaixo que couber. |
| `EXECUTAR` | `processos.mjs executar <pasta>`. Já foi autorizado nesta máquina: não pergunte de novo. |
| `USAR A SKILL` | Use a skill indicada, com as perguntas dela. |
| `EM DIA`, `NAO` | Nada a fazer. |
| `PULADO` | Só informe o motivo. |

A decisão vale só para esta máquina (`.processos-maquina.json` na raiz do `claude-skills`, fora do git) e é perguntada de novo se o
`Processo` mudar na configuração. Para trocá-la, quando o usuário pedir, use `decidir`. O script instala só quando o commit mudou
desde a última instalação com sucesso; se falhar, mostre o erro e ele tenta de novo na próxima vez.

## 5. Apagar os branches que não existem mais na origem

Sem nenhum `ORFAO` na saída, pule. Com algum, use a skill `apagar-branch` em cada repositório, na raiz dele, informando os branches
apontados. Valem as verificações e confirmações dela, com estas diferenças:

- o fetch com `--prune` já foi feito no passo 1: não pergunte de novo;
- só há o branch local a apagar; nada é apagado na origem;
- `main`, `master` e o branch principal nunca são apagados, mesmo `ORFAO`: informe que a origem usa outro nome;
- antes de perguntar, mostre numa lista só os órfãos de todos os repositórios, com o último commit, se já estão no principal e quantos
  commits existem só na máquina.

Apagado o branch, tire-o da configuração do repositório, se estiver nela; se era o `Checkout`, pergunte o novo.

## 6. Relatório

O que avançou, o que foi instalado ou processado, os branches criados ou alinhados (com o hash anterior), os apagados (com o
hash), os repositórios que falharam e o que ficou pendente.
