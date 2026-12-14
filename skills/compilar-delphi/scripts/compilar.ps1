param(
    [Parameter(Mandatory = $true)][string]$Projeto,
    [string]$Config = 'Release',
    [string]$Plataforma = 'Win32',
    [ValidateSet('Make', 'Build')][string]$Alvo = 'Make',
    [string]$VersaoBds = '14.0',
    [string]$Log = '',
    [string]$Unidades = '',
    # Pastas somadas ao fim do DCC_UnitSearchPath só nesta compilação (ex.: qual FortesLib usar), sem mexer no .dproj nem no IDE.
    [string]$CaminhoExtra = ''
)

$ErrorActionPreference = 'Stop'

function Get-PastaDelphi {
    param([string]$Versao)
    $chave = "HKCU:\Software\Embarcadero\BDS\$Versao"
    $raiz = $null
    if (Test-Path $chave) { $raiz = (Get-ItemProperty $chave -ErrorAction SilentlyContinue).RootDir }
    if (-not $raiz) { $raiz = "${env:ProgramFiles(x86)}\Embarcadero\Studio\$Versao\" }
    $raiz = $raiz.TrimEnd('\')
    if (-not (Test-Path "$raiz\bin\rsvars.bat")) {
        throw "rsvars.bat não encontrado em '$raiz\bin'. Confira a versão do Delphi (-VersaoBds; XE6 = 14.0)."
    }
    return $raiz
}

function Get-ExecutavelGerado {
    param([string]$ArquivoProjeto, [datetime]$Inicio)
    $pasta = Split-Path $ArquivoProjeto -Parent
    $conteudo = Get-Content $ArquivoProjeto -Raw
    $principal = [regex]::Match($conteudo, '<MainSource>([^<]+)</MainSource>').Groups[1].Value
    $nome = [IO.Path]::GetFileNameWithoutExtension($principal)
    if (-not $nome) { $nome = [IO.Path]::GetFileNameWithoutExtension($ArquivoProjeto) }
    $saidas = @([regex]::Matches($conteudo, '<DCC_ExeOutput>([^<]+)</DCC_ExeOutput>') | ForEach-Object { $_.Groups[1].Value }) + '.'
    $candidatos = foreach ($saida in $saidas) {
        foreach ($extensao in 'exe', 'dll', 'bpl') {
            $caminho = Join-Path (Join-Path $pasta $saida) "$nome.$extensao"
            if (Test-Path $caminho) { Get-Item $caminho }
        }
    }
    $maisNovo = $candidatos | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $maisNovo) { return 'Executável: não encontrado nas pastas de saída do projeto.' }
    $situacao = if ($maisNovo.LastWriteTime -ge $Inicio) { 'gerado agora' } else { 'NÃO foi regravado nesta compilação' }
    return "Executável: $($maisNovo.FullName) ($($maisNovo.LastWriteTime.ToString('dd/MM/yyyy HH:mm:ss')), $situacao)"
}

$arquivoProjeto = (Resolve-Path $Projeto).Path
$pastaDelphi = Get-PastaDelphi -Versao $VersaoBds
if (-not $Log) { $Log = Join-Path $env:TEMP ("compilar-delphi-" + [IO.Path]::GetFileNameWithoutExtension($arquivoProjeto) + '.log') }

$env:DELPHI = $pastaDelphi
$inicio = Get-Date
$comando = "`"$pastaDelphi\bin\rsvars.bat`" && msbuild `"$arquivoProjeto`" /t:$Alvo /p:Config=$Config /p:Platform=$Plataforma /v:minimal /nologo"
if ($CaminhoExtra) {
    # Propriedade da linha de comando substitui todas as do .dproj: só dá para somar quando o projeto tem um DCC_UnitSearchPath.
    $caminhos = [regex]::Matches((Get-Content $arquivoProjeto -Raw), '<DCC_UnitSearchPath>([^<]*)</DCC_UnitSearchPath>')
    if ($caminhos.Count -ne 1) { throw "-CaminhoExtra precisa de exatamente um DCC_UnitSearchPath no .dproj (há $($caminhos.Count))." }
    $busca = ($caminhos[0].Groups[1].Value -replace ';?\$\(DCC_UnitSearchPath\)', '').TrimEnd(';') + ';' + $CaminhoExtra.Trim(';')
    $comando += " `"/p:DCC_UnitSearchPath=$($busca -replace ';', '%3B')`""
    Write-Output "Caminho extra: $CaminhoExtra"
}
cmd /c $comando | Out-File -FilePath $Log -Encoding utf8
$codigo = $LASTEXITCODE
$duracao = [int]((Get-Date) - $inicio).TotalSeconds
$linhas = Get-Content $Log

$erros = $linhas | Where-Object { $_ -match '\b(error|fatal)\s+[EF]\d{4}\b|\berror\s+MSB\d+' } | ForEach-Object { $_.Trim() } | Select-Object -Unique
$avisosDasUnidades = @()
foreach ($unidade in ($Unidades -split ',' | Where-Object { $_.Trim() })) {
    $nomeUnidade = [regex]::Escape([IO.Path]::GetFileName($unidade.Trim()))
    $avisosDasUnidades += $linhas | Where-Object { $_ -match "(^|[\\/\s])$nomeUnidade\(\d+\):\s*(Hint\s+)?warning" } | ForEach-Object { $_.Trim() }
}
$resumo = $linhas | Where-Object { $_ -match '^\s*\d+ lines, [\d.,]+ seconds' } | Select-Object -Last 1

"Projeto: $arquivoProjeto ($Alvo, $Config, $Plataforma)"
"Delphi: $pastaDelphi (DELPHI definido)"
"Duração: $duracao s; log completo: $Log"
if ($resumo) { "Compilador: $($resumo.Trim())" }
if ($codigo -eq 0 -and -not $erros) {
    'RESULTADO: compilou sem erros.'
} else {
    "RESULTADO: falhou (código $codigo)."
    if ($erros) { 'Erros:'; $erros | ForEach-Object { "  $_" } }
    else { 'Últimas linhas do log:'; $linhas | Select-Object -Last 15 | ForEach-Object { "  $_" } }
}
if ($Unidades.Trim()) {
    if ($avisosDasUnidades) { 'Warnings/hints nas unidades informadas:'; $avisosDasUnidades | Select-Object -Unique | ForEach-Object { "  $_" } }
    else { 'Nenhum warning/hint nas unidades informadas.' }
}
Get-ExecutavelGerado -ArquivoProjeto $arquivoProjeto -Inicio $inicio
exit $(if ($codigo -eq 0 -and -not $erros) { 0 } else { 1 })
