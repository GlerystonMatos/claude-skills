# Validar XML de DF-e — emissor-veica

Configuração lida pela skill global `validar-xml-dfe`. O C# monta o XML (`Veica.Service/Utils/CteXml.cs`, `MdfeXml.cs`) e o
`<projetos>\emissor-lazaros` carrega e regenera pelo ACBr antes de assinar.

## Gerar os XMLs

```bash
VEICA_XML_SAIDA="<scratchpad>/xml" dotnet test Veica.NUnitTest/Veica.NUnitTest.csproj --filter "FullyQualifiedName~Veica.NUnitTest.Utils"
```

A `ValidadorXsd` grava um arquivo por teste (nome do teste) quando a variável existe. Os testes já validam no XSD da ACBrLib
(`ACBrLib\CTe\Schemas`, `ACBrLib\MDFe\Schemas`); o passo 2 da skill valida também nos schemas do Lazarus.

## Schemas, ACBr e DLLs

- Schemas do emissor: `<projetos>\emissor-lazaros\bin\SCHEMAS\CTe\4.00` e `...\MDFe\3.00` (cópia de
  `<projetos>\ACBr_Original\Exemplos\ACBrDFe\Schemas`).
- Fontes do ACBr do emissor: `<projetos>\emissor-lazaros\bin\ACBr\Fontes` (cópia de `<projetos>\ACBr_Original\Fontes`).
- DLLs nativas (libxml2, OpenSSL, 32 bits): `ACBrLib\x86` deste repositório.
- Opção do emissor (`src/uconfiguraacbr.pas`): `gibscbs=pelasregras`.

## Diferenças conhecidas (ignorar)

```
--sem-acentos --ignorar "/cDV=" --ignorar "/cCT=" --ignorar "/cMDF=" --ignorar "inf(Cte|MDFe)@Id="
--ignorar "/xNome=CTE? ?-?E? ?EMITIDO EM AMBIENTE DE HOMOLOGACAO" --ignorar "ICMSUFFim/[^=]*=0\.00$"
--ignorar "Entrega/sem(Data/tpPer|Hora/tpHor)=0$"
```

- A chave das fixtures é fictícia: o ACBr recalcula `cCT`/`cMDF`, `cDV` e o `Id`.
- Em homologação, o ACBr troca `xNome` de remetente, destinatário, expedidor, recebedor e tomador pelo texto da SEFAZ.
- O ACBr completa `ICMSUFFim` com zeros, `Entrega` sem data com `semData`/`semHora`, `cPais` 1058 do tomador e alíquotas do IBS/CBS
  com 4 casas; tira `vTotDFe` zerado.
- MDF-e: a fixture "campos obrigatórios" não tem `emit/IE` nem `xSeg` (erro de fixture), e o ACBr não lê o CNPJ/CPF de `infResp`
  (comportamento antigo do ACBr).
- Com `gCompraGov/pRedutor` > 0, o ACBr grava o `gRed` no IBS da UF, no IBS do município e na CBS (zerado, se não vier). Por isso o
  C# exige o `GRed` nos três grupos quando há redutor.
- CT-e Simplificado com vários itens (`Dets`): cada `det` tem o seu IBSCBS, e o ACBr mantém os itens e os totais somados.
- Diferença fora dessa lista é para analisar. Exemplo já corrigido: MEI (CRT 4) com IBSCBS ganhava `gIBSCBS` zerado (rejeição 1107);
  hoje o C# não grava o IBSCBS para MEI.
