# WIN-KIT-01 · CW-203: 시험 프로필로 켠 앱만 강제로 끄고(Stop-Process -Force) 같은 조건으로 다시 켬 → 몇 초 뒤 한 번 더 켜서(중복 실행) 창이 하나만 남는지. 결과: out\crash-<시각>.json
param([Parameter(Mandatory = $true)][string]$Work, [int]$WaitSeconds = 10)
$ErrorActionPreference = 'Stop'
$kit = Get-Content -LiteralPath (Join-Path $Work 'kit.json') -Raw | ConvertFrom-Json
$prof = Join-Path $Work 'profile'
function Mine { Get-CimInstance Win32_Process -Filter "Name = '$([IO.Path]::GetFileName($kit.appExe))'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($prof) } }
$before = @(Mine)
if (!$before.Count) { throw '시험 프로필로 켠 앱이 없어요(먼저 setup.ps1 또는 launch.ps1)' }
$killedAt = Get-Date
foreach ($p in $before) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch {} }
Start-Sleep -Seconds 2
$left = @(Mine).Count
& (Join-Path $Work 'launch.ps1')
Start-Sleep -Seconds $WaitSeconds
& (Join-Path $Work 'launch.ps1')   # 중복 실행 — 단일 실행 잠금이면 두 번째는 곧 꺼지고 첫 창이 앞으로
Start-Sleep -Seconds 6
$main = @(Mine | Where-Object { $_.CommandLine -notmatch '--type=' })
$windows = @(Get-Process -Id ($main | ForEach-Object ProcessId) -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
$r = [ordered]@{ kind = 'crash'; killedAt = $killedAt.ToString('o'); killed = $before.Count; leftAfterKill = $left; mainProcessesAfterDuplicate = $main.Count; windowsAfterDuplicate = $windows.Count }
$r | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Work ("out\crash-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')) -Encoding UTF8
$r | ConvertTo-Json
