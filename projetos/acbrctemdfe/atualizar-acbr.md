# Atualizar ACBr — ACBrCteMdfe

Configuração lida pela skill global `atualizar-acbr`. Roteiro original: `trunk/Leia.txt`; contexto em `trunk/CLAUDE.md`.

- **Projeto** (SVN `https://10.1.254.7/svn/acbrctemdfe`): cópia em `<projetos>\ACBrCteMdfe` (`trunk/`, `tags/`); rode a skill em
  `trunk`.
- **ACBr oficial**: `<projetos>\ACBr_Original` (`http://svn.code.sf.net/p/acbr/code/trunk2`).
- **ACBr da empresa**: `<projetos>\ACBr` (`https://10.1.254.7/svn/ACBrTEL`), compartilhado com outras equipes (NF-e ABI: Ismael
  Freitas; também Gabriel Julião). Revisão-base: a do último commit "Atualização dos arquivos da versão N" no `svn log` do ACBrTEL.
- **Log de personalizações**: `trunk/Log Alterações ACBr.txt` (UTF-8, CRLF).
- **DCUs**: pasta `trunk/XE6` (versionada). `trunk/Copiar.bat` copia `ACBr.inc`, `ACBr_jedi.inc`, `ACBrBoletoFCFortesFr.dfm`,
  `ACBrBoleto.dcr` e `ACBrBoletoFCFortes.dcr`. O pós-build do `.dproj` copia os `.inc` e apaga `XE6\ACBrCTeMDFe.exe`.
- **Compilar**: `trunk/ACBrCTeMDFe.dproj` (único projeto do `ACBRCTeMDFeGroup.groupproj`), Build, **Debug**, Win32, XE6 (`14.0`),
  com `-CaminhoExtra ..\..\FortesLib`.
- **FortesReport**: as DCUs do boleto (`ACBrBoletoFCFortesFr`) dependem do FortesReport do consumidor. Cargas: `<projetos>\FortesLib`
  (padrão; vem do `ImportFortesLibDev.bat`, então rode-o antes de compilar). `<projetos>\FortesLibXE6`: só para o FrotaXE6. O Library
  Path do IDE aponta para o `FortesLibXE6` (o `FortesLib` fica desativado com `#`), por isso o caminho extra. Na dúvida, pergunte.
- **Versão**: `trunk/versao.txt` = `version = N` (sem quebra de linha no fim).
- **Commits**: `Atualização dos arquivos da versão N.` no ACBrTEL e no projeto. **Tag**: `tags/XE6_DCU_N`, mensagem
  `Tag XE6_DCU_N.`, copiada de `trunk/XE6@<rev do commit>`.
- **Consumidor Cargas** (`<projetos>\Cargas`, git):
  - tag em `ImportFortesLibDev.bat` (URL completa) e `ImportFortesLib.bat` (`%SvnServer%/XE6_DCU_N`, servidor da nuvem); rodar só o
    `ImportFortesLibDev.bat`, que exporta para `<projetos>\FortesLib` (limpar `<projetos>\FortesLib\ACBrCteMdfe` e exportar a tag de
    novo);
  - `AtualizarACBR.bat` (schemas de CT-e/MDF-e, `ACBr*Servicos.ini/.rc/.res`, logos de boleto);
  - compilar `cargas/Fontes/Cargas32.dproj` (Build, Release; ver `projetos/cargas/compilar-delphi.md`) e
    `EmissorCargas/EmissorCargas.dproj` (Build, **Debug**: só essa configuração tem o caminho de busca da FortesLib).
  - Units já migradas em 49729: `pcteConversaoCTe` → `ACBrCTe.Conversao`, `pmdfeConversaoMDFe` → `ACBrMDFe.Conversao`,
    `pmdfeEnvEventoMDFe` → `ACBrMDFe.EnvEvento` (`infEvento.CNPJ` → `CNPJCPF`, `MDFeRetorno.ProtMDFe` → `ProtDFe`).
    `pcnConversao` e `ACBrUtil` estão `deprecated` no ACBr; ainda compilam, mas serão as próximas a sair.
- **Fica com o usuário**: trocar a versão no ImportFortesLib da nuvem (falar com o DevOps da equipe) e validar emissão de CT-e/MDF-e
  e impressão de boletos.
