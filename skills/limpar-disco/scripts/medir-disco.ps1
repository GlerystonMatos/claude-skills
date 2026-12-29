param(
    [string[]]$Pasta = @(),
    [int]$Segundos = 60,
    [double]$MinimoGB = 0.5
)

# Só leitura: o robocopy roda com /L (lista, não copia) e para um destino que não existe.
# Pelo -File o PowerShell entrega "a,b" como um texto só; por isso o split.
$ErrorActionPreference = 'Stop'
$relogio = [Diagnostics.Stopwatch]::StartNew()
$Pasta = @($Pasta | ForEach-Object { $_ -split ',' } | Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() })
$detalhe = $Pasta.Count -gt 0
if (-not $detalhe) { $Pasta = @("$env:SystemDrive\", $env:USERPROFILE, $env:LOCALAPPDATA) }
foreach ($p in $Pasta) { if (-not (Test-Path -LiteralPath $p -PathType Container)) { Write-Output "Pasta não encontrada: $p"; exit 1 } }

$medir = {
    param($caminho)
    $linha = robocopy $caminho "$env:SystemDrive\__nao_existe__" /L /S /XJ /R:0 /W:0 /MT:4 /BYTES /NFL /NDL /NJH /NP | Where-Object { $_ -match '^\s*Bytes\s*:' }
    if ("$linha" -match ':\s*(\d+)') { [math]::Round([double]$Matches[1] / 1GB, 2) } else { -1 }
}
$grandes = {
    robocopy "$env:SystemDrive\" "$env:SystemDrive\__nao_existe__" /L /S /XJ /R:0 /W:0 /MT:4 /MIN:1073741824 /BYTES /FP /NDL /NJH /NJS /NP /NC |
        ForEach-Object { if ($_ -match '^\s*(\d{10,})\s+(\S.*)$') { '{0,8:N2} GB  {1}' -f ([double]$Matches[1] / 1GB), $Matches[2].Trim() } }
}

$fila = [runspacefactory]::CreateRunspacePool(1, 4)
$fila.Open()
function Iniciar-Medida($Bloco, $Argumento) {
    $ps = [powershell]::Create()
    $ps.RunspacePool = $fila
    $null = $ps.AddScript($Bloco)
    if ($Argumento) { $null = $ps.AddArgument($Argumento) }
    return @{ Ps = $ps; Espera = $ps.BeginInvoke() }
}
function Obter-Medida($Medida) {
    $resta = [math]::Max(0, $Segundos * 1000 - $relogio.ElapsedMilliseconds)
    if (-not $Medida.Espera.AsyncWaitHandle.WaitOne([int]$resta)) { return $null }
    return , @($Medida.Ps.EndInvoke($Medida.Espera))
}

$disco = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3'
Write-Output '== Discos'
$disco | ForEach-Object { '{0} livres {1:N1} de {2:N1} GB' -f $_.DeviceID, ($_.FreeSpace / 1GB), ($_.Size / 1GB) }

$listaGrandes = if (-not $detalhe) { Iniciar-Medida $grandes $null }
$medidas = foreach ($p in $Pasta) {
    Get-ChildItem -LiteralPath $p -Directory -Force -ErrorAction SilentlyContinue |
        Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } |
        ForEach-Object { @{ Pai = $p; Nome = $_.Name; Medida = (Iniciar-Medida $medir $_.FullName) } }
}
foreach ($p in $Pasta) {
    Write-Output "`n== Pastas em $p (a partir de $MinimoGB GB)"
    $linhas = foreach ($m in $medidas | Where-Object { $_.Pai -eq $p }) {
        $valor = Obter-Medida $m.Medida
        [pscustomobject]@{ GB = $(if ($null -eq $valor) { [double]::MaxValue } else { [double]$valor[0] }); Nome = $m.Nome }
    }
    $linhas | Where-Object { $_.GB -ge $MinimoGB -or $_.GB -lt 0 } | Sort-Object GB -Descending | ForEach-Object {
        $texto = if ($_.GB -lt 0) { 'sem acesso' } elseif ($_.GB -eq [double]::MaxValue) { 'sem tempo' } else { '{0:N2} GB' -f $_.GB }
        '{0,12}  {1}' -f $texto, $_.Nome
    }
}

if (-not $detalhe) {
    Write-Output "`n== Arquivos acima de 1 GB"
    $valor = Obter-Medida $listaGrandes
    if ($null -eq $valor) { 'sem tempo (use -Segundos maior)' } else { $valor | Sort-Object -Descending }

    Write-Output "`n== Sistema"
    Get-CimInstance Win32_PageFileUsage | ForEach-Object { 'Paginação: {0:N1} GB, pico de uso {1:N1} GB' -f ($_.AllocatedBaseSize / 1KB), ($_.PeakUsage / 1KB) }
    $hibernacao = Get-ChildItem -LiteralPath "$env:SystemDrive\" -Filter hiberfil.sys -Force -ErrorAction SilentlyContinue
    if ($hibernacao) { 'Hibernação: {0:N1} GB' -f ($hibernacao.Length / 1GB) }

    if (Get-Command docker -ErrorAction SilentlyContinue) {
        Write-Output "`n== Docker"
        $vhdx = Get-Item -LiteralPath "$env:LOCALAPPDATA\Docker\wsl\disk\docker_data.vhdx" -ErrorAction SilentlyContinue
        if ($vhdx) { 'Disco virtual: {0:N1} GB no Windows' -f ($vhdx.Length / 1GB) }
        $ErrorActionPreference = 'Continue'
        docker system df 2>$null
        if ($LASTEXITCODE -ne 0) { 'Docker parado: sem detalhes de imagens e volumes' }
    }
}
Write-Output ("`nTempo: {0:N0} s. Nada foi alterado." -f $relogio.Elapsed.TotalSeconds)
[Environment]::Exit(0)
