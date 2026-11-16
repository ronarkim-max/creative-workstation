# Renat Table — Laya 설치 (LAYA-01, 사용자 지시 2026-11-16 10:07 "라야 설치해")
# 이 폴더에 .venv를 만들고 PyPI 'laya'(Convai Innovations, Apache-2.0)를 설치한 뒤, 모델을 한 번 받아 시험 답을 probe.json에 남긴다.
# 받는 것: laya + 의존성(transformers·torch 등, 수백 MB) · 가중치(Hugging Face convaiinnovations/laya — multilingual 약 647MB, 영어 약 808MB; 처음 쓸 때 한 번).
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Start-Transcript -Path (Join-Path $PSScriptRoot 'install.log') -Force | Out-Null
try {
  # 진짜 파이썬 찾기(Microsoft Store 가짜 'python' 제외) → 없으면 uv → 없으면 winget(Python 3.12, 사용자 범위)
  $ErrorActionPreference = 'Continue'
  function Test-Py($exe) { if (-not (Test-Path -LiteralPath $exe)) { return $false }; $v = & $exe -c "import sys;print('%d.%d'%sys.version_info[:2])" 2>$null; return ($LASTEXITCODE -eq 0 -and $v -and [version]$v -ge [version]'3.10') }
  $cands = @()
  $cands += Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object FullName
  $cands += Get-ChildItem "C:\Program Files\Python3*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $cands += Get-ChildItem "$env:USERPROFILE\miniconda3\python.exe","$env:USERPROFILE\anaconda3\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $py = $cands | Where-Object { Test-Py $_ } | Select-Object -First 1
  if (-not $py) {
    $uv = @("$env:USERPROFILE\.local\bin\uv.exe", "$env:USERPROFILE\.cargo\bin\uv.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($uv) { Write-Host "uv: $uv"; & $uv python install 3.12; $py = (& $uv python find 3.12).Trim() }
  }
  if (-not $py) {
    Write-Host 'winget으로 Python 3.12 설치(사용자 범위)'
    winget install --id Python.Python.3.12 -e --scope user --silent --accept-package-agreements --accept-source-agreements
    $py = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName | Select-Object -First 1
  }
  if (-not $py -or -not (Test-Py $py)) { throw 'Python 3.10 이상을 못 찾음/설치 못 함' }
  $ErrorActionPreference = 'Stop'
  Write-Host "python: $py"
  if (-not (Test-Path .venv)) { & $py -m venv .venv; if ($LASTEXITCODE) { throw 'venv 실패' } }
  $vp = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
  $ErrorActionPreference = 'Continue'
  & $vp -m pip install --upgrade pip
  & $vp -m pip install laya
  if ($LASTEXITCODE) { throw 'pip install laya 실패' }
  $env:USE_TF = '0'
  & $vp probe.py
  Write-Host 'DONE'
} catch { Write-Host "FAILED: $_" } finally { Stop-Transcript | Out-Null }
