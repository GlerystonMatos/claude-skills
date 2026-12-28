---
name: atualizar-repositorios
description: Atualiza de uma vez todos os repositórios git da pasta dos projetos — busca a origem, avança os branches principais e os da máquina definidos para cada repositório, sem merge e sem perder trabalho local, usa os aliases prfull* onde configurado e termina no branch escolhido (gm/projeto sempre que existir). As escolhas ficam no repositório claude-skills (projetos/<repo>/atualizar-repositorios.md); repositório ou branch novo é perguntado um a um. Também aponta branches locais apagados na origem e pergunta antes de apagar. Use quando o usuário pedir "atualize todos os repositórios", "atualize os projetos", "dê pull em tudo" ou "traga tudo da origem".
---

# Atualizar os repositórios

Script: `node "<pasta desta skill>/scripts/atualizar.mjs" <ver|atualizar> [--so <pasta,pasta>] [--pasta <projetos>]`. Procura os
repositórios até 3 níveis abaixo da pasta dos projetos (`.pasta-projetos` do `claude-skills`, ou `C:\Projetos`) e trata 8 ao mesmo
tempo. Sai com 1 quando há `AVISO`, o que não é falha: leia os avisos.

## 1. Atualizar

Antes, atualize o `claude-skills` (`git fetch` e `git pull --ff-only`), para usar as escolhas feitas em outra máquina. Depois rode
`atualizar`; `ver` só busca a origem e mostra o que mudaria, para quando o usuário quiser conferir antes.

O que o script garante:

- branch atrás da origem avança direto; com commits não enviados, não é alterado;
- origem reescrita (rebase feito em outra máquina) é alinhada só quando tudo o que há no branch local já esteve publicado; o hash
  anterior aparece na saída;
- alterações sem commit são mantidas, e nesse caso o checkout não muda de branch;
- fetch com falha ou rebase/merge em andamento: o repositório não é tocado.

**Regra geral do usuário**: onde existir `gm/projeto`, na máquina ou na origem, ele é atualizado (criado, se preciso) e o último
checkout fica nele, mesmo que a configuração diga outro.

## 2. Tratar os avisos

| Aviso | O que fazer |
|---|---|
| `SEM CONFIGURACAO` | Passo 3 para esse repositório. |
| `FORA DA CONFIGURACAO` | Pergunte se o branch entra em `Da máquina`. |
| `ORFAO` | Mostre os commits que só existem na máquina (`git log <branch> --not --remotes=origin`) e pergunte antes de apagar. Autorizado: `git branch -D <branch>`, informando o hash, e tire o branch da configuração (se era o `Checkout`, pergunte o novo). |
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
- `Atualizar: não` deixa o repositório fora da rotina.

Depois rode `atualizar --so <pasta>` e siga as regras do `claude-skills` (LF, commit com a `texto-commit` e push).

## 4. Relatório

O que avançou, os branches criados ou alinhados (com o hash anterior), os repositórios que falharam e o que ficou pendente.
