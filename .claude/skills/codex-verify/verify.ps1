$ErrorActionPreference = 'Stop'
$root = (git rev-parse --show-toplevel).Trim()
Set-Location $root
New-Item -ItemType Directory -Force .verify | Out-Null
$codex = 'C:\Users\User\claude-tools\codex-cli\node_modules\.bin\codex.cmd'
if (-not (Test-Path $codex)) { 'VERDICT: FAIL'; 'codex cli not found'; exit 2 }
if (-not (Test-Path .verify\criteria.md)) { 'VERDICT: FAIL'; '.verify\criteria.md is missing'; exit 2 }
Copy-Item .claude\skills\codex-verify\verify-prompt.md .verify\prompt.md -Force
$start = Get-Date
& $codex exec --sandbox read-only --ephemeral --skip-git-repo-check -C $root -o .verify\codex-report.md 'Read .verify/prompt.md and follow it exactly.' | Out-Null
if ($LASTEXITCODE -ne 0 -or -not (Test-Path .verify\codex-report.md) -or (Get-Item .verify\codex-report.md).LastWriteTime -lt $start) { 'VERDICT: FAIL'; 'codex run failed'; exit 2 }
$first = (Get-Content .verify\codex-report.md -Encoding UTF8 | Where-Object { $_.Trim() } | Select-Object -First 1).Trim()
if ($first -match '^VERDICT:\s*PASS') { 'VERDICT: PASS'; exit 0 } else { 'VERDICT: FAIL'; exit 1 }