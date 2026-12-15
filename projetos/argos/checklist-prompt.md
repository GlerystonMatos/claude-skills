# Checklist dos pedidos — Argos

Configuração lida pela skill global `checklist-prompt`.

- **Arquivo**: `checklist-validacao-<branch>.md` na raiz (hoje `checklist-validacao-gm-projeto.md`), com `/` do branch trocada por `-`.
- **Caminho das telas** pelo menu do Argos (ex.: "Configurações → Geral → Resumo") e, no Painel administrativo, pela aba
  (ex.: "Painel → Backup e dados → Todos os dados").
- **Tela, ação ou rota que mudou de lugar ou saiu**: antes de incluir os itens novos, procure no checklist os itens `[ ]` antigos que
  citam o caminho anterior e troque-os pelo comportamento atual (ou remova, se o item novo já cobre). Não altere os itens `[x]`
  marcados pelo usuário antes de limpá-los.
- Mudança que passa por migração: um item com o id do passo (`00NN-…`) e a cópia `MigracaoCopia_<nome>` esperada no log.
- O que depende de produção, Cloud Run, conta Google real ou loja da extensão leva **(só você)**; o que foi testado com a skill
  `api-teste` leva `(conferido no ambiente de teste)`.
