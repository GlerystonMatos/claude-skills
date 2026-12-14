# Analisar NT da SEFAZ — emissor-veica

Configuração lida pela skill global `analisar-nt-sefaz`.

## O que o projeto emite

- CT-e (modelo 57) normal, complementar e substituto; CT-e Simplificado; modais rodoviário (01) e multimodal (06). Aéreo e anulação
  são bloqueados em `CteValidacao`. Não emite CT-e OS (67), GTV-e nem os modais aquaviário, ferroviário e dutoviário.
- MDF-e 3.00 rodoviário, com eventos de cancelamento, encerramento e inclusão de condutor; cancelamento e carta de correção do CT-e.
- Eventos do tomador (ex.: apropriação de crédito presumido) não se aplicam: quem emite pela API é o transportador.

## Onde conferir

- Schemas: `<projetos>\ACBr_Original\Exemplos\ACBrDFe\Schemas\CTe` e `\MDFe` (os do emissor Lazarus, em
  `<projetos>\emissor-lazaros\bin\SCHEMAS`) e `ACBrLib\CTe\Schemas`, `ACBrLib\MDFe\Schemas` (os do teste de XSD, que podem vir atrás).
- ACBr do emissor: `<projetos>\emissor-lazaros\bin\ACBr\Fontes` (cópia de `<projetos>\ACBr_Original\Fontes`); change-log em
  `ACBrDFe\ACBrCTe\ACBrCTe-change-log.txt` e `ACBrDFe\ACBrMDFe\ACBrMDFe-change-log.txt` (Latin-1); leitor e escritor em
  `ACBrDFe\ACBrCTe\Base\ACBrCTe.XmlReader.pas`/`.XmlWriter.pas` e, para IBS/CBS, `ACBrDFe\ACBrDFe.RTC.XmlWriter.pas`. Opções
  configuradas em `<projetos>\emissor-lazaros\src\uconfiguraacbr.pas`.
- C#: `Veica.Domain\Dto` (contrato e regex), `Veica.Domain\Entities`, `Veica.Service\Utils\CteXml.cs`, `MdfeXml.cs`,
  `CteValidacao.cs`.
- NTs: o usuário costuma juntar as do ano numa pasta (ex.: `Downloads\NT`).

## Relatório

`<projetos>\relatorio-nt-emissor-veica-<AAAA-MM-DD>.md`, para quem integra com a API (programas que emitem pela `Emissor.Api`):
campos do contrato JSON com o nome do DTO, não a tag. Depois de implementar, valide com a skill `validar-xml-dfe`.
