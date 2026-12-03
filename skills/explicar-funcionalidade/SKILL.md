---
name: explicar-funcionalidade
description: Analisa uma funcionalidade do sistema do repositório atual a partir do código (tela, botão, rotina, integração), documenta a análise na base de conhecimento do projeto (docs-kb, par público e -dev, com as regras de sigilo da doc-sync) e escreve, na pasta dos projetos, uma mensagem pronta para enviar ao cliente, sem termos técnicos, explicando o que a funcionalidade faz, de onde vêm os dados, o que é retornado ou preenchido e as dúvidas de negócio dele. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/explicar-funcionalidade.md), quando houver. Use quando o usuário pedir "documente essa análise na base de conhecimento", "gere a explicação/mensagem para enviar ao cliente", "explique para o cliente como funciona X" ou chamar /explicar-funcionalidade <funcionalidade>.
argument-hint: "<funcionalidade ou tela> [dúvidas do cliente]"
---

# Explicar funcionalidade (base de conhecimento + mensagem ao cliente)

## 0. Configuração

Na raiz do projeto, rode
`node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" explicar-funcionalidade`. A saída mostra o
`repositorio`, o `central` (raiz do `claude-skills`) e a configuração do projeto: onde fica a base de conhecimento, a pasta de saída da
mensagem e as particularidades. Sem configuração, siga os padrões abaixo e, ao final, proponha gravar
`projetos/<repositorio>/explicar-funcionalidade.md` com o que precisou descobrir (só com aprovação, seguindo as regras do `claude-skills`).

## 1. Analisar pelo código

1. Ache o ponto de entrada (botão, menu, evento, endpoint) pelo texto da tela, pelo hint ou pelo nome, e siga o fluxo até o fim:
   validações, chamadas externas (URL, serviço, biblioteca), o que é lido e gravado e as mensagens ao usuário.
2. Separe:
   - **Funcional**: para que serve, pré-condições, passos, dados preenchidos ou retornados, mensagens, limites.
   - **Técnico**: units, classes, métodos, tabelas, campos, URLs, configurações.
   - **Possíveis defeitos e riscos**: comportamento errado, falha sem aviso, código morto, segurança.
3. Sobre serviços de terceiros (API pública, órgão do governo), diga o que vem do código e o que é conhecimento geral sobre o serviço.
   Marque esse último como **Inferido (verificar)** e não afirme limites, preços ou campos sem conferir.
4. Responda às dúvidas de negócio do usuário: o que a funcionalidade informa e o que **não** informa. Neste último caso, diga de onde a
   informação viria (outro serviço, órgão, integração já existente no sistema).

## 2. Documentar na base de conhecimento

Siga a organização e o sigilo da skill `doc-sync` (leia o `docs-kb/README.md` do projeto):

1. Verifique se já existe um documento sobre o assunto (`grep` no `docs-kb/upload`). Se existir, atualize o par. Se não existir, crie
   o par `upload/suporte/<pasta>/<nome>.md` e `upload/desenvolvimento/<pasta>/<nome>-dev.md`, normalmente em `processos/`, com o
   front matter do padrão (sistema, módulo, tipo, fontes, commit = `git rev-parse HEAD`, categoria, confidencialidade).
2. **Público**: só o funcional, sem nomes de código, caminhos, URLs (fora das permitidas), defeitos, nomes internos ou de clientes.
   Pode citar o nome de serviços externos.
3. **-dev**: fluxo no código, campos, possíveis defeitos e melhorias sugeridas, e as fontes.
4. Marque cada afirmação com **(Confirmado no código)** ou **(Inferido (verificar))**. Corrija nos documentos existentes o que a
   análise mostrou estar desatualizado (ex.: tela que cita um fluxo que não existe mais) e ligue o par novo a eles.
5. Use os finais de linha dos arquivos da base (CRLF no padrão da `doc-sync`) e valide com `kb-tools.ps1 check` (script da `doc-sync`).
   Regenere só o índice (`kb-tools.ps1 readme`). **Não** rode o `finalizar`: ele marcaria como documentadas outras mudanças de código
   ainda pendentes. A lista de envio ao Drive é atualizada na próxima `doc-sync`. Diga ao usuário quais arquivos enviar.

## 3. Mensagem ao cliente

Escreva um arquivo `.txt` (UTF-8, pronto para colar em e-mail ou WhatsApp) na pasta de saída: `<projetos>` (o `.pasta-projetos` do
`claude-skills`), salvo outra indicação da configuração. Nome do arquivo: `mensagem-cliente-<assunto>.txt`.

- **Sem termos técnicos**: nada de nomes de classe, tabela, URL, código de erro interno ou defeito no código. Use a linguagem da tela
  (menus e botões como o cliente os vê).
- **Estrutura**: assunto; saudação genérica; seções numeradas com (1) para que serve e onde fica, (2) de onde vêm os dados, (3) o que é
  preenchido ou retornado, (4) e seguintes, uma para cada dúvida de negócio, respondida com sim ou não e explicação; despedida e
  "Atenciosamente," sem nome.
- Seja honesto sobre limitações que afetam o uso (ex.: "hoje o sistema não exibe essa informação; recomendamos conferir em ..."), sem
  prometer correção nem prazo.
- Não ponha nome, e-mail ou dados do usuário nem de outros clientes.

## 4. Relatório

Liste os documentos criados ou alterados (público e -dev), o caminho completo da mensagem, as pendências **Inferido (verificar)** e o
que o usuário precisa completar (nome do cliente na saudação, assinatura, envio ao Drive). Não faça commit no projeto, a menos que o
usuário peça.
