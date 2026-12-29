param([switch]$Autorizado)

# Para todos os containers, compacta o disco virtual do Docker e sobe de novo o que estava rodando.
# Os comandos nativos escrevem avisos no stderr; por isso a preferência fica em Continue e os erros são conferidos um a um.
$ErrorActionPreference = 'Continue'
if (-not $Autorizado) {
    Write-Output 'Este script para todos os containers. Peça a autorização do usuário e rode de novo com -Autorizado.'
    exit 2
}

$vhdx = "$env:LOCALAPPDATA\Docker\wsl\disk\docker_data.vhdx"
if (-not (Test-Path -LiteralPath $vhdx)) { Write-Output "Disco virtual não encontrado: $vhdx"; exit 1 }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Output 'O Docker precisa estar rodando para anotar os containers.'; exit 1 }

function Obter-OutrasDistribuicoes {
    @((wsl.exe -l --running -q) -replace "`0", '' | Where-Object { $_.Trim() -and $_ -notmatch '^docker-desktop' })
}
$outras = Obter-OutrasDistribuicoes
if ($outras.Count) { Write-Output "WSL em uso por: $($outras -join ', '). Nada foi alterado."; exit 1 }

$rodando = @(docker ps --format '{{.Names}}')
$antes = (Get-Item -LiteralPath $vhdx).Length
Write-Output "Containers em execução: $($rodando.Count) ($($rodando -join ', '))"
$temporaria = Join-Path ([IO.Path]::GetTempPath()) "compactar-docker-$PID"
New-Item -ItemType Directory -Path $temporaria | Out-Null
$codigo = 1
try {
    wsl.exe -d docker-desktop -- fstrim /mnt/docker-desktop-disk
    if ($rodando.Count) { docker stop $rodando | Out-Null }
    docker desktop stop
    $outras = Obter-OutrasDistribuicoes
    if ($outras.Count) { throw "WSL passou a ser usado por: $($outras -join ', ')" }
    wsl.exe --shutdown
    Start-Sleep -Seconds 5

    # O diskpart lê o script no código de página do console; caminho com acento falharia em ASCII.
    $passos = Join-Path $temporaria 'passos.txt'
    $log = Join-Path $temporaria 'diskpart.log'
    [IO.File]::WriteAllLines($passos, @("select vdisk file=`"$vhdx`"", 'attach vdisk readonly', 'compact vdisk', 'detach vdisk'),
        [Text.Encoding]::GetEncoding([Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage))
    $elevado = "diskpart /s '$($passos -replace "'", "''")' | Out-File '$($log -replace "'", "''")' -Encoding utf8; exit `$LASTEXITCODE"
    $comando = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($elevado))
    Write-Output 'Aceite o pedido de administrador do Windows para compactar.'
    $processo = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList "-NoProfile -EncodedCommand $comando" -ErrorAction Stop
    $codigo = $processo.ExitCode
    if ($codigo -ne 0) {
        Write-Output "O diskpart falhou (código $codigo):"
        if (Test-Path $log) { Get-Content $log | Where-Object { $_.Trim() } | Select-Object -Last 6 }
    }
}
catch { Write-Output "Não compactou: $($_.Exception.Message)" }
finally {
    docker desktop start
    # O próprio Docker pode religar parte dos containers; insistir só nos que faltam evita conflito de porta.
    foreach ($tentativa in 1..10) {
        $ativos = @(docker ps --format '{{.Names}}')
        $faltam = @($rodando | Where-Object { $ativos -notcontains $_ })
        if (-not $faltam.Count) { break }
        if ($tentativa -gt 1) { docker start $faltam 2>&1 | Out-Null }
        Start-Sleep -Seconds 3
    }
    Remove-Item -LiteralPath $temporaria -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Output ('Disco virtual: {0:N1} GB antes, {1:N1} GB depois' -f ($antes / 1GB), ((Get-Item -LiteralPath $vhdx).Length / 1GB))
docker ps --format '{{.Names}}: {{.Status}}'
$ativos = @(docker ps --format '{{.Names}}')
$faltam = @($rodando | Where-Object { $ativos -notcontains $_ })
if ($faltam.Count) { Write-Output "NÃO VOLTARAM: $($faltam -join ', ')"; exit 1 }
exit $codigo
