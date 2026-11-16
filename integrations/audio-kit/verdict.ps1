# AUDIO-KIT-01 — 오디오 장치 실측 판정. 앱을 끈 뒤 실행(기록이 다 쓰이게). 결과: 화면 + out\audio-verdict.json
param([Parameter(Mandatory = $true)][string]$Work, [string]$Node = 'node')
$ErrorActionPreference = 'Stop'
$out = Join-Path $Work 'out'
if (!(Test-Path -LiteralPath $out)) { throw "기록 폴더가 없어요: $out" }
$tool = Join-Path $PSScriptRoot '..\..\app\tools\audio-verdict.ts'
& $Node $tool $out
& $Node $tool $out --json | Set-Content -LiteralPath (Join-Path $out 'audio-verdict.json') -Encoding UTF8
