# Validar XML de DF-e — Cargas

Configuração lida pela skill global `validar-xml-dfe`. O Cargas32 monta o XML (`cargas/Fontes/KrXmlCTe.pas`, `KrXmlMDFe.pas`),
carrega no ACBr (DCUs da FortesLib, compiladas de `<projetos>\ACBr\Fontes`) e o ACBr gera de novo ao assinar.

## Gerar os XMLs

O montador lê o banco (`CNH`, `EMP`...) e não há teste que grave o XML. Use as fixtures desta configuração, que seguem as tags que o
`KrXmlCTe`/`KrXmlMDFe` gravam (inclusive o que o Cargas grava fora do schema e o ACBr corrige):

```bash
node "<central>/projetos/cargas/validar-xml-dfe/scripts/gerar-fixtures-cte.mjs" "<scratchpad>/xml"
node "<central>/projetos/cargas/validar-xml-dfe/scripts/gerar-fixtures-mdfe.mjs" "<scratchpad>/xml"
```

Cenários do CT-e: CRT 3 com e sem IBS/CBS, CRT 1 e 2 sem regime regular (`gTribSN`), CRT 3 com `tpRegimeIBSCBS` 2, 3 e 4, CRT 1 com
regime 1, MEI, emissão em 2027 (`vTotDFe` com IBS e CBS) e Simplificado (IBSCBS no `det` e `IBSCBSTot`). MDF-e: com CT-e, com e sem
`infPag`. Ao mudar o montador, ajuste o gerador para continuar igual ao que o Cargas grava (confira os `MontaNo*`).

Não grave colunas nem dados no banco de testes compartilhado para gerar XML.

## Schemas, ACBr e DLLs

- Schemas: `Gera_Atualizador_Cargas\SCHEMAS\CTe\4.00` e `...\MDFe\3.00` deste repositório (os que vão para o cliente).
- Fontes do ACBr do Cargas: `<projetos>\ACBr\Fontes` (mesma revisão da tag de DCUs do `ImportFortesLib.bat`).
- DLLs nativas (libxml2, OpenSSL, 32 bits): `<projetos>\emissor-veica\ACBrLib\x86`.
- Opção do Cargas (`KrCTeImpl.ConfiguraCTe`): `gibscbs=pelasregras`.

## Diferenças conhecidas (ignorar)

```
--sem-acentos --ignorar "/cDV=" --ignorar "/cCT=" --ignorar "/cMDF=" --ignorar "inf(Cte|MDFe)@Id="
--ignorar "/xNome=CTE? ?-?E? ?EMITIDO EM AMBIENTE DE HOMOLOGACAO" --ignorar "/rem/xNome=" --ignorar "/dest/xNome="
--ignorar "/toma/xNome=" --ignorar "/toma0?3/toma=" --ignorar "det@nItem=" --ignorar "/p(IBSUF|IBSMun|CBS)="
--ignorar "Entrega/sem(Data/tpPer|Hora/tpHor)=0$" --ignorar "enderToma/cPais=1058$" --ignorar "seg/infResp/CNPJ="
```

- O XML montado não passa no XSD e isso não é erro novo: o Cargas grava `toma03` (o ACBr troca por `toma3`), `vIBS` depois do `gCBS`
  e `nItem="001"` no Simplificado (o ACBr grava `1`). Valide sempre o regenerado, que é o que vai para a SEFAZ.
- Em homologação o ACBr troca `xNome` de remetente, destinatário e tomador pelo texto da SEFAZ; grava as alíquotas do IBS/CBS com 4
  casas; completa `Entrega` sem data e o `cPais` do tomador.
- MDF-e: o ACBr descarta `seg/infResp/CNPJ` com `respSeg=1` (opcional nesse caso).
- Diferença fora dessa lista é para analisar: tag nova que some (ACBr sem suporte) ou grupo que o ACBr inclui por regra própria.
