# PD-EXT-GEN: Windows용 Pd External(.dll) 짓기 — 같은 생성기·정적 검사(ext-win.cjs → ext-gen.cjs) + 휴대용 zig cc.
# 쓰기: powershell -ExecutionPolicy Bypass -File build-ext.ps1 -Example wavefold [-PdDir "C:\Program Files\Pd"] [-OutDir <폴더>]
#       powershell -ExecutionPolicy Bypass -File build-ext.ps1 -Spec spec.json
# 결과: <OutDir>\<이름>.dll (Pd 0.57 64비트가 읽는 이름 규칙: <이름>.dll 또는 .m_amd64 — 여기서는 .dll) + imports.json(가져오기 표 검사)
# 안전(정직하게): 정적 검사·가져오기 표 검사는 Linux와 같지만, PC에서는 namespace 격리가 없다 — 빌드는 그냥 zig 프로세스,
#   로드 시험은 따로 pd.com 프로세스(앱 프로세스 아님, 시간 제한 test-ext.ps1). 승인 전에는 Pd 검색 경로에 넣지 않는다.
param([string]$Example, [string]$Spec, [string]$PdDir = '', [string]$PdInclude = '', [string]$OutDir = '')
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Gen = Join-Path (Split-Path -Parent $Here) 'ext-win.cjs'
$Zig = Join-Path $env:LOCALAPPDATA 'Renat Table\toolchain\zig\0.15.2\zig.exe'
if (-not (Test-Path $Zig)) { throw "zig 없음: $Zig — 먼저 get-zig.ps1 -Go" }
if (-not $PdDir) { foreach ($c in @("$env:ProgramFiles\Pd", "${env:ProgramFiles(x86)}\Pd", "$env:LOCALAPPDATA\Programs\Pd")) { if (Test-Path (Join-Path $c 'bin\pd.dll')) { $PdDir = $c; break } } }
if (-not $PdDir -or -not (Test-Path (Join-Path $PdDir 'bin\pd.dll'))) { throw "Pd 설치 폴더를 못 찾음 — -PdDir 로 주기(bin\pd.dll 이 있는 곳)" }
$Inc = if ($PdInclude) { $PdInclude } else { Join-Path $PdDir 'src' }
if (-not (Test-Path (Join-Path $Inc 'm_pd.h'))) { throw "m_pd.h 없음: $Inc (Pd 설치본의 src\m_pd.h — 다른 곳이면 -PdInclude <m_pd.h 폴더>)" }
if (-not $OutDir) { $OutDir = Join-Path $env:LOCALAPPDATA 'Renat Table\pd-ext\build' }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$Work = Join-Path $OutDir ('.w-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force -Path $Work | Out-Null
try {
  $src = Join-Path $Work 'ext.c'
  $which = if ($Spec) { $Spec } else { $Example }
  $name = (& node $Gen source $which $src); if ($LASTEXITCODE -ne 0) { throw "생성·정적 검사 거절" }
  & node $Gen def (Join-Path $Work 'pd.def') | Out-Null
  # pd.dll 가져오기 lib: 허용 Pd API만 적은 def → zig dlltool (설치본 pd.lib에 기대지 않음 — 이름 목록 자체가 허용 목록)
  & $Zig dlltool -d (Join-Path $Work 'pd.def') -l (Join-Path $Work 'pd.lib') -m i386:x86-64 -D pd.dll
  if ($LASTEXITCODE -ne 0) {
    $inst = Join-Path $PdDir 'bin\pd.lib'   # 물러남: 설치본의 가져오기 lib(있으면) — 허용 목록은 아래 가져오기 표 검사가 맡음
    if (Test-Path $inst) { Copy-Item $inst (Join-Path $Work 'pd.lib'); Write-Output "zig dlltool 실패 → 설치본 $inst 사용" } else { throw "zig dlltool 실패(설치본 bin\pd.lib도 없음)" }
  }
  $dll = Join-Path $OutDir "$name.dll"
  & $Zig cc -target x86_64-windows-gnu -shared -O2 -std=c99 -Wall -Werror=implicit-function-declaration -I $Inc -o $dll $src (Join-Path $Work 'pd.lib')
  if ($LASTEXITCODE -ne 0) { throw "zig cc 실패" }
  $imp = (& node $Gen imports $dll $name); $ok = ($LASTEXITCODE -eq 0)
  $imp | Set-Content -Encoding UTF8 (Join-Path $OutDir "$name.imports.json")
  if (-not $ok) { Remove-Item -Force $dll; throw "가져오기 표 검사 거절: $imp" }
  Copy-Item $src (Join-Path $OutDir "$name.c")
  Write-Output "지음: $dll"
} finally { Remove-Item -Recurse -Force $Work -ErrorAction SilentlyContinue }
