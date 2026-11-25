# PD-EXT-GEN: 지은 .dll 을 PC Pd 0.57 로 로드·소리 내기 시험 — 따로 pd.com 프로세스(-nogui -batch -noprefs), 시간 제한, 앱과 무관.
# 쓰기: powershell -ExecutionPolicy Bypass -File test-ext.ps1 -Example wavefold [-ExtArgs "3 0.5"] [-PdDir ...] [-OutDir ...] [-Seconds 30]
# 결과: <OutDir>\test-<이름>\out.wav + verdict.json(NaN·클리핑·배음/양자화 판정 — ext-win.cjs wavcheck). 통과 0 / 실패 1
param([string]$Example = 'wavefold', [string]$ExtArgs = '', [string]$PdDir = '', [string]$OutDir = '', [int]$Seconds = 30)
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Gen = Join-Path (Split-Path -Parent $Here) 'ext-win.cjs'
if (-not $PdDir) { foreach ($c in @("$env:ProgramFiles\Pd", "${env:ProgramFiles(x86)}\Pd", "$env:LOCALAPPDATA\Programs\Pd")) { if (Test-Path (Join-Path $c 'bin\pd.com')) { $PdDir = $c; break } } }
$PdCom = Join-Path $PdDir 'bin\pd.com'
if (-not (Test-Path $PdCom)) { throw "pd.com 없음 — -PdDir" }
if (-not $OutDir) { $OutDir = Join-Path $env:LOCALAPPDATA 'Renat Table\pd-ext\build' }
$defaults = @{ wavefold = @('cw_wavefold~', '3 0.5'); bitcrush = @('cw_bitcrush~', '4 8') }
$name = $defaults[$Example][0]; if (-not $ExtArgs) { $ExtArgs = $defaults[$Example][1] }
$dll = Join-Path $OutDir "$name.dll"
if (-not (Test-Path $dll)) { throw "지은 것 없음: $dll — 먼저 build-ext.ps1 -Example $Example" }
$T = Join-Path $OutDir "test-$name"; New-Item -ItemType Directory -Force -Path $T | Out-Null
Copy-Item $dll (Join-Path $T "$name.dll") -Force   # 패치 폴더에만 둠(Pd 검색 경로·설치본은 안 건드림)
$wav = Join-Path $T 'out.wav'; if (Test-Path $wav) { Remove-Item -Force $wav }
& node $Gen testpatch $name $ExtArgs (Join-Path $T 'test.pd') 'out.wav' | Out-Null
$p = Start-Process -FilePath $PdCom -ArgumentList @('-nogui', '-batch', '-noprefs', '-nosound', '-nomidi', '-stderr', '-open', "`"$(Join-Path $T 'test.pd')`"") -WorkingDirectory $T -PassThru -NoNewWindow -RedirectStandardError (Join-Path $T 'pd-stderr.txt')
if (-not $p.WaitForExit($Seconds * 1000)) { $p.Kill(); throw "시간 제한 $Seconds 초 — pd.com 끔(앱 영향 없음)" }
Write-Output "pd.com 끝남(코드 $($p.ExitCode)) · 로그: $(Join-Path $T 'pd-stderr.txt')"
if (-not (Test-Path $wav)) { throw "out.wav 없음 — 로그를 보세요(못 만든 상자면 'couldn't create')" }
$v = (& node $Gen wavcheck $wav $Example); $code = $LASTEXITCODE
$v | Set-Content -Encoding UTF8 (Join-Path $T 'verdict.json'); Write-Output $v; exit $code
