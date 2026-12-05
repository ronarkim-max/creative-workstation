# PD-MCP-PORT-01 Windows 실기기 시험: 사용자 PC의 진짜 Pure Data(pd.com -nogui -batch)로 시험 패치를 돌려 writesf~ wav를 만든다.
# 설치 없음(이미 있는 Pd만 씀). 패치·wav는 이 폴더 안에만 쓴다. 분석은 VM에서: node app/tools/pd-dsptest/wintest-analyze.ts <wav 폴더>
#
# 쓰기(PowerShell):
#   1) 이 폴더(integrations/pd-port/wintest)의 *.pd 와 이 파일을 %USERPROFILE%\Documents\Creative-Workstation\pd-wintest 로 복사
#   2) powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\Documents\Creative-Workstation\pd-wintest\run-wintest.ps1"
#   3) 같은 폴더에 sine440.wav · fm.wav · lowpass.wav · delay.wav + wintest-log.txt 가 생김 → VM으로 가져와 분석
# PC 11-25 15:11: -batch는 계산이 실시간보다 훨씬 빨라 writesf~ 쓰기 줄이 따라가지 못하고 `pd quit`에 잘림('Bad file descriptor', 3초 중 0.1초만) → -nosound(실시간 시계)로 돌림.
# 패치 규칙(11-25 PC에서 배운 것): -batch에서도 `; pd dsp 1`을 보내야 소리가 그려진다 · writesf~에는 open/start/stop만(bang 금지) ·
#   [t b b b] 오른쪽부터: dsp 켬 → open+start → delay 뒤 stop + `; pd quit`.
param(
  [string]$Dir = (Join-Path $env:USERPROFILE 'Documents\Creative-Workstation\pd-wintest'),
  [string]$PdCom = '',
  [int]$TimeoutSec = 30
)
$ErrorActionPreference = 'Stop'
if (-not $PdCom) {
  $cands = @("$env:ProgramFiles\Pd\bin\pd.com", "${env:ProgramFiles(x86)}\Pd\bin\pd.com") + (Get-ChildItem "$env:ProgramFiles" -Filter 'Pd*' -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'bin\pd.com' })
  $PdCom = $cands | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if (-not $PdCom -or -not (Test-Path $PdCom)) { Write-Error "pd.com을 못 찾음 — -PdCom 'C:\...\bin\pd.com'으로 알려 주세요"; exit 2 }
$log = Join-Path $Dir 'wintest-log.txt'
"PD-MCP-PORT-01 wintest $(Get-Date -Format o)`npd.com: $PdCom" | Set-Content -Encoding UTF8 $log
$names = 'sine440', 'fm', 'lowpass', 'delay'
$rows = @()
foreach ($n in $names) {
  $pd = Join-Path $Dir "$n.pd"; $wav = Join-Path $Dir "$n.wav"
  if (-not (Test-Path $pd)) { $rows += [pscustomobject]@{ name = $n; ok = $false; why = 'pd 없음' }; continue }
  if (Test-Path $wav) { Remove-Item $wav }   # 이 시험이 만든 wav만(같은 이름) 다시 만듦
  $err = Join-Path $Dir "$n.stderr.txt"
  $t0 = Get-Date
  $p = Start-Process -FilePath $PdCom -ArgumentList @('-nogui', '-nosound', '-stderr', '-open', "`"$pd`"") -WorkingDirectory $Dir -NoNewWindow -PassThru -RedirectStandardError $err
  $done = $p.WaitForExit($TimeoutSec * 1000)
  if (-not $done) { $p.Kill(); $why = "시간 넘음($TimeoutSec s) — 죽임" } else { $why = "끝남 코드 $($p.ExitCode)" }
  $ms = [int]((Get-Date) - $t0).TotalMilliseconds
  $size = if (Test-Path $wav) { (Get-Item $wav).Length } else { 0 }
  $rows += [pscustomobject]@{ name = $n; ok = ($done -and $size -gt 1000); bytes = $size; ms = $ms; why = $why }
  "--- $n ($why, $ms ms, wav $size bytes)" | Add-Content -Encoding UTF8 $log
  if (Test-Path $err) { Get-Content $err | Add-Content -Encoding UTF8 $log }
}
$rows | Format-Table -AutoSize | Out-String | Add-Content -Encoding UTF8 $log
$rows | Format-Table -AutoSize
"Pd 판: " + ((& $PdCom -version 2>&1) -join ' ') | Add-Content -Encoding UTF8 $log
if ($rows | Where-Object { -not $_.ok }) { exit 1 } else { exit 0 }
