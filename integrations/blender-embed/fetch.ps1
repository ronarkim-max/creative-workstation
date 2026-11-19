# BLEND-EMBED-01(#112) — 내장 Blender(휴대용 ZIP, 고정 판)를 공식 사이트에서 받아 지문을 확인한다. 설치하지 않음(ZIP만 받음).
# 쓰기(Windows PowerShell): powershell -ExecutionPolicy Bypass -File integrations\blender-embed\fetch.ps1 [-OutDir <폴더>]
# 그다음(저장소 루트, Git Bash/WSL): tools/package-windows.sh --blender <OutDir>\blender-5.3.0-windows-x64.zip <기준 ZIP> <기준 SHA> <app/dist> <새 출력 폴더> <이름 꼬리>
# 판·지문은 tools/package-windows.sh의 BLENDER_VERSION·BLENDER_SHA256과 같아야 한다(둘을 함께 바꿈). Blender는 GPL-3.0-or-later.
param([string]$OutDir = (Join-Path $env:USERPROFILE 'Downloads\renat-blender'))
$ErrorActionPreference = 'Stop'
$Version = '5.3.0'
$Name = "blender-$Version-windows-x64.zip"
$Sha256 = '3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8'  # https://download.blender.org/release/Blender5.3/blender-5.3.0.sha256 (2026-11-17 확인)
$Url = "https://download.blender.org/release/Blender5.3/$Name"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$Zip = Join-Path $OutDir $Name
if (-not (Test-Path $Zip)) {
  Write-Host "받는 중(약 425 MB): $Url"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $Url -OutFile "$Zip.part" -UseBasicParsing
  Move-Item -Force "$Zip.part" $Zip
}
$Got = (Get-FileHash -Algorithm SHA256 $Zip).Hash.ToLower()
if ($Got -ne $Sha256) { Remove-Item -Force $Zip; throw "지문이 공식 값과 다릅니다(지웠어요 — 다시 받으세요): $Got" }
Write-Host "확인됨: $Zip"
Write-Host "sha256 $Got (Blender $Version, 공식 값과 같음)"
