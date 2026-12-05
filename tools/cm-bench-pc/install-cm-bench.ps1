# Unpack cm-bench-pc.zip (next to this file) into Documents\Creative-Workstation\cm-bench. No install, no admin.
# An existing cm-bench folder is kept: the new one goes to cm-bench-<time> instead (nothing is overwritten).
$ErrorActionPreference = 'Stop'
$zip = Join-Path $PSScriptRoot 'cm-bench-pc.zip'
$base = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Creative-Workstation'
New-Item -ItemType Directory -Force -Path $base | Out-Null
$dest = Join-Path $base 'cm-bench'
if (Test-Path $dest) { $dest = Join-Path $base ('cm-bench-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
$tmp = Join-Path $env:TEMP ('cm-bench-unpack-' + [guid]::NewGuid())
Expand-Archive -LiteralPath $zip -DestinationPath $tmp
Move-Item -LiteralPath (Join-Path $tmp 'cm-bench') -Destination $dest
Remove-Item -Recurse -Force $tmp
Write-Output "unpacked: $dest"
