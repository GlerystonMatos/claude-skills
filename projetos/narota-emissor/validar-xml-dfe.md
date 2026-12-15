# Validar XML de DF-e — narota-emissor

Configuração lida pela skill global `validar-xml-dfe`. O C# monta o XML (`NaRota.Service/Utils/CteXml.cs`, `MdfeXml.cs`) e o
`../emissor-lazarus` carrega e regenera pelo ACBr antes de assinar.

## Gerar os XMLs

```bash
NAROTA_XML_SAIDA="<scratchpad>/xml" dotnet test NaRota.Tests --filter "FullyQualifiedName~XmlTests"
```

A `ValidadorXsd` grava um arquivo por teste (nome do método) quando a variável existe. Apague `XmlCteXsdDetectaErroTest.xml`: o
teste desordena o XML de propósito. Os testes já validam no XSD da ACBrLib (`ACBrLib\CTe\Schemas`, `ACBrLib\MDFe\Schemas`); o
passo 2 da skill valida também nos schemas do Lazarus.

## Schemas, ACBr e DLLs

- Schemas do emissor: `../emissor-lazarus/bin/SCHEMAS/CTe/4.00` e `.../MDFe/3.00` (cópia de
  `<projetos>\ACBr_Original\Exemplos\ACBrDFe\Schemas`).
- Fontes do ACBr do emissor: `../emissor-lazarus/bin/ACBr/Fontes` (cópia de `<projetos>\ACBr_Original\Fontes`).
- DLLs nativas (libxml2, OpenSSL, 32 bits): `ACBrLib\x86` deste repositório.
- Opção do emissor (`src/uconfiguraacbr.pas`): `gibscbs=pelasregras`.

## Diferenças conhecidas (ignorar)

```
--sem-acentos --ignorar "/cDV=" --ignorar "/cCT=" --ignorar "/cMDF=" --ignorar "inf(Cte|MDFe)@Id="
--ignorar "/xNome=CTE? ?-?E? ?EMITIDO EM AMBIENTE DE HOMOLOGACAO" --ignorar "ICMSUFFim/[^=]*=0\.00$"
--ignorar "enderToma/cPais=1058$" --ignorar "toma4/enderToma/CEP=00000000$"
--ignorar "compl/Entrega/sem(Data/tpPer|Hora/tpHor)=0$"
```

- A chave das fixtures é fictícia: o ACBr recalcula `cCT`/`cMDF`, `cDV` e o `Id`.
- Em homologação, o ACBr troca `xNome` dos participantes pelo texto da SEFAZ.
- O ACBr completa `ICMSUFFim` com zeros, `cPais` 1058 e CEP zerado do tomador; tira `vTotDFe` zerado.
- Sem previsão de entrega o C# não grava `Entrega` (o grupo é opcional); o ACBr acrescenta `semData`/`semHora` com 0 (sem data definida).
- MDF-e: a fixture "campos obrigatórios" não tem `emit/IE` nem `xSeg` (erro de fixture), e o ACBr não lê o CNPJ/CPF de `infResp`.
- ACBr oficial: no CT-e Simplificado de substituição (`tpCTe` 6) o `Ler_Total` não lê `total/vTotDFe` (só no `tpCTe` 5). O
  emissor-lazarus repõe o valor no serviço (`utotaldfe`), mas o round-trip usa o ACBr puro: a perda de `total/vTotDFe` no cenário
  `tpCTe` 6 (`XmlCteSimplificadoTest_2`) é esperada. Se sumir também no `tpCTe` 5, é regressão.
- Diferença fora dessa lista é para analisar.
