# BLEND-EMBED-01(#112) — Windows PC에서 직접 묶기: 이미 푼 Renat Table 배포 폴더에 내장 Blender(고정 판 · 지문 확인)를 resources\blender로 넣는다.
# tools/package-windows.sh --blender 와 같은 일(맨 위 폴더 하나 → resources\blender · 소스 안내 글 복사)을 PC에서 한다. 설치·레지스트리·관리자 권한 없음.
# 쓰기: powershell -ExecutionPolicy Bypass -File embed-local.ps1 -AppDir <Renat-Table-…-Windows 폴더> -BlenderZip <fetch.ps1이 받은 ZIP> [-License <docs\working\BLENDER_EMBED_LICENSE_20261117.md>] [-Log <기록 파일>]
param([Parameter(Mandatory=$true)][string]$AppDir, [Parameter(Mandatory=$true)][string]$BlenderZip, [string]$License = '', [string]$Log = '')
$ErrorActionPreference = 'Stop'
$Sha256 = '3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8'  # fetch.ps1 · package-windows.sh 와 같은 값
function Note($m) { Write-Host $m; if ($Log) { Add-Content -Path $Log -Value $m -Encoding UTF8 } }
try {
  $res = Join-Path $AppDir 'resources'
  if (-not (Test-Path (Join-Path $res 'app\main.cjs'))) { throw "배포 폴더가 아닙니다: $AppDir" }
  $got = (Get-FileHash -Algorithm SHA256 $BlenderZip).Hash.ToLower()
  if ($got -ne $Sha256) { throw "Blender ZIP 지문이 공식 값과 다릅니다: $got" }
  $dst = Join-Path $res 'blender'
  if (Test-Path $dst) { throw "이미 있습니다(덮어쓰지 않음): $dst" }
  $tmp = Join-Path $res 'bl-extract'
  if (Test-Path $tmp) { throw "임시 폴더가 남아 있습니다: $tmp" }
  $t0 = Get-Date
  Expand-Archive -Path $BlenderZip -DestinationPath $tmp
  $top = @(Get-ChildItem $tmp)
  if ($top.Count -ne 1) { throw 'Blender ZIP 맨 위 폴더가 하나가 아닙니다' }
  Move-Item $top[0].FullName $dst
  Remove-Item $tmp
  if (-not (Test-Path (Join-Path $dst 'blender.exe'))) { throw 'blender.exe가 없습니다' }
  if ($License) { Copy-Item $License (Join-Path $dst 'RENAT-TABLE-BLENDER-SOURCE.md') } else { Note 'EMBED note 소스 안내 글(-License)을 안 줌 — 배포 전에는 반드시 넣을 것' }
  $n = (Get-ChildItem $dst -Recurse -File | Measure-Object -Property Length -Sum)
  Note ("EMBED ok files={0} bytes={1} seconds={2:N0} sha256={3}" -f $n.Count, $n.Sum, ((Get-Date) - $t0).TotalSeconds, $got)
} catch { Note "EMBED fail $($_.Exception.Message)"; exit 1 }
