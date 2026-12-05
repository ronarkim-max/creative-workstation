# UX-R5-02 원터치 설치 프로그램 만들기(Windows에서): setup-stub.cs를 Windows에 들어 있는 .NET Framework csc.exe로 컴파일하며
# 앱 ZIP · install.ps1 · 라이선스를 안에 넣어 exe 하나로 만든다. 새로 설치하는 도구·관리자 권한 없음(IExpress는 관리자 권한이 있어야 보고 파일을 써서 쓰지 않음).
# 쓰기: powershell -ExecutionPolicy Bypass -File make-setup.ps1 -Dir <ZIP·스크립트가 있는 폴더> -Out <만들 exe 경로>
# 서명 없는 exe라 처음 켤 때 Windows SmartScreen이 "추가 정보 → 실행"을 물을 수 있음.
param([Parameter(Mandatory)][string]$Dir, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
$log = Join-Path (Split-Path $Out) 'make-setup.log'
try {
  $zip = Get-ChildItem -Path $Dir -Filter 'Renat-Table-*-Windows.zip' | Select-Object -First 1
  if (-not $zip) { throw "앱 ZIP이 없어요: $Dir" }
  $res = @((Join-Path $Dir 'install.ps1'), $zip.FullName, (Join-Path $Dir 'BLENDER_EMBED_LICENSE.md'))
  foreach ($f in $res + @((Join-Path $Dir 'setup-stub.cs'))) { if (-not (Test-Path $f)) { throw "없음: $f" } }
  # V1-SETUP-01: 있으면 함께 넣음 — 예시 작품 묶음, 고정 판 Blender ZIP(그러면 설치 때 내려받지 않음)
  foreach ($opt in 'renat-examples.zip', 'blender-5.3.0-windows-x64.zip', 'renat-mcp-kit.zip') { $p = Join-Path $Dir $opt; if (Test-Path $p) { $res += $p } }
  $csc = @("$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe", "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $csc) { throw '.NET Framework 4 csc.exe가 없어요' }
  $args2 = @('/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/reference:System.Windows.Forms.dll', "/out:$Out")
  foreach ($f in $res) { $args2 += "/resource:$f,$(Split-Path $f -Leaf)" }
  $args2 += (Join-Path $Dir 'setup-stub.cs')
  if (Test-Path $Out) { Remove-Item -Force $Out }
  $o = & $csc @args2 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Out)) { throw "csc 실패(exit $LASTEXITCODE): $o" }
  $h = (Get-FileHash -Algorithm SHA256 $Out).Hash.ToLower()
  "OK $Out $((Get-Item $Out).Length) sha256=$h" | Set-Content -Path $log -Encoding UTF8
} catch { "FAIL $($_.Exception.Message)" | Set-Content -Path $log -Encoding UTF8; exit 1 }
