# PD-EXT-GEN: 휴대용 zig(C 컴파일러) 받기 — 사용자 결정 11-25 14:55 "PC에서도 짓기" · ASSUMPTION PD-EXT-CC.
# 관리자 권한 없음 · 설치 프로그램 없음 · 레지스트리·PATH 안 바꿈. 받는 곳: %LOCALAPPDATA%\Renat Table\toolchain\zig\<판>
# 판·sha256 고정(ziglang.org 공식 index.json, github.com/ziglang/www.ziglang.org assets/download/index.json 에서 옮김). 불일치면 받은 것을 지우고 멈춤.
# 쓰기:  powershell -ExecutionPolicy Bypass -File get-zig.ps1          (무엇을 받을지만 알림 — 아무것도 안 받음)
#        powershell -ExecutionPolicy Bypass -File get-zig.ps1 -Go      (받기·확인·풀기)
param([switch]$Go)
$ErrorActionPreference = 'Stop'
$Version = '0.15.2'
$Url = "https://ziglang.org/download/$Version/zig-x86_64-windows-$Version.zip"
$Sha256 = '3a0ed1e8799a2f8ce2a6e6290a9ff22e6906f8227865911fb7ddedc3cc14cb0c'
$Size = 92614574
$Root = Join-Path $env:LOCALAPPDATA 'Renat Table\toolchain\zig'
$Dest = Join-Path $Root $Version
$Exe = Join-Path $Dest 'zig.exe'

if (Test-Path $Exe) { Write-Output "있음: $Exe ($(& $Exe version))"; exit 0 }
Write-Output ("받을 것: zig $Version (공식 zip, {0:N1} MB) ← $Url · sha256 $Sha256 → $Dest" -f ($Size / 1MB))
if (-not $Go) { Write-Output '아직 안 받음 — 받으려면 -Go'; exit 0 }

New-Item -ItemType Directory -Force -Path $Root | Out-Null
$Zip = Join-Path $Root "zig-$Version.zip.part"
$Stage = Join-Path $Root "stage-$Version"
if (Test-Path $Zip) { Remove-Item -Force $Zip }
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest -Uri $Url -OutFile $Zip -UseBasicParsing
$got = (Get-FileHash -Algorithm SHA256 -Path $Zip).Hash.ToLower()
$len = (Get-Item $Zip).Length
if ($got -ne $Sha256 -or $len -ne $Size) {
  Remove-Item -Force $Zip
  throw "sha256/크기 불일치 — 받은 것을 지우고 멈춤 (받은 sha256 $got, 크기 $len)"
}
# PC 11-25: Expand-Archive는 .zip 확장자만 받음('.part' 거절) — 지문 확인 뒤에 이름을 바꿔 푼다
$Ok = [IO.Path]::ChangeExtension($Zip, $null); if (Test-Path $Ok) { Remove-Item -Force $Ok }; Move-Item -Path $Zip -Destination $Ok; $Zip = $Ok
Expand-Archive -Path $Zip -DestinationPath $Stage
$inner = Join-Path $Stage "zig-x86_64-windows-$Version"
if (-not (Test-Path (Join-Path $inner 'zig.exe'))) { Remove-Item -Recurse -Force $Stage; Remove-Item -Force $Zip; throw "zip 안에 zig.exe 없음" }
Move-Item -Path $inner -Destination $Dest
Remove-Item -Recurse -Force $Stage; Remove-Item -Force $Zip
@{ version = $Version; url = $Url; sha256 = $Sha256; at = (Get-Date).ToString('s') } | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $Dest 'renat-source.json')
Write-Output "받음: $Exe ($(& $Exe version))"
