# DEVICE-KIT-01 — 시험 기록 판정. 앱을 끈 뒤 실행(기록이 다 쓰이게). 결과: 화면 + out\verdict.json
param([Parameter(Mandatory = $true)][string]$Work)
$ErrorActionPreference = 'Stop'
$out = Join-Path $Work 'out'
if (!(Test-Path -LiteralPath $out)) { throw "기록 폴더가 없어요: $out" }
$tool = Join-Path $PSScriptRoot '..\..\app\tools\device-verdict.ts'
node $tool $out
node $tool $out --json | Set-Content -LiteralPath (Join-Path $out 'verdict.json') -Encoding UTF8
