# 업데이트(사용자 2026-11-21 07:24 "이번에는 업데이트 파일로 만들어서 보내줄 수 있냐?"):
# 이미 설치된 Renat Table(%LOCALAPPDATA%\Programs\Renat Table)의 앱 부분만 바꿔 넣는다 — 작은 파일(약 10MB).
#   바꾸는 것: resources\app(화면·데스크톱 코드) · integrations · BUILD-INFO.txt
#   그대로: Electron 실행 파일 · 앱 안 Blender(resources\blender) · 바로가기 · 작업 파일·설정(앱 폴더 밖)
#   예전 판 앱 부분은 %LOCALAPPDATA%\Renat Table\installer\before-update-<시각>에 옮겨 둠(되돌리기용)
# 설치가 없거나 Electron 판이 다르면 바꾸지 않고 전체 설치 프로그램을 쓰라고 알림. 관리자 권한 없음.
# 업데이트 exe 안에서는 이 파일 이름이 install.ps1(설치 프로그램과 같은 껍데기 setup-stub.cs가 돌림).
# 시험용 손잡이: -Dest <폴더> -Cache <폴더> -NoLaunch
param([string]$Dest = (Join-Path $env:LOCALAPPDATA 'Programs\Renat Table'), [string]$Cache = (Join-Path $env:LOCALAPPDATA 'Renat Table\installer'), [switch]$NoLaunch, [switch]$NoShortcuts)
$ErrorActionPreference = 'Stop'
$Src = $PSScriptRoot
New-Item -ItemType Directory -Force -Path $Cache | Out-Null
$Log = Join-Path $Cache 'update.log'
$Zip = Get-ChildItem -Path $Src -Filter 'Renat-Table-*-Windows.zip' | Select-Object -First 1

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Renat Table 업데이트'; $form.Width = 460; $form.Height = 170; $form.StartPosition = 'CenterScreen'; $form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false; $form.MinimizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$label = New-Object System.Windows.Forms.Label; $label.Left = 18; $label.Top = 18; $label.Width = 410; $label.Height = 44; $label.Text = '준비 중…'
$bar = New-Object System.Windows.Forms.ProgressBar; $bar.Left = 18; $bar.Top = 70; $bar.Width = 410; $bar.Height = 14; $bar.Style = 'Marquee'; $bar.MarqueeAnimationSpeed = 25
$form.Controls.Add($label); $form.Controls.Add($bar); $form.Show(); [System.Windows.Forms.Application]::DoEvents()
function Note($m) { $label.Text = $m; Add-Content -Path $Log -Value ("{0} {1}" -f (Get-Date -Format 'HH:mm:ss'), $m) -Encoding UTF8; [System.Windows.Forms.Application]::DoEvents() }
function Stop-With($msg, $code) { Note $msg; [System.Windows.Forms.MessageBox]::Show($msg, 'Renat Table 업데이트') | Out-Null; $form.Close(); exit $code }

try {
  Note "업데이트 시작 · $($Zip.Name)"
  if (-not $Zip) { throw '업데이트 파일 안에 앱 ZIP이 없어요' }
  if (-not (Test-Path (Join-Path $Dest 'Renat Table.exe'))) { Stop-With "설치된 Renat Table이 없어요($Dest). 먼저 전체 설치 프로그램(Renat-Table-Setup)으로 설치해 주세요." 3 }
  if (Get-Process -Name 'Renat Table' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Dest) }) { Stop-With 'Renat Table이 켜져 있어요. 저장하고 닫은 뒤 업데이트 파일을 다시 눌러 주세요.' 2 }

  Note '새 판 푸는 중…'
  $tmp = Join-Path $Cache 'update-unpack'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  Expand-Archive -Path $Zip.FullName -DestinationPath $tmp -Force
  $new = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
  if (-not (Test-Path (Join-Path $new.FullName 'resources\app\package.json'))) { throw '업데이트 안에 앱 부분이 없어요' }
  $want = (Get-Content -Raw (Join-Path $new.FullName 'version')).Trim()
  $have = if (Test-Path (Join-Path $Dest 'version')) { (Get-Content -Raw (Join-Path $Dest 'version')).Trim() } else { '?' }
  if ($want -ne $have) { Remove-Item -Recurse -Force $tmp; Stop-With "설치된 판의 Electron($have)이 이 업데이트($want)와 달라요. 전체 설치 프로그램(Renat-Table-Setup)을 써 주세요." 4 }

  # 바꿔 넣기 — 예전 것은 옮겨 둠(되돌리기용). 중간에 실패하면 예전 것을 다시 넣음
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $keep = Join-Path $Cache "before-update-$stamp"
  New-Item -ItemType Directory -Force -Path $keep | Out-Null
  $parts = @('resources\app', 'BUILD-INFO.txt')
  $moved = @()
  Note '앱 부분 바꾸는 중…'
  # UPDATE-LOCK-01(PC 11-21 14:55): integrations 안 파일은 켜 둔 Max·TD가 쥐고 있을 수 있음(폴더 옮기기가 막힘 → 반쯤 옮겨진 채로 남았음).
  # 그래서 integrations는 옮기지 않고 **덮어 복사**(robocopy /E) — 예전 것은 먼저 사본으로 남김. 쥔 파일 하나는 건너뛰고 기록.
  $oldI = Join-Path $Dest 'integrations'; $newI = Join-Path $new.FullName 'integrations'
  if (Test-Path $oldI) { & robocopy $oldI (Join-Path $keep 'integrations') /E /R:0 /W:0 /NFL /NDL /NJH /NJS /NP | Out-Null }
  if (Test-Path $newI) {
    & robocopy $newI $oldI /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    $rc = $LASTEXITCODE
    if ($rc -ge 8) { throw "integrations 복사 실패(robocopy $rc) — 켜 둔 Max·TouchDesigner를 닫고 다시 해 주세요" }
    Note "integrations 덮어 씀(robocopy $rc)"
    # NO-SOLARPUNK-01(사용자 11-21 19:09 "데이터에서 지워"): 덮어 복사는 없어진 파일을 남기므로, 뺀 예제는 이름으로 지움(예전 사본 $keep에는 남음 — 되돌리기용)
    foreach ($gone in @('tree', 'blender-embed\examples\solarpunk-branches.blend')) {
      $g = Join-Path $oldI $gone
      if (Test-Path $g) { Remove-Item -Recurse -Force $g -ErrorAction SilentlyContinue; Note "뺀 예제 지움: $gone" }
    }
  }
  try {
    foreach ($p in $parts) {
      $old = Join-Path $Dest $p
      if (Test-Path $old) { $to = Join-Path $keep $p; New-Item -ItemType Directory -Force -Path (Split-Path $to) | Out-Null; Move-Item -Path $old -Destination $to; $moved += $p }
      $src = Join-Path $new.FullName $p
      if (Test-Path $src) { Move-Item -Path $src -Destination $old }
    }
  } catch {
    Note "바꿔 넣기 실패 — 예전 판으로 되돌리는 중: $($_.Exception.Message)"
    foreach ($p in $moved) { $cur = Join-Path $Dest $p; if (Test-Path $cur) { Remove-Item -Recurse -Force $cur }; Move-Item -Path (Join-Path $keep $p) -Destination $cur }
    throw
  }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  $build = (Get-Content -Encoding UTF8 (Join-Path $Dest 'BUILD-INFO.txt') -ErrorAction SilentlyContinue | Where-Object { $_ -like 'Commit:*' } | Select-Object -First 1)
  Note "업데이트 끝 · $build · 예전 판은 $keep"
  if (-not $NoLaunch) { Start-Process -FilePath (Join-Path $Dest 'Renat Table.exe') }
  $form.Close(); exit 0
} catch {
  Note "실패: $($_.Exception.Message)"
  [System.Windows.Forms.MessageBox]::Show("업데이트하지 못했어요.`n`n$($_.Exception.Message)`n`n기록: $Log", 'Renat Table 업데이트') | Out-Null
  $form.Close(); exit 1
}
