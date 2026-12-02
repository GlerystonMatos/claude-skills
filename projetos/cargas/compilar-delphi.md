# Compilar Delphi — Cargas

Configuração lida pela skill global `compilar-delphi`.

- **Delphi**: XE6 (`-VersaoBds 14.0`), Release, Win32.
- **Projeto padrão**: `cargas/Fontes/Cargas32.dproj`; saída em `cargas/Testes/bin/Cargas32.exe` (DCUs em `cargas/Testes/Dcu`). O
  `Make` leva uns 4 minutos.
- **Mapa de pastas**: units em `cargas/Fontes/` → `Cargas32.dproj`; `<Projeto>/` (`CaTray`, `CaProcessEDI`, `CaEnvioOcorrencia`...)
  → o `.dproj` dessa pasta. Unit de `cargas/Fontes` usada por um `Ca*` alterada → compile o Cargas32 e pergunte se compila também o
  `Ca*`.
- **Dependências fora do repositório**: `<projetos>\FortesLibXE6` (Library Path do IDE), `<projetos>\FortesLib` e `<projetos>\ACBr`.
  O `DCC_UnitSearchPath` do Cargas32 usa `$(DELPHI)\Source\Soap` (`CompVer.inc` do `DLSOAPHTTPClient.pas`), por isso o script
  define `DELPHI`.
