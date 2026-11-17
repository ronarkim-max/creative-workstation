# WIN-KIT-01 (2026-11-17) — Windows 실행본 실측 준비·켜기. 순서·판정: docs/working/WIN_KIT_20261117.md
#  - 새 작업 폴더에 **별도 프로필**(profile\)·**시험 라이브러리**(library\)·기록(out\)·시험 파일(assets\)을 만든다. 사용자 문서/Creative-Workstation/Library와 평소 프로필은 건드리지 않음.
#  - 앱을 CW_DEVICE_LOG=out · CW_WIN_KIT_LIBRARY=library · --user-data-dir=profile 로 켠다(그때만 시험 기록·시험 라이브러리). launch.ps1을 만들어 같은 조건으로 다시 켤 수 있게.
#  - 설치·관리자 권한·서비스·레지스트리 변경 없음.
param(
  [Parameter(Mandatory = $true)][string]$AppExe,
  [string]$Work = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) ("Creative-Workstation\win-kit\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))),
  [switch]$NoLaunch
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath $AppExe -PathType Leaf)) { throw "앱 exe가 없어요: $AppExe" }
if (Test-Path -LiteralPath $Work) { throw "작업 폴더가 이미 있어요(덮지 않음): $Work" }
$AppExe = (Resolve-Path -LiteralPath $AppExe).Path
foreach ($d in 'profile', 'library', 'out', 'assets') { New-Item -ItemType Directory -Path (Join-Path $Work $d) | Out-Null }
# 키트 설정(다른 스크립트가 읽음)
[ordered]@{ appExe = $AppExe; work = $Work; created = (Get-Date -Format o) } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Work 'kit.json') -Encoding UTF8
# 같은 조건으로 다시 켜는 스크립트(강제 종료 뒤·중복 실행 시험이 씀)
@"
`$env:CW_DEVICE_LOG = '$(Join-Path $Work 'out')'
`$env:CW_WIN_KIT_LIBRARY = '$(Join-Path $Work 'library')'
Start-Process -FilePath '$AppExe' -ArgumentList '--user-data-dir="$(Join-Path $Work 'profile')"'
"@ | Set-Content -LiteralPath (Join-Path $Work 'launch.ps1') -Encoding UTF8
# CW-107: 손상 파일(열기 창으로 엶 — 지금 작품이 그대로인지 사람이 봄)
$a = Join-Path $Work 'assets'
# 잘린 것·종류가 다른 것은 BOM 없이(BOM이 붙으면 둘 다 "JSON이 아님"으로만 걸려 시험 뜻이 흐려짐 — 실측 2026-11-17)
[IO.File]::WriteAllText((Join-Path $a 'broken-truncated.cw.json'), '{"kind":"creative-workstation-project","version":1,"composition":{"nodes":{', (New-Object Text.UTF8Encoding($false)))
Set-Content -LiteralPath (Join-Path $a 'broken-garbage.cw.json') -Value ([string]::new([char]0x2591, 64)) -Encoding UTF8
[IO.File]::WriteAllText((Join-Path $a 'broken-wrong-kind.cw.json'), '{"kind":"not-a-project","version":1}', (New-Object Text.UTF8Encoding($false)))
[IO.File]::WriteAllBytes((Join-Path $a 'broken-binary.cw.json'), [byte[]](0..255))
# 사람 확인 칸(전부 비어 있음 — 눈으로 본 뒤 true/false). 판정기는 빈 칸을 PASS로 치지 않음.
$manual = [ordered]@{ checks = [ordered]@{} }
foreach ($k in 'cw107.openCorrupt','cw107.libraryNotice','cw107.versionRestore','cw203.recoveryRestored','cw203.duplicateFocus','cw207.honestNotice','cw207.recoversAfterRelease','pk05.pickMatches','cw906.keyboardAll','pk19.twoHours','pk19.dualMonitor') {
  $manual.checks[$k] = [ordered]@{ pass = $null; note = '' }
}
$manual | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $Work 'out\manual.json') -Encoding UTF8
if (-not $NoLaunch) { & (Join-Path $Work 'launch.ps1') }
Write-Output "작업 폴더: $Work"
Write-Output "다시 켜기: & '$(Join-Path $Work 'launch.ps1')'   끝나면: .\verdict.ps1 -Work `"$Work`""
