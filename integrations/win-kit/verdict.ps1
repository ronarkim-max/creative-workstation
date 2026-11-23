# WIN-KIT-01 — 기록 판정. 앱을 끈 뒤 실행(기록이 다 쓰이게). 결과: 화면 + out\win-verdict.json · FAIL이 있으면 종료 코드 1
param([Parameter(Mandatory = $true)][string]$Work, [string]$Node = 'node')
$ErrorActionPreference = 'Stop'
$out = Join-Path $Work 'out'
if (!(Test-Path -LiteralPath $out)) { throw "기록 폴더가 없어요: $out" }
$tool = Join-Path $PSScriptRoot '..\..\app\tools\win-verdict.ts'
& $Node $tool $out
& $Node $tool $out --json | Set-Content -LiteralPath (Join-Path $out 'win-verdict.json') -Encoding UTF8
