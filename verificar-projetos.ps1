param(
  [string]$PastaProjetos
)

$ErrorActionPreference = 'Stop'
$PastaConfiguracoes = Join-Path $PSScriptRoot 'projetos'
$ArquivoPastaSalva = Join-Path $PSScriptRoot '.pasta-projetos'
$PastasDeSkills = @('.claude\skills', '.claude\commands', '.agents\skills')
$NomesGlobais = Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'skills') -Directory | ForEach-Object Name
$Avisos = 0

function Get-PastaProjetos {
  if ($PastaProjetos) { $Pasta = $PastaProjetos }
  else {
    $Salva = if (Test-Path -LiteralPath $ArquivoPastaSalva) { (Get-Content -LiteralPath $ArquivoPastaSalva -Raw).Trim() } else { '' }
    $Pergunta = if ($Salva) { "Pasta dos projetos nesta maquina [$Salva]" } else { 'Pasta dos projetos nesta maquina' }
    $Pasta = (Read-Host $Pergunta).Trim().Trim('"')
    if (-not $Pasta) { $Pasta = $Salva }
  }
  if (-not $Pasta -or -not (Test-Path -LiteralPath $Pasta -PathType Container)) { throw "Pasta dos projetos nao encontrada: '$Pasta'" }
  $Pasta = (Resolve-Path -LiteralPath $Pasta).Path.TrimEnd('\')
  [IO.File]::WriteAllText($ArquivoPastaSalva, "$Pasta`n", (New-Object Text.UTF8Encoding($false)))
  return $Pasta
}

function Get-RepositoriosDosProjetos([string]$Raiz) {
  Get-ChildItem -LiteralPath $Raiz -Directory -Recurse -Depth 3 -Force -Filter '.git' -ErrorAction SilentlyContinue |
    Where-Object {
      $_.FullName -notmatch '\\node_modules\\' -and
      -not $_.FullName.StartsWith($PSScriptRoot + '\', [StringComparison]::OrdinalIgnoreCase)
    } |
    ForEach-Object { $_.Parent }
}

function Get-NomeDoRepositorio([string]$Pasta) {
  if (-not (Test-Path -LiteralPath (Join-Path $Pasta '.git'))) { return Get-NomeDoRepositorioSvn $Pasta }
  $Remoto = (& git -C $Pasta remote get-url origin 2>$null)
  if ($LASTEXITCODE -eq 0 -and $Remoto) { return ([IO.Path]::GetFileName($Remoto.Trim().TrimEnd('/'))) -replace '\.git$', '' }
  return Split-Path $Pasta -Leaf
}

# Copias de trabalho SVN (a pasta .svn fica so na raiz): o nome e o ultimo trecho da raiz do repositorio, como no configuracao.mjs.
function Get-CopiasSvn([string]$Raiz) {
  Get-ChildItem -LiteralPath $Raiz -Directory -Recurse -Depth 3 -Force -Filter '.svn' -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
    ForEach-Object { $_.Parent }
}

function Get-NomeDoRepositorioSvn([string]$Pasta) {
  $Candidatos = @('svn', (Join-Path $env:ProgramFiles 'TortoiseSVN\bin\svn.exe'))
  foreach ($Svn in $Candidatos) {
    try { $Url = (& $Svn info --non-interactive --show-item repos-root-url $Pasta 2>$null) } catch { continue }
    if ($LASTEXITCODE -eq 0 -and $Url) { return [IO.Path]::GetFileName("$Url".Trim().TrimEnd('/')) }
  }
  return Split-Path $Pasta -Leaf
}

function Write-Aviso([string]$Texto) {
  Write-Host "aviso: $Texto"
  $script:Avisos++
}

Write-Host 'Verificando o claude-skills'
& node (Join-Path $PSScriptRoot 'scripts\verificar-repositorio.mjs')
if ($LASTEXITCODE -ne 0) { $Avisos++ }
Write-Host 'Testando os scripts das skills'
& node (Join-Path $PSScriptRoot 'scripts\testar.mjs')
if ($LASTEXITCODE -ne 0) { $Avisos++ }

$Raiz = Get-PastaProjetos
Write-Host "Verificando os projetos em $Raiz (nada e copiado nem removido)"
$Encontrados = @{}

@(Get-RepositoriosDosProjetos $Raiz) + @(Get-CopiasSvn $Raiz) | ForEach-Object {
  $Pasta = $_.FullName
  $Repo = Get-NomeDoRepositorio $Pasta
  $Encontrados[$Repo] = $Pasta

  foreach ($Relativo in $PastasDeSkills) {
    $PastaDeSkill = Join-Path $Pasta $Relativo
    if (-not (Test-Path -LiteralPath $PastaDeSkill)) { continue }
    Get-ChildItem -LiteralPath $PastaDeSkill -Force | ForEach-Object {
      $Nome = [IO.Path]::GetFileNameWithoutExtension($_.Name)
      if ($NomesGlobais -contains $Nome) {
        Write-Aviso "$Repo tem a skill local '$Nome' em $Relativo, que e global e a esconde; remova do projeto"
      } else {
        Write-Aviso "$Repo tem a skill local '$Nome' em $Relativo; leve para skills/ (se servir a outros projetos) ou para projetos/$Repo/"
      }
    }
  }
}

Get-ChildItem -LiteralPath $PastaConfiguracoes -Directory | Where-Object { -not $Encontrados.ContainsKey($_.Name) } | ForEach-Object {
  Write-Host "info:  projetos/$($_.Name) nao tem repositorio local nesta maquina (o nome vem do remote origin ou da raiz do SVN); se o projeto acabou, apague a pasta"
}

if ($Avisos -eq 0) { Write-Host 'Tudo certo: claude-skills consistente e nenhuma skill local nos projetos.' }
