---
name: otimizar-prompt
description: Otimiza um pedido do usuário com base num prompt-base que evolui com o uso — coloca o pedido em [PROMPT], reescreve o conjunto como um prompt curto e completo para o Claude Code (economia de tokens, agilidade, padrões do projeto, reflexo global, perguntas uma por vez, documentação enxuta), mostra o resultado e pergunta se executa. A cada uso, sugere ajustes no prompt-base quando algo puder melhorar. Use quando o usuário chamar /otimizar-prompt <pedido> (no Codex, $otimizar-prompt <pedido>), pedir "otimize este pedido/prompt", "otimize e execute" ou "melhore o prompt-base".
---

# Otimizar prompt

## 1. Montar
- Leia `prompt-base.md`, na pasta desta skill, e coloque o pedido do usuário no lugar de `[PROMPT]`. Sem pedido, pergunte qual é e pare.
- Se houver configuração do projeto, acrescente-a: na raiz do projeto,
  `node "$(git -C "<pasta da skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" otimizar-prompt`. `SEM CONFIGURACAO` é
  normal aqui: siga sem propor criar.

## 2. Otimizar (barato: no máximo uma busca rápida, ex. `grep` por um nome citado)
- Reescreva o pedido em **Objetivo**, **Escopo** (o que entra e o que fica de fora), **Onde reflete** (camadas, arquivos ou documentos
  prováveis, pelo que o `CLAUDE.md` já diz) e **Critério de pronto**. Mantenha o que o usuário disse; não invente requisito.
- Junte as regras do prompt-base sem repetir o que o `CLAUDE.md` do projeto já obriga (ele está no contexto de qualquer jeito); cite
  só as que mudam a execução deste pedido. Resultado curto: tópicos, sem floreio.
- Ambiguidade que muda a implementação vira item **Dúvidas** no prompt (a execução pergunta uma por vez); não pergunte agora.

## 3. Mostrar e perguntar
- Mostre o prompt otimizado num bloco de código e pergunte (no Claude Code, `AskUserQuestion`; no Codex, em texto):
  **Executar** (recomendado), **Ajustar** (o usuário diz o quê; volte ao passo 2) ou **Não executar** (pare; o prompt fica para copiar).
- Junto, se este uso mostrou algo a melhorar no **prompt-base** (regra que faltou, ficou ambígua, se repetiu ou gastou à toa), sugira o
  ajuste com o trecho antes/depois. Nada a melhorar: não diga nada.

## 4. Executar
- Com **Executar**, siga o prompt otimizado como se fosse o pedido do usuário, com as regras do projeto e as skills que ele indicar
  (ex.: checklist no fim).

## 5. Melhorar o prompt-base
- Ajuste aprovado: edite `prompt-base.md` (LF, sem BOM), rode `git fetch` e `git pull --ff-only` no repositório das skills
  (`git -C "<pasta da skill>" rev-parse --show-toplevel`), gere a mensagem com a `texto-commit`, faça o commit e o push.
- Ajuste que só vale para um projeto vai para `projetos/<repo>/otimizar-prompt.md`, não para o prompt-base.
- Mantenha o prompt-base curto: ao incluir uma regra, veja se outra pode sair ou ser juntada.
