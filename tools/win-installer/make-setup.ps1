# UX-R5-02 원터치 설치 프로그램 만들기(Windows에서): 앱 ZIP + install.cmd + install.ps1 + 라이선스를 Windows에 들어 있는 IExpress로 .exe 하나에 묶음.
# 쓰기: powershell -ExecutionPolicy Bypass -File make-setup.ps1 -Dir <ZIP·스크립트가 있는 폴더> -Out <만들 exe 경로>
# 새로 설치하는 도구 없음(iexpress.exe는 Windows 기본). 서명 없는 exe라 처음 켤 때 SmartScreen이 물을 수 있음.
param([Parameter(Mandatory)][string]$Dir, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
$Dir = (Resolve-Path $Dir).Path.TrimEnd('\') + '\'
$zip = Get-ChildItem -Path $Dir -Filter 'Renat-Table-*-Windows.zip' | Select-Object -First 1
if (-not $zip) { throw "앱 ZIP이 없어요: $Dir" }
$files = @('install.cmd', 'install.ps1', $zip.Name, 'BLENDER_EMBED_LICENSE.md')
foreach ($f in $files) { if (-not (Test-Path (Join-Path $Dir $f))) { throw "없음: $f" } }
$sed = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=0
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=%InstallPrompt%
DisplayLicense=%DisplayLicense%
FinishMessage=%FinishMessage%
TargetName=%TargetName%
FriendlyName=%FriendlyName%
AppLaunched=%AppLaunched%
PostInstallCmd=%PostInstallCmd%
AdminQuietInstCmd=%AdminQuietInstCmd%
UserQuietInstCmd=%UserQuietInstCmd%
SourceFiles=SourceFiles
[Strings]
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=$Out
FriendlyName=Renat Table Setup
AppLaunched=cmd /c install.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
"@
for ($i = 0; $i -lt $files.Count; $i++) { $sed += "FILE$i=`"$($files[$i])`"`r`n" }
$sed += "[SourceFiles]`r`nSourceFiles0=$Dir`r`n[SourceFiles0]`r`n"
for ($i = 0; $i -lt $files.Count; $i++) { $sed += "%FILE$i%=`r`n" }
$sedPath = Join-Path $Dir 'renat-setup.sed'
[IO.File]::WriteAllText($sedPath, $sed, [Text.Encoding]::Default)
if (Test-Path $Out) { Remove-Item -Force $Out }
$p = Start-Process -FilePath "$env:WINDIR\System32\iexpress.exe" -ArgumentList '/N', '/Q', "`"$sedPath`"" -Wait -PassThru
if (-not (Test-Path $Out)) { throw "IExpress가 exe를 만들지 못했어요(exit $($p.ExitCode))" }
$h = (Get-FileHash -Algorithm SHA256 $Out).Hash.ToLower()
"OK $Out $((Get-Item $Out).Length) sha256=$h" | Tee-Object -FilePath (Join-Path $Dir 'make-setup.log')
