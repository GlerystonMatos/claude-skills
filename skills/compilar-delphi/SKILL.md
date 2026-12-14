---
name: compilar-delphi
description: Compila um projeto Delphi (.dproj) pela linha de comando com o msbuild do Delphi instalado na máquina — acha o rsvars.bat pelo registro, define a variável DELPHI que o IDE define e o rsvars não (sem ela, caminhos como $(DELPHI)\Source\Soap ficam vazios e dá "File not found: 'CompVer.inc'"), roda Make (igual ao Compile do IDE) ou Build, e devolve só os erros, os warnings das units alteradas e o executável gerado. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/compilar-delphi.md) para o .dproj padrão e a versão do Delphi. Use quando o usuário pedir "compile", "compila o projeto", "compile o Cargas32", "veja se compila" ou depois de alterar código Delphi quando houver Delphi na máquina.
argument-hint: "[projeto .dproj] [build]"
---

# Compilar Delphi

1. **Configuração**: na raiz do projeto, rode
   `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" compilar-delphi`. Ela diz o `.dproj`
   padrão, os outros projetos do repositório e a versão do Delphi (`VersaoBds`; XE6 = `14.0`). Sem configuração, procure os `.dproj`
   alterados (ou pergunte qual compilar) e proponha gravar `projetos/<repositorio>/compilar-delphi.md`, seguindo as regras do
   `claude-skills`.
2. **Qual projeto**: o do argumento; senão, o projeto que contém as units alteradas (`git status`/`git diff`, conforme o mapa da
   configuração); senão, o padrão.
3. **Alvo**: `Make` (padrão, recompila só o que mudou, como o Compile do IDE). Use `Build` só se o usuário pedir ou se o `Make` falhar
   por DCU desatualizada; o `Build` recompila tudo e pode cair em fontes que o IDE só acha pela DCU já pronta.
4. **Compilar** (pode levar vários minutos: tempo limite longo, de 10 minutos, ou em segundo plano):

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "<pasta desta skill>\scripts\compilar.ps1" -Projeto <caminho do .dproj> `
     -Alvo Make -Config Release -Plataforma Win32 -VersaoBds 14.0 -Log <scratchpad>\compilar-delphi.log -Unidades "KrA.pas,KrB.pas"
   ```

   `-CaminhoExtra "..\..\FortesLib"` soma pastas ao fim do `DCC_UnitSearchPath` só nesta compilação (ex.: escolher a versão de uma
   biblioteca de terceiros sem mudar o `.dproj` nem o Library Path do IDE). `-Unidades` recebe as units alteradas (separadas por
   vírgula) para listar só os warnings e hints delas. O log completo fica no scratchpad, nunca dentro do projeto.
5. **Relatar**: o resultado, os erros (`arquivo(linha): error ...`), os warnings das units alteradas e o caminho e a hora do
   executável. Executável "NÃO foi regravado" com sucesso indica que nada precisava recompilar; diga isso.
6. **Erro**: erro no código alterado → corrija e compile de novo. Erro de ambiente (`File not found` de unit ou `.inc` de fora do
   repositório) → procure o arquivo na máquina, compare com o Library Path do IDE
   (`HKCU:\Software\Embarcadero\BDS\<versão>\Library\Win32`) e com `%APPDATA%\Embarcadero\BDS\<versão>\EnvOptions.proj`, que é o que o
   msbuild lê, e explique ao usuário. Não altere o `.dproj` nem as opções do IDE para fazer compilar sem pedido.

**Editar fonte ANSI**: `.pas`/`.dfm` em Windows-1252 não podem ser editados pelas ferramentas de edição (só gravam UTF-8). Use
`node "<pasta desta skill>\scripts\editar-ansi.mjs" <arquivo> <edicoes.json>`, com `[{ "old": ..., "new": ... }]` em UTF-8 no
scratchpad: troca cada trecho (que precisa ser único) byte a byte, mantém o CRLF e não grava nada se alguma edição falhar. Confira
no `git diff` (convertido com `iconv -f cp1252`) que só mudou o que devia.

Não rode o executável, não faça commit e não mexa nas pastas de saída (`DCU`, `bin`) além do que o próprio msbuild grava.
