param(
    [Parameter(Mandatory = $true)][string]$Bat,
    [string]$Log = ''
)

# Roda um .bat na pasta dele (os .bat do processo usam %CD% e caminhos relativos), sem parar no "pause" e com o svn do
# TortoiseSVN na frente do PATH (o svn 1.7 do PATH não lê cópias de trabalho novas). Chamar o .bat pelo nome, sem caminho,
# falha quando NoDefaultCurrentDirectoryInExePath está ligado; por isso o caminho completo.
$ErrorActionPreference = 'Stop'
$arquivo = (Resolve-Path $Bat).Path
$pasta = Split-Path $arquivo -Parent
$tortoise = Join-Path $env:ProgramFiles 'TortoiseSVN\bin'
if (Test-Path (Join-Path $tortoise 'svn.exe')) { $env:PATH = "$tortoise;$env:PATH" }

$vazio = [IO.Path]::GetTempFileName()
$saida = if ($Log) { $Log } else { [IO.Path]::GetTempFileName() }
$erros = "$saida.err"
try {
    $processo = Start-Process -FilePath $env:ComSpec -ArgumentList '/c', "`"$arquivo`"" -WorkingDirectory $pasta -NoNewWindow -Wait `
        -PassThru -RedirectStandardInput $vazio -RedirectStandardOutput $saida -RedirectStandardError $erros
    if ((Test-Path $erros) -and (Get-Item $erros).Length -gt 0) { Get-Content $erros | Add-Content $saida }
    $linhas = Get-Content $saida
    Write-Output "Bat: $arquivo (código $($processo.ExitCode)); $($linhas.Count) linhas de saída$(if ($Log) { " em $Log" })"
    $linhas | Where-Object { $_ -match 'ATENCAO|NAO FOI|error|erro|denied|negado|not recognized|cannot|syntax' } | Select-Object -First 30
    exit $processo.ExitCode
}
finally {
    Remove-Item $vazio, $erros -ErrorAction SilentlyContinue
    if (-not $Log) { Remove-Item $saida -ErrorAction SilentlyContinue }
}
