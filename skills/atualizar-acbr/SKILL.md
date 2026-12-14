---
name: atualizar-acbr
description: Atualiza o ACBr de um projeto Delphi que compila um pacote de DCUs do ACBr para outros projetos (ex.: ACBrCteMdfe, em SVN) — traz o ACBr oficial para a revisão escolhida, acha as personalizações do ACBr da empresa comparando-o com o oficial da última sincronização e as reaplica por merge de 3 vias (documentando no log de alterações), compila as DCUs, versiona o que entrou e saiu, cria a tag da versão e atualiza os projetos que consomem as DCUs (scripts de importação, schemas, units obsoletas) até compilarem. Pede confirmação antes de cada commit e da tag; nos consumidores não faz commit. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/atualizar-acbr.md). Use quando o usuário pedir "atualizar o ACBr", "gerar nova tag do ACBr", "seguir o Leia.txt", "nova versão das DCUs do ACBr" ou chamar /atualizar-acbr.
argument-hint: "[revisão do ACBr oficial; padrão: HEAD]"
---

# Atualizar ACBr

Leva o ACBr oficial para uma revisão nova sem perder as personalizações da empresa e publica as DCUs compiladas como tag.
O passo a passo do projeto (pastas, `.dproj`, nomes de commit e tag, consumidores) vem da configuração; esta skill diz como
fazer cada passo com segurança.

## Configuração

Na raiz do projeto (git ou SVN), rode
`node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" atualizar-acbr`. Sem configuração,
leia o roteiro do projeto (ex.: `Leia.txt`) e proponha criar `projetos/<repo>/atualizar-acbr.md` com: as cópias do ACBr oficial e
da empresa, o projeto e a configuração de compilação, a pasta das DCUs e o que mais entra nela, o arquivo de versão, as mensagens de
commit e tag, o log de personalizações e os consumidores.

## Regras

- **SVN**: use o `svn` do TortoiseSVN (`C:\Program Files\TortoiseSVN\bin\svn.exe`); o do PATH pode ser antigo demais para a cópia de
  trabalho (`E155021`). Mensagens de commit com `-F <arquivo> --encoding utf-8`, nunca `-m` com acento.
- **Nada vai ao servidor sem um "sim"**: mostre o resumo (arquivos alterados/novos/removidos, personalizações, mensagem) e pergunte
  antes de cada commit e da tag. Nos projetos consumidores, só altere e valide; o commit é do usuário.
- **Finais de linha e codificação**: não edite com `sed -i` no Git Bash (tira os CR). Edite com Node lendo em `latin1` e grave os
  mesmos bytes; arquivo cujo índice git é LF e a cópia local CRLF (diferença antiga) fica como o índice, para o diff mostrar só a mudança.
- **Scripts `.bat`**: rode com `scripts/rodar-bat.ps1 -Bat <caminho> -Log <scratchpad>\x.log` (roda na pasta do `.bat`, sem
  travar no `pause`, com o svn do TortoiseSVN no PATH). Chamar o `.bat` só pelo nome falha com `NoDefaultCurrentDirectoryInExePath`.
- Arquivos temporários (comparação, merges, logs) no scratchpad, nunca dentro dos repositórios.

## Passo a passo

1. **Estado**: `svn info` e `svn status` das cópias do projeto, do ACBr oficial e do ACBr da empresa (precisam estar limpas; se não,
   pare e mostre). Leia a versão atual (arquivo de versão e última tag), o HEAD do oficial e o log recente do ACBr da empresa: a
   **revisão-base** é a do último "Atualização dos arquivos da versão N" dele, que pode ser de outra pessoa e diferente da versão do
   projeto. Mostre e pergunte a revisão alvo (padrão: HEAD na hora; ela vira o número da versão e da tag).
2. **Personalizações**: `svn update -r <base>` na cópia oficial e
   `node <pasta desta skill>/scripts/personalizacoes.mjs --oficial <oficial> --tel <empresa> --saida <scratchpad>/personalizacoes`.
   Mostre os arquivos `alterado` com o diff (`diff -u --strip-trailing-cr base/x tel/x`), compare com o log de personalizações e
   separe o que é ruído (`.bak`, artefatos de build que o oficial versiona e a empresa não). Personalização nova, sem autor no log:
   procure no `svn log` do arquivo quem fez e por quê.
3. **Oficial novo**: `svn update -r <alvo>` na cópia oficial e
   `robocopy <oficial> <empresa> /MIR /XD .svn /R:1 /W:1 /NFL /NDL /NP` (códigos 0–7 são sucesso).
4. **Reaplicar**: `node <pasta desta skill>/scripts/reaplicar.mjs --tel <empresa> --personalizacoes <scratchpad>/personalizacoes`.
   Situações: `aplicado`/`mesclado`/`restaurado`/`removido-de-novo` (ok), `incorporado-pelo-oficial` (a personalização entrou no
   oficial: tire do log), `conflito:N` (marcadores `<<<<<<< oficial-novo` / `>>>>>>> empresa` no arquivo) e `decidir:...`. Resolva cada
   conflito lendo os dois lados — mantenha a intenção da personalização sobre o código novo do oficial — e, se a escolha não for
   óbvia, pergunte. Confira que não sobrou marcador e mostre o diff final oficial × empresa de cada arquivo personalizado.
5. **Log de personalizações**: reescreva com cada arquivo, o que muda, o motivo, o autor e a revisão conferida; registre as
   personalizações incorporadas pelo oficial e o ruído conhecido.
6. **Versionar a empresa**: `svn add --force .`, `svn delete` de cada `!` (caminhos com espaço: `cut -c9- | tr '\n' '\0' | xargs -0`).
   Pasta que ficou sem arquivo nenhum não entra.
7. **DCUs**: apague os arquivos da pasta de saída (não a pasta), rode o script de cópia (`.inc`, `.dfm`, `.dcr`) e compile com Build
   completo pela skill `compilar-delphi` (`scripts/compilar.ps1 -Alvo Build`, configuração da compilação do projeto). As DCUs que usam
   bibliotecas de terceiros (ex.: FortesReport no boleto) têm de ser compiladas com **a mesma versão que o consumidor usa**, senão ele
   dá `F2051 Unit X was compiled with a different version of Y`. Pergunte qual biblioteca usar (a configuração diz o padrão de cada
   consumidor) e passe-a com `-CaminhoExtra`, sem mexer no `.dproj` nem no Library Path do IDE. Erro no evento
   pós-build ou no script de cópia com caminho fixo de outra máquina: troque por caminho relativo (`%~dp0`, `$(MSBuildProjectDirectory)`)
   e avise. Erro de unit não achada: a unit saiu do caminho de busca; inclua no `.dpr` com caminho, como os outros projetos fazem, e avise.
8. **Versionar o projeto**: `svn status` da pasta de saída — adicione as DCUs novas, remova as que sumiram, apague `Vcl.*` e o
   executável (nunca versionados). Atualize o arquivo de versão no formato atual.
9. **Commits e tag** (com confirmação, nesta ordem): commit no ACBr da empresa, commit no projeto, tag por
   `svn copy <url>/trunk/<saída>@<rev> <url>/tags/<padrão>` (cópia no servidor, da revisão do commit). Depois `svn update` das tags
   locais em profundidade total (`--set-depth infinity` na tag nova, se a pasta `tags` estiver parcial).
10. **Consumidores** (cada um da configuração, sem commit):
    - troque a tag antiga pela nova nos scripts de importação e rode o de desenvolvimento;
    - a pasta de destino do `svn export --force` acumula DCUs de versões antigas: apague os arquivos e exporte a tag de novo, para a
      pasta ficar igual à tag (DCU antiga esconde unit que saiu do ACBr);
    - rode o script que copia schemas e arquivos de serviço do ACBr;
    - compile com Build cada projeto do consumidor que usa o ACBr (na configuração de compilação que tem o caminho de busca). Unit
      que sumiu do pacote: veja nos fontes do ACBr se ficou `deprecated` e qual a substituta (o próprio aviso diz) ou qual unit nova a
      substituiu, e troque no `uses`; propriedade renomeada (ex.: `CNPJ` → `CNPJCPF`, `ProtMDFe` → `ProtDFe`): copie o uso que o
      projeto principal já faz. Mudança que não seja renomeação: mostre antes de mudar.
    - F2051 no consumidor depois de tudo isso: a biblioteca de terceiros do passo 7 não é a dele. Recompile as DCUs com a certa,
      teste primeiro no scratchpad (`/p:DCC_DcuOutput` e exportando para a pasta do consumidor), e só então refaça commit e tag (tag já
      criada: pergunte se apaga e recria).
11. **Relatar**: revisões e tag criadas, personalizações (reaplicadas, incorporadas, conflitos resolvidos), arquivos alterados nos
    consumidores (sem commit) e o que fica com o usuário: os passos manuais da configuração (ex.: DevOps, validação de emissão).
