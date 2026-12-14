$ErrorActionPreference = 'Stop'
$tunnelRoot = $PSScriptRoot
$torExecutable = Join-Path $tunnelRoot 'tor/tor.exe'
$dataDirectory = Join-Path $tunnelRoot 'data'
if (-not (Test-Path -LiteralPath $torExecutable)) {
    throw 'Missing tor/tor.exe. Extract the entire tunnel package first.'
}
Write-Host 'Keep this window open. Wait for Bootstrapped 100%, then use the extension Tor button.'
Write-Host 'Endpoint: 127.0.0.1:19050. Press Ctrl+C to stop.'
& $torExecutable --SocksPort '127.0.0.1:19050' --DataDirectory $dataDirectory --ClientOnly 1 --Log 'notice stdout'
