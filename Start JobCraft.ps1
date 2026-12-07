param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$address = 'http://127.0.0.1:4173'
$env:JOBCRAFT_PORT = '4173'
try {
    $current = Invoke-RestMethod -Uri "$address/api/status" -TimeoutSec 2
} catch {
    $current = $null
}

if ($current -and -not $current.local) {
    throw 'Another service is already listening on the JobCraft address.'
}
if (-not $current) {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) {
        throw 'Install Node.js 22 or later from nodejs.org and then open Start JobCraft again.'
    }
    $env:JOBCRAFT_DOCUMENTS_ROOT = [Environment]::GetFolderPath('MyDocuments')
    $null = Start-Process -FilePath $node.Source -ArgumentList 'server.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        try {
            $current = Invoke-RestMethod -Uri "$address/api/status" -TimeoutSec 1
            if ($current.local) { break }
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $current.local) { throw 'JobCraft could not start. Check whether port 4173 is already in use.' }
}
if (-not $NoBrowser) { Start-Process $address }
