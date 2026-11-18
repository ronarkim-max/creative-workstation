# DEVICE-KIT-01 (2026-11-16) — R4 실기기 시험 준비·앱 켜기. 사용법·순서: docs/working/DEVICE_KIT_20261116.md
#  - 저장소의 시험 파일만 **새 작업 폴더로 복사**한다(사용자 원본 프로젝트는 읽지도 쓰지도 않음 · 같은 이름이 있으면 멈춤).
#  - 앱을 CW_DEVICE_LOG=<작업 폴더>\out 으로 켠다(그때만 시험 기록이 남음). -Soak 이면 Live 10분 부하(CW_LIVE_SOAK)도 같이.
#  - 설치·관리자 권한·서비스·레지스트리 변경 없음.
param(
  [Parameter(Mandatory = $true)][string]$AppExe,
  [string]$Work = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) ("Creative-Workstation\device-kit\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))),
  [switch]$Soak,
  [string]$LivePath = '/live/t1/d1',
  [string]$LivePar = 'p1',
  [double]$Minutes = 10.5
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath $AppExe -PathType Leaf)) { throw "앱 exe가 없어요: $AppExe" }
if (Test-Path -LiteralPath $Work) { throw "작업 폴더가 이미 있어요(덮지 않음): $Work" }
$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$assets = Join-Path $Work 'assets'; $out = Join-Path $Work 'out'
New-Item -ItemType Directory -Path $assets, $out | Out-Null
# 시험 파일(저장소 안 · 우리 것) → 복사본. 시험 중에는 이 복사본만 연다.
$files = @(
  'integrations\creative_workstation.toe',
  'integrations\creative_workstation.maxpat',
  'integrations\tree\creative_workstation_tree.maxpat',
  'integrations\live-max\CW Bridge.amxd',
  'integrations\live-max\creative_workstation_bridge.maxpat',
  # 패치가 부르는 js(같은 폴더에 없으면 Max가 구조를 못 보냄 — 11-18 PC 실측에서 찾은 키트 결함)
  'integrations\live-max\cw_max_patch.js',
  'integrations\live-max\cw_max_net.js',
  'integrations\max_receiver.js'
)
foreach ($f in $files) {
  $src = Join-Path $repo $f
  if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $assets (Split-Path $f -Leaf)) }
  else { Write-Warning "시험 파일 없음(건너뜀): $f" }
}
# 사람 확인 칸(전부 비어 있음 — 눈으로 본 뒤 true/false). 판정기는 빈 칸을 PASS로 치지 않음.
$manual = [ordered]@{
  'CW-105' = [ordered]@{ alphaExpected = $null; note = 'TD combine 설정에서 알파 0 띠가 보여야 하면 shown, 안 보여야 하면 hidden' }
  checks = [ordered]@{}
}
foreach ($k in 'pk02.newScene','pk02.sceneSwitch','pk03.doubleLoop','pk04.writesAccepted','pk06.gnInstances','pk06.hidden','pk06.cameras','pk18.copyUndo','cw103.noFeedback','cw106.realObject') {
  $manual.checks[$k] = [ordered]@{ pass = $null; note = '' }
}
$manual | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $out 'manual.json') -Encoding UTF8
# 이 창에서만 환경 변수(앱 프로세스에 물려줌 · 시스템 설정 안 바꿈)
$env:CW_DEVICE_LOG = $out
if ($Soak) {
  $env:CW_LIVE_SOAK = (@{ path = $LivePath; par = $LivePar; hz = 2; minutes = $Minutes; label = 'live-soak'; restore = $true } | ConvertTo-Json -Compress)
  $env:CW_LIVE_SOAK_DIR = $out
} else { Remove-Item Env:CW_LIVE_SOAK -ErrorAction SilentlyContinue }
Start-Process -FilePath $AppExe
Write-Output "작업 폴더: $Work"
Write-Output "시험 파일 복사본: $assets"
Write-Output "기록: $out  (끝나면: .\verdict.ps1 -Work `"$Work`")"
