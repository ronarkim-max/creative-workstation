# CM-07 A/B/C bench runner for the user's Windows PC (no repo needed). ASCII only (PowerShell 5.1 safe).
# Usage (in this folder):  powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1 [-Tasks B01,B02,B09] [-Arms A,B,C] [-Reps 1] [-Model opus] [-Effort medium] [-Cli claude|fake] [-Seed n] [-Blender <blender.exe>] [-PdServe <pd-serve.exe>] [-Plan]
# Subscription only: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / CLAUDE_API_KEY are removed from this process before the CLI is called.
param(
  [string]$Tasks = 'B01,B02,B09',
  [string]$Arms = 'A,B,C',
  [int]$Reps = 1,
  [string]$Model = 'opus',
  [string]$Effort = 'medium',
  [string]$Cli = 'claude',
  [int]$Seed = -1,
  [string]$Blender = '',
  [string]$PdServe = '',
  [int]$MaxRuns = 30,
  [switch]$Plan
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$logs = Join-Path $here 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$console = Join-Path $logs 'last-run.txt'
foreach ($k in 'ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_API_KEY') { if (Test-Path "Env:$k") { Remove-Item "Env:$k"; "removed env $k (subscription only)" | Out-File -Append -Encoding utf8 $console } }
$node = (Get-Command node -ErrorAction SilentlyContinue)
if (-not $node) { 'node not found on PATH' | Out-File -Encoding utf8 $console; exit 2 }
$nv = (& node --version)
if ($Cli -eq 'claude' -and -not (Get-Command claude -ErrorAction SilentlyContinue)) { 'claude CLI not found on PATH' | Out-File -Encoding utf8 $console; exit 2 }
$a = @((Join-Path $here 'tools\cm-bench.cjs'), '--tasks', $Tasks, '--arms', $Arms, '--reps', "$Reps", '--model', $Model, '--effort', $Effort, '--cli', $Cli, '--out', $logs, '--max-runs', "$MaxRuns")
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
