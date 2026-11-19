# PD-LITE-01 — 설치한 Pd MCP(jfboisvenue/pd-mcp-server, MIT, 고정 커밋)를 GitHub에서 받아 파일마다 지문을 확인하고 사용자 폴더에 둔다.
# 관리자 권한·시스템 설치 없음. 진짜 Pure Data를 띄우지 않음 — 이 MCP는 앱 안 Pd(127.0.0.1:3000 FUDI 다리, AI 부름 동안만)에 말을 건다.
# 쓰기(Windows PowerShell): powershell -ExecutionPolicy Bypass -File integrations\pd-mcp\fetch-pd-mcp.ps1 [-OutDir <폴더>] [-NoSync]
# 지문: GitHub ZIP은 바이트가 늘 같지 않아서, 풀어 놓은 파일마다 sha256을 재어 "경로 지문" 줄(경로 바이트 순)을 모은 글의 sha256을
#       저장소의 manifest-a4e9143.txt(같은 커밋 git 파일 41개)와 맞춘다. 하나라도 다르면 지우고 멈춘다.
# uv가 있으면 그 폴더 안에 .venv를 만든다(uv sync — PyPI의 mcp 패키지). uv가 없으면 안내만.
# PD-MCP-DEPS(PC 11-20 확인): 고정 커밋은 mcp>=1.2.0만 적어서 새로 풀면 mcp 2.x가 와 FastMCP가 없어 바로 꺼짐 → sync 뒤 .venv에 mcp<2를 넣는다.
#   (저장소 파일은 지문 때문에 안 고침 · 허브는 uv run이 아니라 .venv의 python으로 띄워 다시 풀지 않게 함)
param(
  [string]$OutDir = (Join-Path $env:USERPROFILE 'Documents\Creative-Workstation\mcp\pd-mcp-server'),
  [switch]$NoSync
)
$ErrorActionPreference = 'Stop'
$Commit = 'a4e9143846de2c276dd0a80eb245b4f42dfc09a9'
$TreeSha = '1dd1c60f756d0b06a67edf4ebe72ff2735aa062fab47ef8b19242e7336184708'
$FileCount = 41
$Url = "https://github.com/jfboisvenue/pd-mcp-server/archive/$Commit.zip"
$Marker = '.cw-pd-mcp-commit'

function Get-TreeSha([string]$Root) {
  $rootFull = (Resolve-Path $Root).Path.TrimEnd('\') + '\'
  $lines = @(Get-ChildItem -LiteralPath $Root -Recurse -Force -File | Where-Object { $_.Name -ne $Marker -and $_.FullName -notlike "$rootFull.venv\*" -and $_.Name -ne 'uv.lock' } | ForEach-Object {
    $rel = $_.FullName.Substring($rootFull.Length).Replace('\', '/')
    $rel + ' ' + (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower()
  })
  [Array]::Sort($lines, [StringComparer]::Ordinal)
  $text = ($lines | ForEach-Object { $_ + "`n" }) -join ''
  $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($text)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $hash = ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') }) -join ''
  return @{ Sha = $hash; Count = $lines.Count }
}

if (Test-Path -LiteralPath $OutDir) {
  $m = Join-Path $OutDir $Marker
  if (-not (Test-Path -LiteralPath $m)) { throw "이미 폴더가 있는데 이 스크립트가 만든 것이 아니에요(건드리지 않음): $OutDir" }
  if ((Get-Content -LiteralPath $m -Raw).Trim() -ne $Commit) { throw "다른 커밋이 들어 있어요(건드리지 않음 — 지우고 다시 하려면 직접 지우세요): $OutDir" }
  $t = Get-TreeSha $OutDir
  if ($t.Sha -ne $TreeSha) { throw "들어 있는 파일이 고정 커밋과 달라졌어요(건드리지 않음): $($t.Sha)" }
  Write-Host "이미 있음·지문 같음: $OutDir"
} else {
  $Work = Join-Path $env:TEMP ("cw-pd-mcp-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $Work | Out-Null
  try {
    $Zip = Join-Path $Work 'src.zip'
    Write-Host "받는 중: $Url"
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $Url -OutFile $Zip -UseBasicParsing
    $Ex = Join-Path $Work 'x'
    Expand-Archive -LiteralPath $Zip -DestinationPath $Ex
    $Src = Join-Path $Ex "pd-mcp-server-$Commit"
    if (-not (Test-Path -LiteralPath $Src)) { throw "ZIP 안 폴더 이름이 예상과 달라요" }
    $t = Get-TreeSha $Src
    if ($t.Count -ne $FileCount -or $t.Sha -ne $TreeSha) { throw "지문이 고정 커밋과 달라요(파일 $($t.Count)개, $($t.Sha)) — 쓰지 않고 멈춤" }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $OutDir) | Out-Null
    Move-Item -LiteralPath $Src -Destination $OutDir
    Set-Content -LiteralPath (Join-Path $OutDir $Marker) -Value $Commit -Encoding ASCII
    Write-Host "확인됨(파일 $FileCount개, 지문 $TreeSha): $OutDir"
  } finally {
    Remove-Item -Recurse -Force -LiteralPath $Work -ErrorAction SilentlyContinue
  }
}

if ($NoSync) { Write-Host '(-NoSync: uv sync 건너뜀)'; exit 0 }
$uv = Get-Command uv -ErrorAction SilentlyContinue
if (-not $uv) { $cand = Join-Path $env:USERPROFILE '.local\bin\uv.exe'; if (Test-Path $cand) { $uv = Get-Item $cand } }
if (-not $uv) {
  Write-Host 'uv가 없어요. 앱의 Blender MCP와 같은 uv를 쓰니, 그쪽 준비를 먼저 하거나 uv를 사용자 폴더에 넣은 뒤 이 스크립트를 다시 돌리세요.'
  exit 0
}
$uvPath = if ($uv.Source) { $uv.Source } else { $uv.FullName }
Write-Host "uv sync(폴더 안 .venv): $uvPath"
& $uvPath sync --directory $OutDir
if ($LASTEXITCODE -ne 0) { throw "uv sync 실패($LASTEXITCODE)" }
$py = Join-Path $OutDir '.venv\Scripts\python.exe'
& $uvPath pip install --python $py 'mcp>=1.2.0,<2'
if ($LASTEXITCODE -ne 0) { throw "mcp<2 넣기 실패($LASTEXITCODE)" }
Write-Host '준비 끝. 앱을 다시 켜면 AI 부름 때 Pd MCP를 씁니다(없으면 앱이 직접 FUDI로).'
