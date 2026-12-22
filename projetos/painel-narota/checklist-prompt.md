# Checklist dos pedidos — painel-narota

Configuração lida pela skill global `checklist-prompt`.

- **Arquivo**: `docs/checklist-validacao.md`, um só para todos os branches (o `CLAUDE.md` do projeto só aceita `README.md`,
  `CHANGELOG.md` e `CLAUDE.md` na raiz). Ele está listado no índice `docs/README.md`.
- **Todo item começa pelo caminho em negrito**, do menu lateral até o ponto a conferir (menu → tela → aba ou etapa → botão ou campo),
  com os rótulos exatos da tela: `**Operacional → Documentos → aba CT-e → ⋮ → Ver detalhe**: ...`. Confira os rótulos do menu em
  `sidebar.component.ts`. Caminho longo que se repete ganha um nome no início do arquivo ("CT-e da rota", "MDF-e da rota").
- Item antigo sem caminho ganha o caminho na próxima atualização do checklist.
- Item de documento fiscal que só a SEFAZ confirma (autorização, rejeição) diz "Autorizado pela SEFAZ" e fica `[ ]` até o usuário
  conferir em homologação.
