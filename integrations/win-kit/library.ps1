# WIN-KIT-01 · CW-107 · CW-203: 시험 라이브러리(작업 폴더\library — 사용자 라이브러리 아님)를 망가뜨려 둠. **앱을 끈 뒤** 실행하고, 그다음 launch.ps1로 켬.
#  -Mode broken  : library.json을 읽을 수 없는 글로 → 앱이 지우지 않고 알려야 함(판정: 끝난 뒤 파일이 그대로인지 해시 비교)
#  -Mode partial : 쓰다 꺼진 흔적(남은 .tmp · 목록이 가리키는 작품 파일 하나 없음) → 목록은 열리고 빠진 것만 알려야 함
# 결과: out\library-<mode>.json
#  -After       : 앱을 켰다 끈 뒤 같은 -Mode로 다시 실행 → 지금 해시를 out\library-<mode>-after.json에(앱이 지우거나 덮지 않았는지)
param([Parameter(Mandatory = $true)][string]$Work, [Parameter(Mandatory = $true)][ValidateSet('broken', 'partial')][string]$Mode, [switch]$After)
$ErrorActionPreference = 'Stop'
$kit = Get-Content -LiteralPath (Join-Path $Work 'kit.json') -Raw | ConvertFrom-Json
$prof = Join-Path $Work 'profile'
if (Get-CimInstance Win32_Process -Filter "Name = '$([IO.Path]::GetFileName($kit.appExe))'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($prof) }) { throw '시험 앱이 켜져 있어요 — 먼저 끄세요(쓰는 중에 바꾸지 않음)' }
$lib = Join-Path $Work 'library'; $blobs = Join-Path $lib 'blobs'; New-Item -ItemType Directory -Force -Path $blobs | Out-Null
$index = Join-Path $lib 'library.json'
if ($After) {
  $r = [ordered]@{ kind = "library-$Mode-after"; present = (Test-Path -LiteralPath $index); sha256 = if (Test-Path -LiteralPath $index) { (Get-FileHash -LiteralPath $index -Algorithm SHA256).Hash } else { $null }; at = (Get-Date -Format o) }
  $r | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Work "out\library-$Mode-after.json") -Encoding UTF8
  $r | ConvertTo-Json; return
}
# 앱이 읽는 파일은 BOM 없이 쓴다 — Windows PowerShell 5.1의 Set-Content -Encoding UTF8은 BOM을 붙여 JSON.parse가 실패함(실측 2026-11-17: partial이 '빠진 것 알림'이 아니라 '읽을 수 없음'으로 찍힘)
function Write-NoBom([string]$Path, [string]$Text) { [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding($false))) }
if ($Mode -eq 'broken') {
  Write-NoBom $index '{"version":1,"items":[{"id":"x", BROKEN'
} else {
  $h = ('0' * 63) + '1'
  $item = '{"id":"winkit-missing","kind":"capture","name":"빠진 작품 파일","nameEdited":false,"folder":"","tags":[],"createdAt":1,"seconds":1,"media":[],"preview":[],"record":{"t":[0,0.1],"wind":[0,0],"speed":[0,0],"gaps":[],"truncated":false,"projectJson":"@blob:' + $h + '","revision":0}}'
  Write-NoBom $index ('{"version":1,"items":[' + $item + '],"externals":[]}')
  Write-NoBom (Join-Path $lib 'library.json.1234.abcd.tmp') '{"version":1,"items":[{"id":"half'
}
$r = [ordered]@{ kind = 'library-' + $Mode; sha256 = (Get-FileHash -LiteralPath $index -Algorithm SHA256).Hash; at = (Get-Date -Format o) }
$r | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Work "out\library-$Mode.json") -Encoding UTF8
$r | ConvertTo-Json
