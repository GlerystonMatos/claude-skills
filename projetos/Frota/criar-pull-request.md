# Criar pull request — Frota

Configuração lida pela skill global `criar-pull-request`. Vale para os dois clones do repositório (`Frota`, linha D7, e `FrotaXE6`,
linha XE6).

- **Destinos** (pergunte sempre, com estas opções):
  - `suportexe6` (no `FrotaXE6`) ou `suporte` (no `Frota`) — correções e chamados de suporte (branches `gm/<assunto>`,
    `<iniciais>/sup/...`); recomendado quando o branch saiu dele.
  - `masterxe6` (no `FrotaXE6`) ou `master` (no `Frota`) — desenvolvimento novo. Um branch que saiu do suporte leva junto os commits
    do suporte que ainda não estão nele: avise.
  - Nunca recomende cruzar as linhas: apontar um branch XE6 para `master` (ou um D7 para `masterxe6`) leva centenas de commits da
    outra linha.
- **Título**: o do commit, no padrão `TEL - <número> - <descrição>`; sem chamado, um resumo simples, com a versão do `.ver` entre
  parênteses quando houver (ex.: `Correções na integração com Atena (2.414.2.2)`).
- **Como testar**:
  - O código depende do `..\FortesLibXE6`, que não fica no repositório; se não compilou na máquina, peça para compilar o projeto
    alterado no Delphi.
  - Com script de banco novo (`Scripts/Update.sql` e `Scripts/UpdateMSSQL.sql`), peça para rodar o atualizador numa base Firebird
    2.5, numa Firebird 5.0 (migrada de uma base antiga) e numa SQL Server, citando o número do script.
  - Integração com o Atena: cite a tela "Administração > Utilitários > Central de Integração Atena".
- **Revisores habituais** no suporte: `joel-nogueira-veica` e `atavaresleite`.
- **Label de abertura**: `Aguardando Revisão`. As demais (`Em Revisão`, `Revisado`, `Precisa de Correção`, `Falta Rebase`,
  `Unificar Commits`, `Em Homologação`, `Homologado`, `Aguardando homologação no D7`, `Homologado D7`, `Liberado`...) marcam as
  etapas seguintes do cartão e não entram na abertura, salvo pedido.
