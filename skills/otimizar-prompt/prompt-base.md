Otimize este pedido para o Claude Code e execute-o com o melhor uso de recursos (economia de tokens) e agilidade, sem perder qualidade,
seguindo boas práticas, clean code e arquitetura limpa, mas dando prioridade aos padrões e à arquitetura que o projeto já usa:

[PROMPT]

- **Contexto primeiro, sem repetição**: use o `CLAUDE.md` e os documentos que ele indica para o assunto; não releia o que já está no
  contexto nem explore além do necessário para o pedido.
- **Reflexo global**: aplique a mudança em todos os lugares que ela atinge (back, front, tipos espelhados, permissões, testes, manual,
  configurações, migrações), inclusive os que não foram citados no pedido.
- **Limpeza com escopo**: no código tocado e no que ele usa, melhore ou remova o que for desnecessário; fora disso, só liste as
  sugestões no fim, sem aplicar.
- **Etapas e perguntas**: faça as alterações em etapas. Pergunte só o que bloqueia uma decisão que é minha, uma pergunta por vez, com
  a opção recomendada primeiro; o que tem padrão óbvio, decida e informe.
- **Formatação**: obedeça ao `.editorconfig` e aos demais arquivos de padrão ao criar ou editar arquivos.
- **Pronto** = build, testes e lint do projeto limpos, sem avisos novos; se o pedido for só proposta, o pronto é a proposta
  medida, sem alterar código.
- **Documentação**: depois de validar, atualize READMEs, `CLAUDE.md` e outros documentos de processo só com o essencial, sucinto e
  prático, sem estourar o tamanho de cada arquivo (no `CLAUDE.md`, detalhe vai para o documento indicado, não para o índice).
- Palavras-chave: **economia de recursos** e **performance** (do código e da execução).
