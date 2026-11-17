# AUDIO-KIT-01 (2026-11-17) — 오디오·입력 장치 실측 준비·앱 켜기. 순서: docs/working/AUDIO_KIT_20261117.md
#  - 새 작업 폴더에 out\ 과 사람 칸 manual.json(전부 비어 있음)만 만든다. 사용자 파일·설정은 건드리지 않음.
#  - 앱을 CW_DEVICE_LOG=<작업 폴더>\out 으로 켠다(이 창에서만 — 시스템 환경 변수 안 바꿈). 그때만 음악 편집 체인 칸에 '오디오 장치 측정'이 보임.
param(
  [Parameter(Mandatory = $true)][string]$AppExe,
  [string]$Work = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) ("Creative-Workstation\audio-kit\" + (Get-Date -Format 'yyyyMMdd-HHmmss')))
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath $AppExe -PathType Leaf)) { throw "앱 exe가 없어요: $AppExe" }
if (Test-Path -LiteralPath $Work) { throw "작업 폴더가 이미 있어요(덮지 않음): $Work" }
$out = Join-Path $Work 'out'
New-Item -ItemType Directory -Path $out | Out-Null
$manual = [ordered]@{ checks = [ordered]@{} }
foreach ($k in 'cw108.listen','cw401.realDevice','cw404.listen','cw406.unplug','cw406.replug','pd12.shadow') { $manual.checks[$k] = [ordered]@{ pass = $null; note = '' } }
$manual | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $out 'manual.json') -Encoding UTF8
$env:CW_DEVICE_LOG = $out
Start-Process -FilePath $AppExe
Write-Output "작업 폴더: $Work"
Write-Output "기록: $out  (앱을 닫은 뒤: .\verdict.ps1 -Work `"$Work`")"
