<#
.SYNOPSIS
  Valida XMLs de CT-e, CT-e Simplificado e MDF-e contra os schemas (XSD) da SEFAZ, incluindo o bloco do modal.

.DESCRIPTION
  Para cada .xml da pasta, escolhe o schema pela raiz (CTe, CTeSimp, MDFe; cteProc/mdfeProc usam o documento interno) e pela
  versão do infCte/infMDFe (cte_v4.00.xsd, cteSimp_v4.00.xsd, mdfe_v3.00.xsd). O primeiro filho de infModal é validado à parte
  no schema do modal (rodo, aereo, aquav, ferrov, duto, multimodal). Os erros de Signature e de infCTeSupl/infMDFeSupl são
  ignorados, porque esses grupos entram só na assinatura.

.EXAMPLE
  .\validar-xsd.ps1 -Pasta C:\saida\xml -SchemasCTe C:\ACBr\Schemas\CTe -SchemasMDFe C:\ACBr\Schemas\MDFe
#>
param(
    [Parameter(Mandatory = $true)][string]$Pasta,
    [string]$SchemasCTe,
    [string]$SchemasMDFe
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Xml.Linq

$modaisCTe = @{ rodo = 'cteModalRodoviario'; aereo = 'cteModalAereo'; aquav = 'cteModalAquaviario'; ferrov = 'cteModalFerroviario';
    duto = 'cteModalDutoviario'; multimodal = 'cteMultiModal' }
$modaisMDFe = @{ rodo = 'mdfeModalRodoviario'; aereo = 'mdfeModalAereo'; aquav = 'mdfeModalAquaviario'; ferrov = 'mdfeModalFerroviario' }
$cache = @{}

function Get-Schemas([string]$pastaSchemas, [string]$arquivo) {
    $caminho = Join-Path $pastaSchemas $arquivo
    if ($cache.ContainsKey($caminho)) { return $cache[$caminho] }
    if (-not (Test-Path $caminho)) { return $null }
    $set = New-Object System.Xml.Schema.XmlSchemaSet
    $set.XmlResolver = New-Object System.Xml.XmlUrlResolver
    [void]$set.Add([NullString]::Value, $caminho)
    $set.Compile()
    $cache[$caminho] = $set
    return $set
}

function Get-Caminho([System.Xml.Linq.XObject]$origem) {
    $elemento = if ($origem -is [System.Xml.Linq.XAttribute]) { $origem.Parent } else { $origem }
    if ($elemento -isnot [System.Xml.Linq.XElement]) { return '' }
    $nomes = @($elemento.AncestorsAndSelf() | ForEach-Object { $_.Name.LocalName })
    [array]::Reverse($nomes)
    $caminho = $nomes -join '/'
    if ($origem -is [System.Xml.Linq.XAttribute]) { $caminho += '@' + $origem.Name.LocalName }
    return $caminho
}

function Test-Elemento([System.Xml.Linq.XElement]$elemento, $schemas, [string]$prefixo, [System.Collections.Generic.List[string]]$erros) {
    $documento = New-Object System.Xml.Linq.XDocument (New-Object System.Xml.Linq.XElement $elemento)
    $handler = [System.Xml.Schema.ValidationEventHandler] {
        param($origem, $e)
        $mensagem = $e.Message
        if ($mensagem -match 'xmldsig#:Signature|infCTeSupl|infMDFeSupl') { return }
        $mensagem = $mensagem -replace 'http://www\.portalfiscal\.inf\.br/(cte|mdfe):', '' -replace " in namespace 'http://www\.portalfiscal\.inf\.br/(cte|mdfe)'", ''
        $erros.Add("$prefixo$(Get-Caminho $origem): $mensagem")
    }
    [System.Xml.Schema.Extensions]::Validate($documento, $schemas, $handler)
}

$arquivos = @(Get-ChildItem -Path $Pasta -Filter *.xml | Sort-Object Name)
if ($arquivos.Count -eq 0) { Write-Output "Nenhum .xml em $Pasta"; exit 2 }

$comErro = 0
foreach ($arquivo in $arquivos) {
    $erros = New-Object System.Collections.Generic.List[string]
    try {
        $raiz = [System.Xml.Linq.XElement]::Load($arquivo.FullName)
        if ($raiz.Name.LocalName -in 'cteProc', 'cteSimpProc', 'mdfeProc') {
            $raiz = $raiz.Elements() | Where-Object { $_.Name.LocalName -in 'CTe', 'CTeSimp', 'MDFe' } | Select-Object -First 1
        }
        $tipo = $raiz.Name.LocalName
        $ehMdfe = $tipo -eq 'MDFe'
        $pastaSchemas = if ($ehMdfe) { $SchemasMDFe } else { $SchemasCTe }
        if (-not $pastaSchemas) { throw "informe -Schemas$(if ($ehMdfe) { 'MDFe' } else { 'CTe' })" }

        $inf = $raiz.Elements() | Where-Object { $_.Name.LocalName -in 'infCte', 'infMDFe' } | Select-Object -First 1
        $versao = if ($inf -and $inf.Attribute('versao')) { $inf.Attribute('versao').Value } elseif ($ehMdfe) { '3.00' } else { '4.00' }
        $principal = @{ CTe = 'cte'; CTeSimp = 'cteSimp'; MDFe = 'mdfe' }[$tipo]
        if (-not $principal) { throw "raiz '$tipo' não reconhecida" }

        $schemas = Get-Schemas $pastaSchemas "$($principal)_v$versao.xsd"
        if (-not $schemas) { throw "schema $($principal)_v$versao.xsd não encontrado em $pastaSchemas" }
        Test-Elemento $raiz $schemas '' $erros

        $infModal = $raiz.Descendants() | Where-Object { $_.Name.LocalName -eq 'infModal' } | Select-Object -First 1
        $modal = if ($infModal) { $infModal.Elements() | Select-Object -First 1 }
        if ($modal) {
            $versaoModal = if ($infModal.Attribute('versaoModal')) { $infModal.Attribute('versaoModal').Value } else { $versao }
            $mapa = if ($ehMdfe) { $modaisMDFe } else { $modaisCTe }
            $nomeModal = $mapa[$modal.Name.LocalName]
            $schemasModal = if ($nomeModal) { Get-Schemas $pastaSchemas "$($nomeModal)_v$versaoModal.xsd" }
            if ($schemasModal) { Test-Elemento $modal $schemasModal "[modal $($modal.Name.LocalName)] " $erros }
            else { $erros.Add("[modal] sem schema para '$($modal.Name.LocalName)' (versão $versaoModal)") }
        }
    }
    catch {
        $erros.Add("ERRO ao validar: $($_.Exception.Message)")
    }

    $distintos = @($erros | Select-Object -Unique)
    if ($distintos.Count -gt 0) { $comErro++ }
    Write-Output "=== $($arquivo.Name): $(if ($distintos.Count -eq 0) { 'OK' } else { "$($distintos.Count) erro(s)" })"
    $distintos | ForEach-Object { Write-Output "   $_" }
}

Write-Output ''
Write-Output "Total: $($arquivos.Count) arquivo(s), $comErro com erro."
if ($comErro -gt 0) { exit 1 }
