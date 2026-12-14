# Antes do commit — emissor-veica

Itens específicos lidos pela skill global `antes-do-commit`. API .NET que monta o XML de CT-e/MDF-e e o emite pelo
`<projetos>/emissor-lazaros` (ACBr Pascal).

**Relacionados**: `<projetos>/emissor-lazaros` (carrega o XML no ACBr e o regenera ao assinar). Campo novo do leiaute que o ACBr de
lá não conhece é descartado sem erro: confira o `ACBrCTe.XmlWriter.pas`/`ACBrMDFe.XmlWriter.pas` dele e avise no relatório se o
emissor precisar acompanhar.

## Itens específicos

1. **Montagem do XML** mudou (`Veica.Service/Utils/CteXml.cs`, `MdfeXml.cs`)? Campo no DTO e na entidade, `CreateMap` se houver
   classe nova, tag na ordem do XSD e teste em `Veica.NUnitTest/Utils/*XmlTest.cs` (que valida no XSD). Mudança grande: skill
   `validar-xml-dfe` (round-trip pelo ACBr do Lazarus).
2. **Contrato com o integrador** mudou (campo novo, regra de validação, campo que passa a ir ou deixar de ir no XML)? Atualize o
   relatório das NT mais recente em `<projetos>/relatorio-nt-emissor-veica-*.md` e o `CLAUDE.md`. Campo novo é sempre opcional:
   quem não o envia continua emitindo como antes.
3. **Versão**: com mudança de código, suba o `Version` com a skill `incrementar-versao` uma vez por branch de trabalho (não suba de
   novo se a versão atual ainda não estiver em `origin/hom`).

## Finais de linha

CRLF (`.editorconfig`). O `sed -i` do Git Bash converte CRLF em LF: edite com Node ou `perl -pi` e confira com `git ls-files --eol`.

## Validação

`dotnet build Veica.sln` (0 warnings) e `dotnet test Veica.sln`.
