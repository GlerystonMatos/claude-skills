# Criar pull request — Cargas

Configuração lida pela skill global `criar-pull-request`.

- **Destinos** (pergunte sempre, com estas opções):
  - `suporte` — correções e chamados de suporte (branches `<iniciais>/sup/...`, `gm/TEL<número>`); recomendado quando o branch saiu
    dele.
  - `dev` — branch principal, para desenvolvimento novo. Um branch que saiu do `suporte` leva junto os commits do `suporte` que ainda
    não estão no `dev`: avise.
- **Título**: o do commit, no padrão `TEL - <número> - <Cliente> - <descrição>` (o cliente pode faltar, como em parte do histórico);
  sem chamado, um resumo simples.
- **Como testar**: o código Delphi depende do FortesLib e do ACBr, que não ficam no repositório; se não compilou na máquina, peça para
  compilar o projeto alterado no Delphi XE6. Quando mudar integração do `CaEnvioOcorrencia`, cite os JSON gravados em `Envio\` e
  `Retorno\` do `DiretorioArquivos`.
- **Revisores habituais** no `suporte`: `joel-nogueira-veica` e `atavaresleite`.
- **Label de abertura**: `Aguardando Revisão`. As demais (`Em Revisão`, `Revisado`, `Precisa de Correção`, `Falta Rebase`,
  `Unificar Commits`, `Em Homologação`, `Homologado`, `Liberado`...) marcam as etapas seguintes do cartão e não entram na abertura,
  salvo pedido.
