param([string]$AuditScript = "$HOME/.copilot/skills/minitool-zip-builder/scripts/audit_artifact.py")

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $AuditScript -PathType Leaf)) { throw "Audit script not found: $AuditScript" }
$source = Join-Path $PSScriptRoot 'src'
python $AuditScript $source
if ($LASTEXITCODE -ne 0) { throw 'Source audit failed' }

$version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'VERSION') -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid version' }
$dist = Join-Path $PSScriptRoot 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$archive = Join-Path $dist "one-stroke-$version.zip"
Compress-Archive -Path (Join-Path $source '*') -DestinationPath $archive -Force
python $AuditScript $archive
if ($LASTEXITCODE -ne 0) {
    Remove-Item -LiteralPath $archive
    throw 'ZIP audit failed'
}
Get-Item -LiteralPath $archive | Select-Object FullName, Length