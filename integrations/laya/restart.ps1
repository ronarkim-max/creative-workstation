# Renat Table — Laya 실행기 다시 켜기: 8765를 듣는 '우리 server.py' 프로세스만 멈추고 새로 띄움(다른 프로그램은 건드리지 않음)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot
$port = if ($env:CW_LAYA_PORT) { [int]$env:CW_LAYA_PORT } else { 8765 }
$log = Join-Path $PSScriptRoot 'restart.log'
"start $(Get-Date -Format o)" | Out-File $log -Encoding utf8
$pids = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object OwningProcess)
"listen pids: $($pids -join ',')" | Out-File $log -Append -Encoding utf8
Get-CimInstance Win32_Process | Where-Object { ($pids -contains $_.ProcessId -and $_.Name -like 'python*') -or ($_.Name -like 'python*' -and $_.CommandLine -like '*laya-runner*server.py*') } | ForEach-Object { "stop pid $($_.ProcessId): $($_.CommandLine)" | Out-File $log -Append -Encoding utf8; Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 2
$env:USE_TF = '0'
Start-Process -FilePath (Join-Path $PSScriptRoot '.venv\Scripts\pythonw.exe') -ArgumentList @((Join-Path $PSScriptRoot 'server.py'), '--preload') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
"launched" | Out-File $log -Append -Encoding utf8
