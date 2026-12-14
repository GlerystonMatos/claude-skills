<#
.SYNOPSIS
  Compila o roundtrip-acbr.exe (carrega e regenera XML de CT-e/MDF-e pelo ACBr) contra as fontes de um ACBr Pascal.

.DESCRIPTION
  Gera, na pasta de saída, um .lpi com as pastas de units do ACBr usadas pelo CT-e e pelo MDF-e e os pacotes LCL e LazUtils (o ACBr
  atual usa LCLType) e compila com o lazbuild (-dNOGUI, como o emissor). Liga -dACBR_GIBSCBS quando as fontes têm a propriedade
  GerargIBSCBSEgTribSN (NT 2026.005). Copia para a saída as DLLs nativas (libxml2, OpenSSL) da pasta informada em -PastaDlls, sem
  as quais o ACBr não carrega o XML.

.EXAMPLE
  .\compilar-roundtrip.ps1 -FontesACBr C:\Projetos\emissor-lazaros\bin\ACBr\Fontes -Saida C:\temp\rt -PastaDlls C:\Projetos\emissor-veica\ACBrLib\x86
#>
param(
    [Parameter(Mandatory = $true)][string]$FontesACBr,
    [Parameter(Mandatory = $true)][string]$Saida,
    [string]$PastaDlls,
    [string]$Lazarus = 'C:\lazarus'
)

$ErrorActionPreference = 'Stop'
$FontesACBr = (Resolve-Path $FontesACBr).Path
$lazbuild = Join-Path $Lazarus 'lazbuild.exe'
if (-not (Test-Path $lazbuild)) { throw "lazbuild.exe não encontrado em $Lazarus" }
New-Item -ItemType Directory -Force $Saida | Out-Null
$Saida = (Resolve-Path $Saida).Path

$pastas = @(
    'Terceiros\synalist', 'Terceiros\CodeGear', 'Terceiros\FastStringReplace', 'Terceiros\GZIPUtils', 'Terceiros\DelphiZXingQRCode',
    'Terceiros\FPDF-Pascal', 'ACBrTCP', 'ACBrComum', 'PCNComum', 'ACBrDiversos', 'ACBrDFe', 'ACBrOpenSSL', 'ACBrLibXML2',
    'ACBrIntegrador', 'ACBrIntegrador\pcnVFPe', 'ACBrDFe\Comum', 'ACBrDFe\ACBrCTe', 'ACBrDFe\ACBrCTe\Base',
    'ACBrDFe\ACBrCTe\Base\Servicos', 'ACBrDFe\ACBrCTe\PCNCTe', 'ACBrDFe\ACBrMDFe', 'ACBrDFe\ACBrMDFe\Base',
    'ACBrDFe\ACBrMDFe\Base\Servicos', 'ACBrDFe\ACBrMDFe\PCNMDFe', 'ACBrDFe\ACBrCTe\DACTE', 'ACBrDFe\ACBrCTe\DACTE\Fortes',
    'ACBrDFe\ACBrMDFe\DAMDFE', 'ACBrDFe\ACBrMDFe\DAMDFE\FPDF', 'ACBrDFe\ACBrMDFe\DAMDFE\Fortes'
) | ForEach-Object { Join-Path $FontesACBr $_ } | Where-Object { Test-Path $_ }

$opcoes = '-dNOGUI'
$configuracoes = Get-ChildItem -Path (Join-Path $FontesACBr 'ACBrDFe\ACBrCTe') -Filter ACBrCTeConfiguracoes.pas -Recurse | Select-Object -First 1
if ($configuracoes -and (Select-String -Path $configuracoes.FullName -Pattern 'GerargIBSCBSEgTribSN' -Quiet)) {
    $opcoes += ' -dACBR_GIBSCBS'
    Write-Output 'ACBr com GerargIBSCBSEgTribSN: compilando com -dACBR_GIBSCBS.'
}

Copy-Item (Join-Path $PSScriptRoot 'roundtrip-acbr.lpr') $Saida -Force
$lpi = @"
<?xml version="1.0" encoding="UTF-8"?>
<CONFIG>
  <ProjectOptions>
    <Version Value="12"/>
    <General><Flags><MainUnitHasCreateFormStatements Value="False"/></Flags></General>
    <RequiredPackages>
      <Item><PackageName Value="LCL"/></Item>
      <Item><PackageName Value="LazUtils"/></Item>
    </RequiredPackages>
    <Units><Unit><Filename Value="roundtrip-acbr.lpr"/><IsPartOfProject Value="True"/></Unit></Units>
  </ProjectOptions>
  <CompilerOptions>
    <Version Value="11"/>
    <Target><Filename Value="roundtrip-acbr"/></Target>
    <SearchPaths>
      <IncludeFiles Value="$(Join-Path $FontesACBr 'ACBrComum')"/>
      <OtherUnitFiles Value="$($pastas -join ';')"/>
      <UnitOutputDirectory Value="lib"/>
    </SearchPaths>
    <Other><CustomOptions Value="$opcoes"/></Other>
  </CompilerOptions>
</CONFIG>
"@
$arquivoLpi = Join-Path $Saida 'roundtrip-acbr.lpi'
[System.IO.File]::WriteAllText($arquivoLpi, $lpi)

$saidaLazbuild = & $lazbuild -B $arquivoLpi 2>&1
$codigo = $LASTEXITCODE
$saidaLazbuild | Where-Object { "$_" -match 'Error:|Fatal:|lines compiled' } | ForEach-Object { Write-Output "$_" }
if ($codigo -ne 0) { $saidaLazbuild | Select-Object -Last 15 | ForEach-Object { Write-Output "$_" }; throw "lazbuild terminou com código $codigo" }

if ($PastaDlls) {
    Get-ChildItem -Path $PastaDlls -Filter *.dll | Where-Object { $_.Name -notmatch '^ACBr' } | Copy-Item -Destination $Saida -Force
    Write-Output "DLLs nativas copiadas de $PastaDlls."
}
Write-Output "Gerado: $(Join-Path $Saida 'roundtrip-acbr.exe')"
