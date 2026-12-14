# Compilar Delphi — ACBrCteMdfe

Configuração lida pela skill global `compilar-delphi`.

- **Delphi**: XE6 (`-VersaoBds 14.0`), **Debug** (a configuração ativa do `.dproj`), Win32.
- **Projeto padrão**: `trunk/ACBrCTeMDFe.dproj`; DCUs e exe em `trunk/XE6`. O pós-build apaga o exe, então "executável não
  encontrado" depois de compilar sem erro é o esperado. Leva poucos segundos.
- **Dependências fora do repositório**: `<projetos>\ACBr` (fontes, por `..\..\ACBr\Fontes\...`) e o FortesReport do consumidor:
  compile com `-CaminhoExtra "..\..\FortesLib"` para o Cargas (`FortesLibXE6` só para o FrotaXE6; na dúvida, pergunte).
- Para gerar as DCUs de uma versão nova use `Build` (pasta `XE6` vazia antes) — ver a skill `atualizar-acbr`.
