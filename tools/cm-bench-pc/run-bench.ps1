# Code Mode bench runner (2nd round, CMO) for the user's Windows PC (no repo needed). Saved as UTF-8 with BOM (PowerShell 5.1 safe).
# Usage (in this folder):  powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1 [-Tasks B01,B02,B09,M01,M03] [-Arms A,B+,C+] [-Reps 1] [-Model opus] [-Effort medium] [-Cli claude|fake] [-Seed n] [-Blender <blender.exe>] [-PdServe <pd-serve.exe>] [-BudgetRuns 15] [-BudgetInput 3000000] [-BudgetMs 900000] [-Plan]
# Budget (section 9): with the real CLI the harness never goes above 15 runs / 3,000,000 input tokens / 15 min of CLI time (stops at the first one reached; lower values allowed).
# A usage-limit message from the CLI stops the bench at once. M01 needs Max 9 with creative_workstation_max_mcp.maxpat open (else 'blocked').
# Subscription only: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / CLAUDE_API_KEY are removed from this process before the CLI is called.
param(
  [string]$Tasks = 'B01,B02,B09,M01,M03',
  [string]$Arms = 'A,B+,C+',
  [int]$Reps = 1,
  [string]$Model = 'opus',
  [string]$Effort = 'medium',
  [string]$Cli = 'claude',
  [int]$Seed = -1,
  [string]$Blender = '',
  [string]$PdServe = '',
  [int]$MaxRuns = 30,
  [int]$BudgetRuns = 15,
  [long]$BudgetInput = 3000000,
  [int]$BudgetMs = 900000,
  [switch]$Plan
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$logs = Join-Path $here 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$console = Join-Path $logs 'last-run.txt'
foreach ($k in 'CW_BENCH_PRODUCT_STUB','CW_BENCH_FAKE_LIMIT','CW_BENCH_FAKE_USAGE') { if (Test-Path "Env:$k") { Remove-Item "Env:$k" } } # test-only switches never reach a real run
foreach ($k in 'ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_API_KEY') { if (Test-Path "Env:$k") { Remove-Item "Env:$k"; "removed env $k (subscription only)" | Out-File -Append -Encoding utf8 $console } }
$node = (Get-Command node -ErrorAction SilentlyContinue)
if (-not $node) { 'node not found on PATH' | Out-File -Encoding utf8 $console; exit 2 }
$nv = (& node --version)
if ($Cli -eq 'claude' -and -not (Get-Command claude -ErrorAction SilentlyContinue)) { 'claude CLI not found on PATH' | Out-File -Encoding utf8 $console; exit 2 }
$a = @((Join-Path $here 'tools\cm-bench.cjs'), '--tasks', $Tasks, '--arms', $Arms, '--reps', "$Reps", '--model', $Model, '--effort', $Effort, '--cli', $Cli, '--out', $logs, '--max-runs', "$MaxRuns", '--budget-runs', "$BudgetRuns", '--budget-input', "$BudgetInput", '--budget-ms', "$BudgetMs")
if ($Seed -ge 0) { $a += @('--seed', "$Seed") }
if ($Blender) { $a += @('--blender', $Blender) }
if ($PdServe) { $a += @('--pd-serve', $PdServe) }
if ($Plan) { $a += '--plan' }
"start $(Get-Date -Format o) node $nv args: $($a -join ' ')" | Out-File -Encoding utf8 $console
Push-Location $here
$ErrorActionPreference = 'Continue' # PS 5.1: Stop이면 node stderr 한 줄이 종료 오류가 되어 실행이 끊김(PC 11-25)
try { & node @a 2>&1 | ForEach-Object { "$_" } | Out-File -Append -Encoding utf8 $console; $code = $LASTEXITCODE } finally { Pop-Location }
"end $(Get-Date -Format o) exit $code" | Out-File -Append -Encoding utf8 $console
exit $code
