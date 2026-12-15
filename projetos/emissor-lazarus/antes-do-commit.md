# Antes do commit — emissor-lazarus

Itens específicos lidos pela skill global `antes-do-commit`. Emissor Free Pascal/Lazarus com ACBr, chamado pelo `../narota-emissor`.

**Relacionados**: `../narota-emissor`.

## Itens específicos

1. **Evento ou serviço ACBr** mudou (`src/services`)? Teste em `testes/testeevento.lpr`; mensagens de erro em inglês, como as
   existentes (o .NET repassa).
2. **Webservice**: o tipo de emissão (normal ou SVC) vem do XML ou da chave (posição 35), nunca fixo.
3. **Docker**: imagem com versão fixa e healthcheck.
4. **ACBr atualizado** (`bin/ACBr/Fontes`): a pasta `bin/` está no `.gitignore`, então arquivo novo do ACBr não aparece no
   `git status`. Conferir com `git status --ignored bin/ACBr/Fontes` e incluir com `git add -f`; unit nova também entra no
   `console/emissor.lpi`. Contornos de erro do ACBr (ex.: `src/utotaldfe.pas`) ficam documentados no README para sair quando o ACBr
   corrigir.

## Finais de linha

CRLF na maior parte dos fontes (sem `.editorconfig`): manter o de cada arquivo. O `sed -i` do Git Bash converte CRLF em LF.

## Validação

- `C:/lazarus/lazbuild.exe --build-mode="Release Win32" console/emissor.lpi` (compila; não sobe sem a `libsagui-3.dll`);
- `C:/lazarus/lazbuild.exe testes/testeevento.lpi` e rodar `bin/i386-win32/testes/testeevento.exe` (todas as verificações ok).
