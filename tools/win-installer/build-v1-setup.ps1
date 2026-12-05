# V1-SETUP-01(사용자 2026-12-04 "설치 프로그램 … 클릭만 하면 모든 게 세팅 · 예시작품 5개 같이"): Windows PC에서 V1 설치 프로그램(exe 하나)을 만든다.
#  1) 이 PC에 설치된 V1(-App, 기본 %LOCALAPPDATA%\Programs\Renat Table · BUILD-INFO 커밋 확인)을 앱 ZIP으로 — 앱 안 Blender·지우기 글은 빼고(설치 때 따로 넣음)
#  2) 고정 판 Blender ZIP(공식 지문 확인)을 찾아 함께 넣음 → 설치할 때 내려받지 않음. 못 찾으면 공식 사이트에서 받음(fetch.ps1)
#  3) 예시 작품 묶음(renat-examples.zip) · install.ps1 · setup-stub.cs · 라이선스 → make-setup.ps1로 exe 하나
#  3b) MCP 키트(V1-SETUP-02 · build-mcp-kit.ps1이 만든 -Kit\mcp-kit) → renat-mcp-kit.zip
#  4) 시험 설치(-Dest·-Examples를 이 작업 폴더 안으로 · 바로가기·켜기 없음)로 exe를 실제로 풀어 확인
# 읽기만: 설치된 앱 폴더. 쓰기: -Work 폴더 안만. 관리자 권한·레지스트리 없음.
param([Parameter(Mandatory)][string]$Work, [string]$Want = '2b61768d', [string]$App = (Join-Path $env:LOCALAPPDATA 'Programs\Renat Table'), [string]$Kit = '', [switch]$NoTest)
$ErrorActionPreference = 'Stop'
$Log = Join-Path $Work 'build.log'
function Note($m) { $line = "{0} {1}" -f (Get-Date -Format 'HH:mm:ss'), $m; Add-Content -Path $Log -Value $line -Encoding UTF8; Write-Host $line }
try {
  $info = Get-Content (Join-Path $App 'BUILD-INFO.txt') -Raw
  if ($info -notmatch $Want) { throw "설치된 앱이 V1($Want)이 아님 — BUILD-INFO: $info" }
  $Pay = Join-Path $Work 'payload'
  # 앞 판이 중간에 멈춰 남긴 이 스크립트의 작업 폴더(payload·stage)만 지움 — 작업 폴더 밖·다른 파일은 그대로
  # 지우다 잠긴 파일(백신 검사 등)이 있어도 멈추지 않음 — 임시 자리는 판마다 새 이름(stage-<시각>)
  foreach ($d in @($Pay) + @(Get-ChildItem $Work -Directory -Filter 'stage*' | ForEach-Object FullName)) { if (Test-Path $d) { try { Remove-Item -Recurse -Force $d -ErrorAction Stop } catch { if ($d -eq $Pay) { throw } } } }
  New-Item -ItemType Directory -Path $Pay | Out-Null
  Note "시작 · 앱 $App · 커밋 $Want"

  # 1) 앱 ZIP
  $name = "Renat-Table-V1-$Want-Windows"
  $stageRoot = Join-Path $Work ('stage-' + (Get-Date -Format 'HHmmss'))
  $stage = Join-Path $stageRoot $name
  $null = & robocopy $App $stage /E /NFL /NDL /NJH /NJS /NP /XD (Join-Path $App 'resources\blender') /XF uninstall.ps1
  if ($LASTEXITCODE -ge 8) { throw "robocopy 실패 $LASTEXITCODE" }
  if (-not (Test-Path (Join-Path $stage 'Renat Table.exe'))) { throw '복사본에 Renat Table.exe 없음' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = Join-Path $Pay "$name.zip"
  [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
  Note ("앱 ZIP {0:N0} B" -f (Get-Item $zip).Length)
  # 백신 검사 등으로 잠깐 잠긴 파일이 있으면 몇 번 다시(못 지워도 짓기는 계속 — 다음 판 시작 때 지움)
  for ($i = 0; $i -lt 5; $i++) { try { Remove-Item -Recurse -Force $stageRoot -ErrorAction Stop; break } catch { Start-Sleep -Seconds 3 } }

  # 2) Blender ZIP
  $bn = 'blender-5.3.0-windows-x64.zip'; $bsha = '3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8'
  $cands = @((Join-Path $env:LOCALAPPDATA "Renat Table\installer\$bn"), (Join-Path $env:USERPROFILE "Downloads\renat-blender\$bn"), (Join-Path $env:USERPROFILE "orca\workspaces\r4-kit\blend-20261118\blender-dl\$bn"), (Join-Path $env:USERPROFILE "Downloads\$bn"))
  $bz = $null
  foreach ($c in $cands) { if ((Test-Path $c) -and ((Get-FileHash -Algorithm SHA256 $c).Hash.ToLower() -eq $bsha)) { $bz = $c; break } }
  if (-not $bz) {
    Note 'Blender ZIP을 이 PC에서 못 찾음 → 공식 사이트에서 받음(약 425MB)'
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $App 'integrations\blender-embed\fetch.ps1') -OutDir $Work | Out-Null
    $bz = Join-Path $Work $bn
    if (-not (Test-Path $bz) -or (Get-FileHash -Algorithm SHA256 $bz).Hash.ToLower() -ne $bsha) { throw 'Blender ZIP 받기·지문 확인 실패' }
  }
  Copy-Item $bz (Join-Path $Pay $bn)
  Note "Blender ZIP 넣음(지문 확인) · 출처 $bz"

  # 3) 나머지 + exe
  foreach ($f in 'install.ps1', 'setup-stub.cs', 'make-setup.ps1', 'renat-examples.zip', 'BLENDER_EMBED_LICENSE.md') { Copy-Item (Join-Path $Work $f) (Join-Path $Pay $f) }
  if ($Kit) {
    if (-not (Test-Path (Join-Path $Kit 'mcp-kit\uv.exe'))) { throw "MCP 키트가 없음: $Kit" }
    [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $Kit 'mcp-kit'), (Join-Path $Pay 'renat-mcp-kit.zip'), [IO.Compression.CompressionLevel]::Optimal, $true)
    Note ("MCP 키트 ZIP {0:N0} B" -f (Get-Item (Join-Path $Pay 'renat-mcp-kit.zip')).Length)
  }
  $exe = Join-Path $Work 'Renat-Table-V1-Setup.exe'
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Pay 'make-setup.ps1') -Dir $Pay -Out $exe
  $ml = Get-Content (Join-Path $Work 'make-setup.log') -Raw
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $exe)) { throw "exe 만들기 실패: $ml" }
  Note "exe: $ml"

  # 4) 시험 설치(이 작업 폴더 안)
  if (-not $NoTest) {
    $td = Join-Path $Work ('test-install-' + (Get-Date -Format 'HHmmss')); $te = Join-Path $Work ('test-examples-' + (Get-Date -Format 'HHmmss')); $tm = Join-Path $Work ('test-mcp-' + (Get-Date -Format 'HHmmss'))
    Note '시험 설치 시작(바로가기·켜기 없음)'
    $p = Start-Process -FilePath $exe -ArgumentList @('-Dest', "`"$td`"", '-Examples', "`"$te`"", '-McpRoot', "`"$tm`"", '-Cache', "`"$(Join-Path $Work 'test-cache')`"", '-NoShortcuts', '-NoLaunch', '-Quiet') -PassThru -Wait
    $ok = (Test-Path (Join-Path $td 'Renat Table.exe')) -and (Test-Path (Join-Path $td 'resources\blender\blender.exe'))
    $ex = @(Get-ChildItem $te -Directory -ErrorAction SilentlyContinue).Count
    $bi = Get-Content (Join-Path $td 'BUILD-INFO.txt') -Raw -ErrorAction SilentlyContinue
    Note "시험 설치 exit=$($p.ExitCode) 앱·Blender=$ok 예시작품폴더=$ex BUILD=$(($bi -split "`n")[0..2] -join ' | ')"
    $venvs = @('blender-lab-server', 'maxmsp-mcp', 'pd-mcp-server' | Where-Object { Test-Path (Join-Path $tm "$_\.venv\Scripts\python.exe") }).Count
    Note "시험 설치 MCP: venv $venvs/3 · uv=$(Test-Path (Join-Path $tm '_tools\uv.exe')) · TDMCP=$(Test-Path (Join-Path $tm 'TDMCP.tox'))"
    if ($p.ExitCode -ne 0 -or -not $ok -or $ex -ne 5 -or ($Kit -and $venvs -ne 3)) { throw '시험 설치 확인 실패' }
  }
  Remove-Item -Recurse -Force $Pay
  Note 'DONE'
} catch { Note "FAIL $($_.Exception.Message)"; exit 1 }
