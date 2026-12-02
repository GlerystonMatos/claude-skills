# Antes do commit — narota-emissor

Itens específicos lidos pela skill global `antes-do-commit`. Emissor .NET de CT-e/MDF-e (`NaRota.sln`) que chama o `../emissor-lazarus`.

**Relacionados**: `../api-v2` (quem chama este emissor) e `../emissor-lazarus` (ACBr).
**Espelho de tipos**: `NaRota.Domain/Dto` × DTOs que a api-v2 envia; o JSON montado para o Lazarus × o que o Lazarus lê.

## Itens específicos

1. **XML do CT-e/MDF-e** mudou (`NaRota.Service/Utils`)? Ordem dos nós conforme o leiaute da SEFAZ e teste em `NaRota.Tests`.
2. **Datas**: enviadas sem fração de segundo e com o fuso `-03:00`.
3. **Migration** do emissor nova: avisar que é aplicada à mão.

## Finais de linha

CRLF (`.editorconfig`), salvo os poucos arquivos versionados em LF: manter o de cada arquivo. O `sed -i` do Git Bash converte CRLF
em LF.

## Validação

`dotnet build NaRota.sln` (sem warnings novos) e `dotnet test NaRota.Tests`.
