# UX-R5-02 원터치 설치(사용자 2026-11-20 15:29 "간단하게 원터치로 설치할 수 있는 설치 프로그램"):
# 설치 프로그램(.exe, IExpress 자체 압축)을 두 번 누르면 이 스크립트가 돈다 — 관리자 권한·레지스트리 없음, 사용자 폴더에만 씀.
#   1) %LOCALAPPDATA%\Programs\Renat Table 에 앱을 풂(예전 판이 있으면 바꿔 넣음 — 작업 파일·설정은 앱 폴더 밖에 있어 그대로)
#   2) 앱 안 Blender: 예전 판에 있던 것을 옮기거나, 이 PC의 Blender ZIP을 찾거나, 공식 사이트에서 받아(약 425MB, 지문 확인) 넣음
#   3) 바탕화면·시작 메뉴 바로가기(Renat Table · Renat Table 지우기) → 앱을 켬
# 시험용 손잡이: -Dest <폴더> -Cache <폴더> -NoShortcuts -NoLaunch (설치 프로그램은 아무것도 넘기지 않음 = 보통 설치)
#   2c) AI 짓기 도구(V1-SETUP-02, 사용자 2026-12-05 "다른 컴퓨터에 깔아도 쓸 수 있게"): renat-mcp-kit.zip → 문서\Creative-Workstation\mcp
#       uv·Python 3.12는 _tools에, MCP 서버(Blender·Max·Pd)는 없을 때만 넣고 .venv를 인터넷 없이 만듦(이미 되는 서버는 건드리지 않음 · 깨진 .venv는 지우지 않고 옆으로 치움)
#       TDMCP.tox는 Derivative 라이선스라 싣지 않고 공식 배포처에서 받아 지문 확인 · Claude Code가 없으면 설치할지 물음(로그인은 본인)
#   2b) 예시 작품(V1-SETUP-01, 사용자 2026-12-04): 설치 프로그램 안 renat-examples.zip → 문서\Renat Table 예시 작품 (이미 있는 작품 폴더는 덮지 않음 — 사용자가 고친 것 보존)
param([string]$Dest = (Join-Path $env:LOCALAPPDATA 'Programs\Renat Table'), [string]$Cache = (Join-Path $env:LOCALAPPDATA 'Renat Table\installer'), [string]$Examples = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Renat Table 예시 작품'), [string]$McpRoot = (Join-Path $env:USERPROFILE 'Documents\Creative-Workstation\mcp'), [switch]$NoShortcuts, [switch]$NoLaunch, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$Src = $PSScriptRoot
New-Item -ItemType Directory -Force -Path $Cache | Out-Null
$Log = Join-Path $Cache 'install.log'
$Zip = Get-ChildItem -Path $Src -Filter 'Renat-Table-*-Windows.zip' | Select-Object -First 1

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Renat Table 설치'; $form.Width = 460; $form.Height = 170; $form.StartPosition = 'CenterScreen'; $form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false; $form.MinimizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$label = New-Object System.Windows.Forms.Label; $label.Left = 18; $label.Top = 18; $label.Width = 410; $label.Height = 44; $label.Text = '준비 중…'
$bar = New-Object System.Windows.Forms.ProgressBar; $bar.Left = 18; $bar.Top = 70; $bar.Width = 410; $bar.Height = 14; $bar.Style = 'Marquee'; $bar.MarqueeAnimationSpeed = 25
$form.Controls.Add($label); $form.Controls.Add($bar); $form.Show(); [System.Windows.Forms.Application]::DoEvents()

function Note($m) { $label.Text = $m; Add-Content -Path $Log -Value ("{0} {1}" -f (Get-Date -Format 'HH:mm:ss'), $m) -Encoding UTF8; [System.Windows.Forms.Application]::DoEvents() }
function Wait-Proc($p) { $null = $p.Handle; while (-not $p.HasExited) { Start-Sleep -Milliseconds 150; [System.Windows.Forms.Application]::DoEvents() }; return $p.ExitCode }
function Run-Exe($file, $argList, $tag) { $o = Join-Path $Cache "$tag.out.txt"; $e = Join-Path $Cache "$tag.err.txt"; $c = Wait-Proc (Start-Process -FilePath $file -ArgumentList $argList -WindowStyle Hidden -PassThru -RedirectStandardOutput $o -RedirectStandardError $e); Get-Content $o, $e -ErrorAction SilentlyContinue | Add-Content -Path $Log -Encoding UTF8; return $c }
function Q($x) { "`"$x`"" }
function Run-Ps($file, $argList) { Wait-Proc (Start-Process -FilePath 'powershell.exe' -ArgumentList (@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$file`"") + $argList) -WindowStyle Hidden -PassThru) }

try {
  Note "설치 시작 · $($Zip.Name)"
  if (-not $Zip) { throw '설치 파일 안에 앱 ZIP이 없어요' }
  if (Get-Process -Name 'Renat Table' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Dest) }) {
    [System.Windows.Forms.MessageBox]::Show('설치된 Renat Table이 켜져 있어요. 저장하고 닫은 뒤 설치 프로그램을 다시 눌러 주세요.', 'Renat Table 설치') | Out-Null
    Note '켜져 있는 앱 때문에 멈춤'; $form.Close(); exit 2
  }

  # 1) 풀기 — 임시 자리에 풀고 바꿔 넣음(중간에 끊겨도 예전 판이 반쯤 지워지지 않게)
  Note '앱 푸는 중…'
  $tmp = Join-Path $Cache 'unpack'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  $job = Start-Job -ScriptBlock { param($z, $t) Expand-Archive -Path $z -DestinationPath $t -Force } -ArgumentList $Zip.FullName, $tmp
  while ($job.State -eq 'Running') { Start-Sleep -Milliseconds 150; [System.Windows.Forms.Application]::DoEvents() }
  Receive-Job $job -ErrorAction Stop | Out-Null; Remove-Job $job
  $newApp = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
  if (-not (Test-Path (Join-Path $newApp.FullName 'Renat Table.exe'))) { throw '풀린 앱에 Renat Table.exe가 없어요' }

  # INSTALL-INPLACE-01(12-04 PC: Max가 integrations\live-max를 쥐고 있어 '지우고 넣기'가 중간에 멈춰 integrations 대부분이 지워졌음):
  # 이미 설치된 곳은 **지우지 않고** robocopy 거울 복사로 바꿔 넣음 — 잠긴 파일은 그대로 두고 알림(다음에 다시 누르면 마저), 앱 안 Blender 폴더는 건드리지 않음(/XD).
  $locked = 0
  if (Test-Path (Join-Path $Dest 'Renat Table.exe')) {
    Note '앱 바꿔 넣는 중(잠긴 파일은 그대로 두고 알려요)…'
    $rlog = Join-Path $Cache 'robocopy.log'
    $rp = Start-Process -FilePath 'robocopy.exe' -ArgumentList @("`"$($newApp.FullName)`"", "`"$Dest`"", '/MIR', '/XD', "`"$(Join-Path $Dest 'resources\blender')`"", '/XF', 'uninstall.ps1', '/R:2', '/W:1', '/NP', '/NDL', "/LOG:`"$rlog`"") -WindowStyle Hidden -PassThru -Wait
    if ($rp.ExitCode -ge 8) { $locked = @(Select-String -Path $rlog -Pattern 'ERROR' -ErrorAction SilentlyContinue).Count; Note "바꾸지 못한 파일 $locked개(다른 프로그램이 쓰는 중) — $rlog" }
  } else {
    if (Test-Path $Dest) { Remove-Item -Recurse -Force $Dest }
    New-Item -ItemType Directory -Force -Path (Split-Path $Dest) | Out-Null
    Move-Item -Path $newApp.FullName -Destination $Dest
  }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  $keptBlender = Join-Path $Cache 'blender-kept' # 예전 판이 옮겨 둔 것이 남아 있으면 되돌려 씀(아래)

  # 2) 앱 안 Blender
  $blenderDir = Join-Path $Dest 'resources\blender'
  if (Test-Path (Join-Path $blenderDir 'blender.exe')) {
    Note '앱 안 Blender 그대로(이미 있음)'
  } elseif (Test-Path (Join-Path $keptBlender 'blender.exe')) {
    Note '앱 안 Blender 다시 넣는 중(예전 판 것)…'
    Move-Item -Path $keptBlender -Destination $blenderDir
  } else {
    $name = 'blender-5.3.0-windows-x64.zip'
    $cands = @((Join-Path $Src $name), (Join-Path $Cache $name), (Join-Path $env:USERPROFILE "Downloads\renat-blender\$name"), 'C:\Users\User\orca\workspaces\r4-kit\blend-20261118\blender-dl\blender-5.3.0-windows-x64.zip')
    $bz = $cands | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $bz) {
      Note 'Blender 받는 중(공식 사이트 · 약 425MB · 몇 분)…'
      $code = Run-Ps (Join-Path $Dest 'integrations\blender-embed\fetch.ps1') @('-OutDir', "`"$Cache`"")
      $bz = Join-Path $Cache $name
      if ($code -ne 0 -or -not (Test-Path $bz)) { throw 'Blender를 받지 못했어요 — 인터넷 연결을 확인하고 설치 프로그램을 다시 눌러 주세요(앱은 Blender 없이도 켜져요)' }
    }
    Note '앱 안 Blender 넣는 중(1~2분)…'
    $code = Run-Ps (Join-Path $Dest 'integrations\blender-embed\embed-local.ps1') @('-AppDir', "`"$Dest`"", '-BlenderZip', "`"$bz`"", '-License', "`"$(Join-Path $Src 'BLENDER_EMBED_LICENSE.md')`"", '-Log', "`"$Log`"")
    if ($code -ne 0) { throw "Blender 넣기 실패(exit $code) — $Log" }
  }

  # 2c) AI 짓기 도구 — 실패해도 앱 설치는 계속(무엇이 빠졌는지 끝에 알림)
  $mcpMissing = @()
  $kitZip = Join-Path $Src 'renat-mcp-kit.zip'
  if (Test-Path $kitZip) {
    try {
      Note 'AI 짓기 도구 넣는 중(Blender·Max·Pd MCP · 인터넷 없이)…'
      $kt = Join-Path $Cache 'mcpkit-unpack'
      if (Test-Path $kt) { Remove-Item -Recurse -Force $kt }
      $job = Start-Job -ScriptBlock { param($z, $t) Expand-Archive -Path $z -DestinationPath $t -Force } -ArgumentList $kitZip, $kt
      while ($job.State -eq 'Running') { Start-Sleep -Milliseconds 150; [System.Windows.Forms.Application]::DoEvents() }
      Receive-Job $job -ErrorAction Stop | Out-Null; Remove-Job $job
      $kit = Join-Path $kt 'mcp-kit'
      $tools = Join-Path $McpRoot '_tools'
      New-Item -ItemType Directory -Force -Path $tools | Out-Null
      # 앱이 찾는 곳 = %USERPROFILE%\Documents(앱 mcp-hub.cjs·mcp_hub.py와 같음 — OneDrive 문서 폴더 아님)
      if (-not (Test-Path (Join-Path $tools 'uv.exe'))) { Copy-Item (Join-Path $kit 'uv.exe') (Join-Path $tools 'uv.exe.tmp'); Move-Item (Join-Path $tools 'uv.exe.tmp') (Join-Path $tools 'uv.exe') }
      if (-not (Test-Path (Join-Path $tools 'python\python.exe'))) {
        # 중간에 끊긴 복사(python.exe 없음)는 옆으로 치우고 새로 — 임시 이름에 복사한 뒤 바꿔 달기
        if (Test-Path (Join-Path $tools 'python')) { Rename-Item (Join-Path $tools 'python') ('python.partial-' + (Get-Date -Format 'yyyyMMddHHmmss')) }
        $pt = Join-Path $tools 'python.tmp'; if (Test-Path $pt) { Remove-Item -Recurse -Force $pt }
        Copy-Item -Recurse (Join-Path $kit 'python') $pt; Rename-Item $pt 'python'
      }
      Copy-Item -Force (Join-Path $kit 'THIRD_PARTY.txt') $tools
      $uvx = Join-Path $tools 'uv.exe'; $pyx = Join-Path $tools 'python\python.exe'; $wh = Join-Path $kit 'wheels'
      $env:UV_CACHE_DIR = Join-Path $Cache 'uv-cache'; $env:UV_PYTHON_DOWNLOADS = 'never'; $env:UV_OFFLINE = '1'
      $probe = @{ 'maxmsp-mcp' = 'import socketio, mcp.server.fastmcp'; 'blender-lab-server' = 'import blmcp, mcp'; 'pd-mcp-server' = 'import puredata_mcp.server, mcp' }
      $projWheel = @{ 'blender-lab-server' = 'blender_mcp-*.whl'; 'pd-mcp-server' = 'puredata_mcp-*.whl' }
      foreach ($s in @('blender-lab-server', 'maxmsp-mcp', 'pd-mcp-server')) {
        try {
        $d = Join-Path $McpRoot $s
        if (-not (Test-Path $d)) { Copy-Item -Recurse (Join-Path $kit "servers\$s") $d }
        $vp = Join-Path $d '.venv\Scripts\python.exe'
        if ((Test-Path $vp) -and ((Run-Exe $vp @('-c', (Q $probe[$s])) "probe-$s") -eq 0)) { Note "AI 짓기 도구 그대로(이미 됨): $s"; continue }
        if (Test-Path (Join-Path $d '.venv')) { Rename-Item (Join-Path $d '.venv') (".venv.broken-" + (Get-Date -Format 'yyyyMMddHHmmss')) }
        $req = Join-Path $d 'requirements.cw-lock.txt'
        if (-not (Test-Path $req)) { Copy-Item (Join-Path $kit "servers\$s\requirements.cw-lock.txt") $req }
        Note "AI 짓기 도구 준비 중: $s…"
        $ok = (Run-Exe $uvx @('venv', '--python', (Q $pyx), (Q (Join-Path $d '.venv'))) "venv-$s") -eq 0
        if ($ok) { $ok = (Run-Exe $uvx @('pip', 'install', '--python', (Q $vp), '--offline', '--no-index', '--find-links', (Q $wh), '-r', (Q $req)) "pip-$s") -eq 0 }
        if ($ok -and $projWheel[$s]) { $w = Get-ChildItem $wh -Filter $projWheel[$s] | Select-Object -First 1; $ok = $w -and ((Run-Exe $uvx @('pip', 'install', '--python', (Q $vp), '--offline', '--no-index', '--no-deps', (Q $w.FullName)) "proj-$s") -eq 0) }
        if ($ok) { $ok = (Run-Exe $vp @('-c', (Q $probe[$s])) "probe2-$s") -eq 0 }
        if ($ok) { Note "AI 짓기 도구 됨: $s" } else { $mcpMissing += $s; Note "AI 짓기 도구 실패: $s — $Log" }
        } catch { $mcpMissing += $s; Note "AI 짓기 도구 실패: $s — $($_.Exception.Message)" }  # 하나가 막혀도(파일 잠김 등) 나머지는 계속
      }
      Remove-Item -Recurse -Force $kt -ErrorAction SilentlyContinue
    } catch { $mcpMissing += 'MCP 키트'; Note "AI 짓기 도구 넣기 실패: $($_.Exception.Message)" }
    # TDMCP.tox(Derivative · TouchDesigner 이용자 전용 공유 라이선스) — 공식 배포처에서 받고 지문 확인(TouchDesigner가 있어야 씀)
    $tox = Join-Path $McpRoot 'TDMCP.tox'
    if (-not (Test-Path $tox)) {
      try {
        Note 'TouchDesigner MCP(TDMCP 1.1.56) 받는 중(공식 배포처)…'
        $tt = "$tox.download"
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072  # TLS 1.2(옛 Windows 10의 PS 5.1)
        Invoke-WebRequest -TimeoutSec 60 -UseBasicParsing -Uri 'https://github.com/TouchDesigner/TDMCP/releases/download/1.1.56/TDMCP.tox' -OutFile $tt
        if ((Get-FileHash $tt -Algorithm SHA256).Hash -ne 'C7EEB31D259704D3A21A967130E12BF54321D2F2E1C869669FE0A1B35FF2D441') { Remove-Item -Force $tt; throw '지문이 달라요' }
        Move-Item $tt $tox
      } catch { $mcpMissing += 'TDMCP(TouchDesigner)'; Note "TDMCP 받기 실패: $($_.Exception.Message) — 인터넷 연결 뒤 설치 프로그램을 다시 누르면 받아요" }
    }
  }
  # Claude Code(AI 짓기의 두뇌 · 본인 Claude 로그인) — 없으면 설치할지 물음
  $claude = (Get-Command claude -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $env:USERPROFILE '.local\bin\claude.exe'))
  if (-not $claude -and -not $Quiet) {
    $a = [System.Windows.Forms.MessageBox]::Show("AI로 짓기에는 Claude Code가 필요해요(이 PC에 없음).`n지금 설치할까요? (winget · Anthropic.ClaudeCode)`n`n설치 뒤 한 번 'claude'를 켜서 본인 Claude 계정으로 로그인해야 해요.", 'Renat Table 설치', 'YesNo')
    if ($a -eq 'Yes') {
      Note 'Claude Code 설치 중(winget)…'
      $wg = Get-Command winget -ErrorAction SilentlyContinue
      if (-not $wg -or (Run-Exe $wg.Source @('install', '-e', '--id', 'Anthropic.ClaudeCode', '--accept-source-agreements', '--accept-package-agreements', '--silent') 'winget-claude') -ne 0) { $mcpMissing += 'Claude Code'; Note 'Claude Code 설치 못 함 — https://claude.com/claude-code 에서 설치해 주세요' }
    } else { $mcpMissing += 'Claude Code(설치 안 함)' }
  }

  # 2b) 예시 작품 — 폴더마다 따로: 없을 때만 넣음(있으면 사용자 것 그대로)
  $exZip = Join-Path $Src 'renat-examples.zip'
  if (Test-Path $exZip) {
    Note '예시 작품 넣는 중…'
    $exTmp = Join-Path $Cache 'examples-unpack'
    if (Test-Path $exTmp) { Remove-Item -Recurse -Force $exTmp }
    Expand-Archive -Path $exZip -DestinationPath $exTmp -Force
    New-Item -ItemType Directory -Force -Path $Examples | Out-Null
    foreach ($item in Get-ChildItem -Path $exTmp) {
      $to = Join-Path $Examples $item.Name
      if (Test-Path $to) { Note "예시 작품 그대로 둠(이미 있음): $($item.Name)"; continue }
      Move-Item -Path $item.FullName -Destination $to
    }
    Remove-Item -Recurse -Force $exTmp -ErrorAction SilentlyContinue
  }

  # 3) 바로가기 + 지우기
  if ($NoShortcuts) { Note "시험 설치 — 바로가기 건너뜀 · AI 짓기 빠진 것: $($mcpMissing -join ', ')"; $form.Close(); if ($mcpMissing | Where-Object { $_ -notlike 'Claude*' -and $_ -notlike 'TDMCP*' }) { exit 3 }; exit 0 }
  Note '바로가기 만드는 중…'
  $un = Join-Path $Dest 'uninstall.ps1'
  Set-Content -Path $un -Encoding UTF8 -Value @"
# Renat Table 지우기 — 앱 폴더와 바로가기만 지움(작업 파일·설정은 그대로)
Get-Process -Name 'Renat Table' -ErrorAction SilentlyContinue | Where-Object { `$_.Path -and `$_.Path.StartsWith('$Dest') } | Stop-Process
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Renat Table.lnk')
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path ([Environment]::GetFolderPath('Programs')) 'Renat Table')
Set-Location `$env:TEMP; Remove-Item -Recurse -Force '$Dest'
"@
  $sh = New-Object -ComObject WScript.Shell
  $exe = Join-Path $Dest 'Renat Table.exe'
  $menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Renat Table'
  New-Item -ItemType Directory -Force -Path $menu | Out-Null
  foreach ($p in @((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Renat Table.lnk'), (Join-Path $menu 'Renat Table.lnk'))) {
    $l = $sh.CreateShortcut($p); $l.TargetPath = $exe; $l.WorkingDirectory = $Dest; $l.IconLocation = "$exe,0"; $l.Save()
  }
  if (Test-Path $Examples) { $l = $sh.CreateShortcut((Join-Path $menu 'Renat Table 예시 작품.lnk')); $l.TargetPath = $Examples; $l.Save() }
  $l = $sh.CreateShortcut((Join-Path $menu 'Renat Table 지우기.lnk')); $l.TargetPath = 'powershell.exe'; $l.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$un`""; $l.Save()

  if ($mcpMissing.Count -and -not $Quiet) { [System.Windows.Forms.MessageBox]::Show("앱은 설치했어요. 다만 AI 짓기 준비 중 빠진 것: $($mcpMissing -join ', ')`n앱은 그대로 쓸 수 있고, 빠진 것만 AI 짓기가 안 돼요. 기록: $Log", 'Renat Table 설치') | Out-Null }
  if ($locked) { [System.Windows.Forms.MessageBox]::Show("설치했어요. 다만 다른 프로그램(예: Max·TouchDesigner)이 쓰고 있던 파일 $locked개는 예전 것 그대로예요.`n그 프로그램을 닫고 설치 프로그램을 한 번 더 누르면 마저 바뀌어요.", 'Renat Table 설치') | Out-Null }
  Note '설치 끝 — 앱을 켜요'
  if (-not $NoLaunch) { Start-Process -FilePath $exe -WorkingDirectory $Dest }
  Start-Sleep -Seconds 2
  $form.Close()
  exit 0
} catch {
  Note "설치 실패: $($_.Exception.Message)"
  $bar.Style = 'Continuous'; $bar.Value = 0
  [System.Windows.Forms.MessageBox]::Show("설치하지 못했어요.`n`n$($_.Exception.Message)`n`n기록: $Log", 'Renat Table 설치') | Out-Null
  $form.Close()
  exit 1
}
