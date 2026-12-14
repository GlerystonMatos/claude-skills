---
name: validar-xml-dfe
description: Valida a montagem do XML de CT-e, CT-e Simplificado e MDF-e de um projeto que emite pelo ACBr Pascal — gera os XMLs das fixtures, valida no XSD (com o bloco do modal), passa cada um pelo ACBr do emissor (carrega e gera de novo, como o emissor faz antes de assinar), valida o resultado no XSD e compara campo a campo o que o ACBr descartou, alterou ou acrescentou, separando o esperado (acentos, dígito e código recalculados, zeros completados) do que vira rejeição ou perda de dado. Scripts em PowerShell (XSD), Node (comparação) e Pascal (round-trip pelo ACBr). Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/validar-xml-dfe.md). Use depois de mexer no montador de XML de CT-e/MDF-e, ao atualizar o ACBr ou os schemas, ou quando o usuário pedir "valide o XML no XSD", "veja o que o ACBr faz com o XML" ou "valide a montagem do CT-e/MDF-e".
argument-hint: "[cte|mdfe|tudo] [opção do ACBr, ex.: gibscbs=pelasregras]"
---

# Validar XML de DF-e (XSD + round-trip pelo ACBr)

## 0. Configuração

Na raiz do projeto, rode `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" validar-xml-dfe`.
A configuração diz como gerar os XMLs, onde ficam os schemas e as fontes do ACBr **que o emissor usa**, as DLLs nativas, as opções do
ACBr configuradas no emissor e as diferenças já conhecidas a ignorar. Sem configuração, descubra isso no projeto e, ao final, proponha
gravar `projetos/<repositorio>/validar-xml-dfe.md` (só com aprovação, seguindo as regras do `claude-skills`).

Tudo o que for gerado vai para o scratchpad (ou uma pasta temporária), nunca para o projeto.

## 1. Gerar os XMLs

Pelo comando da configuração (em geral os testes do montador com uma variável que grava cada XML numa pasta). Confira que saiu um
arquivo por cenário; cenário sem arquivo é teste que não chega ao XML.

## 2. XSD do XML montado

`powershell -NoProfile -ExecutionPolicy Bypass -File <scripts>/validar-xsd.ps1 -Pasta <xml> -SchemasCTe <pasta> -SchemasMDFe <pasta>`

Escolhe o schema pela raiz (CTe, CTeSimp, MDFe) e pela versão do `infCte`/`infMDFe`, valida o modal à parte e ignora Signature e
`infCTeSupl`/`infMDFeSupl`. Use os schemas da versão do ACBr do emissor, que são os que ele usa ao validar antes de enviar. Erro aqui
é do montador (ordem, formato, obrigatório) ou da fixture (dado inválido no teste); diga qual.

## 3. Round-trip pelo ACBr

1. Compile uma vez por versão do ACBr:
   `powershell -NoProfile -ExecutionPolicy Bypass -File <scripts>/compilar-roundtrip.ps1 -FontesACBr <Fontes> -Saida <pasta> -PastaDlls <dlls>`
   (lazbuild do Lazarus em `C:\lazarus`, ou `-Lazarus <pasta>`). Erro de unit não encontrada depois de atualizar o ACBr: a pasta nova
   também precisa entrar no `.lpi` do emissor.
2. `<pasta>/roundtrip-acbr.exe <pasta_xml> <pasta_regenerado> [gibscbs=pelasregras|somente|sempre]`, com as mesmas opções do
   emissor. Os dois argumentos são pastas (com um arquivo no lugar, ele cria uma pasta com o nome do arquivo); para rodar só alguns
   cenários, copie-os para uma pasta à parte.
3. Valide `<pasta_regenerado>` no XSD como no passo 2: o que o ACBr gera é o que vai para a SEFAZ.

## 4. Comparar

`node <scripts>/comparar-xml.mjs <pasta_xml> <pasta_regenerado> --sem-acentos --ignorar <regex>...`, com as regex das diferenças
conhecidas da configuração. No Git Bash, regex que começa com `/` é convertida em caminho do Windows: rode com `MSYS_NO_PATHCONV=1`,
e aí passe também o script e as pastas com a letra da unidade (`C:/...`), porque `/c/...` deixa de ser convertido.

Classifique cada diferença que sobrar:
- **Esperada**: formatação (casas decimais), valor padrão que o ACBr completa sem mudar o sentido.
- **Perda**: campo do XML que some. O ACBr do emissor não conhece a tag; ela só funciona depois de atualizar o ACBr.
- **Acréscimo que muda o documento**: grupo ou valor que o ACBr inclui por regra própria (ex.: grupo zerado). Confira na NT se a
  SEFAZ rejeita; se rejeitar, corrija no montador ou na validação do projeto, não no ACBr.

## 5. Resultado

Tabela por cenário: XSD do montado, XSD do regenerado e diferenças que não são esperadas, cada uma com a causa e a ação sugerida.
Pergunte antes de mudar o comportamento da API, uma decisão por vez. Depois de corrigir, rode de novo do passo 1 e os testes do projeto.
