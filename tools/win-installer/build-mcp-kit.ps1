# V1-SETUP-02 (user 2026-12-05 "다른 컴퓨터에 깔아도 쓸 수 있게 완벽하게 패키징"): build the MCP kit that the installer carries.
# Before this, AI building (Blender·Max·Pd MCP) only worked on the dev PC: uv lived in a random tool folder, each MCP server had a
# .venv tied to this PC's uv Python, and nothing of it was in the installer. The kit makes it portable and OFFLINE:
#   uv.exe · one Python 3.12 (python-build-standalone, relocatable) · the three MCP server sources (no .venv) · a wheelhouse with every
#   Python package (versions = what runs on this PC today) + wheels of the local projects. The installer builds each .venv from it with
#   no network (uv venv + uv pip install --offline --no-index --find-links).
# Not in the kit: TDMCP.tox (Derivative license: fetched from the official release at install time, sha256 pinned) · Claude Code (the
#   user's own login) · TouchDesigner / Max (their own licensed apps).
# Writes only under -Out. Reads the installed servers under Documents\Creative-Workstation\mcp. Ends by test-installing the kit
# offline into -Out\selftest and starting each server's Python import (proves the kit alone is enough).
param([Parameter(Mandatory)][string]$Out, [string]$Uv = '', [string]$Py312 = '')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Mcp = Join-Path $env:USERPROFILE 'Documents\Creative-Workstation\mcp'
$Log = Join-Path $Out 'mcp-kit.log'
function Note($m) { $l = '{0} {1}' -f (Get-Date -Format 'HH:mm:ss'), $m; Add-Content -Path $Log -Value $l -Encoding UTF8; Write-Host $l }
# PS 5.1: a native tool's stderr line becomes an error record under 'Stop' — uv/pip write progress there, so judge by exit code only
function Run($exe, [string[]]$a) { $ErrorActionPreference = 'Continue'; $o = & $exe @a 2>&1; $c = $LASTEXITCODE; ($o | Out-String).Trim() | Add-Content -Path $Log -Encoding UTF8; if ($c -ne 0) { throw "$([IO.Path]::GetFileName($exe)) $($a -join ' ') -> exit $c" } }
# server name -> import that proves it can start (module only; the server itself needs its host program)
$Servers = [ordered]@{ 'maxmsp-mcp' = 'import socketio, mcp.server.fastmcp'; 'blender-lab-server' = 'import blmcp, mcp'; 'pd-mcp-server' = 'import puredata_mcp.server, mcp' }
try {
  if ((Test-Path $Out) -and (Get-ChildItem $Out -Force | Where-Object { $_.Name -notin 'mcp-kit', 'mcp-kit.log', 'selftest', 'buildenv' })) { throw "-Out has other files, not deleting: $Out" }
  if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
  New-Item -ItemType Directory -Path $Out | Out-Null
  $kit = Join-Path $Out 'mcp-kit'; New-Item -ItemType Directory -Path $kit, (Join-Path $kit 'wheels'), (Join-Path $kit 'servers') | Out-Null
  # 1) uv
  if (-not $Uv) { $Uv = (Get-Command uv -ErrorAction Stop).Source }
  Copy-Item $Uv (Join-Path $kit 'uv.exe')
  $UvK = Join-Path $kit 'uv.exe'
  Note "uv: $Uv -> $(& $UvK --version)"
  # 2) Python 3.12 (relocatable build)
  if (-not $Py312) { $Py312 = (Get-ChildItem (Join-Path $env:APPDATA 'uv\python') -Directory | Where-Object { $_.Name -like 'cpython-3.12*-windows-x86_64-none' } | Sort-Object { try { [version]($_.Name -replace '^cpython-([\d.]+)-.*$', '$1') } catch { [version]'0.0' } } | Select-Object -Last 1).FullName }
  $pyExe = Join-Path $Py312 'python.exe'
  if (-not (Test-Path $pyExe)) { throw "Python 3.12 not found: $Py312" }
  $null = & robocopy $Py312 (Join-Path $kit 'python') /E /NFL /NDL /NJH /NJS /NP /XD __pycache__
  if ($LASTEXITCODE -ge 8) { throw "robocopy python $LASTEXITCODE" }
  $PyK = Join-Path $kit 'python\python.exe'
  Note "python: $(& $PyK --version)"
  # pip only for downloading wheels: a throwaway seeded venv OUTSIDE the kit (the kit python stays pristine)
  Run $UvK @('venv', '--seed', '--python', $PyK, (Join-Path $Out 'buildenv'))
  $PipPy = Join-Path $Out 'buildenv\Scripts\python.exe'
  # 3) per server: source (no .venv) + pinned requirements (what runs on this PC) + project wheel
  foreach ($s in $Servers.Keys) {
    $src = Join-Path $Mcp $s
    if (-not (Test-Path $src)) { throw "server not installed on this PC: $src" }
    $dst = Join-Path $kit "servers\$s"
    $null = & robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP /XD .venv __pycache__ .git .pytest_cache *.egg-info build dist /XF *.log *.pyc
    if ($LASTEXITCODE -ge 8) { throw "robocopy $s $LASTEXITCODE" }
    $venvPy = Join-Path $src '.venv\Scripts\python.exe'
    $ErrorActionPreference = 'Continue'; $req = (& $UvK pip freeze --python $venvPy 2>$null); $ErrorActionPreference = 'Stop'
    $req = $req | Where-Object { $_ -and $_ -notmatch '^-e ' -and $_ -notmatch '^Using ' -and $_ -notmatch ' @ ' }
    if (-not $req) { throw "no packages frozen for $s" }
    Set-Content -Path (Join-Path $dst 'requirements.cw-lock.txt') -Value $req -Encoding ASCII
    Note "$s : $($req.Count) packages pinned"
    Run $PipPy @('-m', 'pip', 'download', '--disable-pip-version-check', '--only-binary=:all:', '--python-version', '3.12', '--platform', 'win_amd64', '-d', (Join-Path $kit 'wheels'), '-r', (Join-Path $dst 'requirements.cw-lock.txt'))
    if ($s -ne 'maxmsp-mcp' -and (Test-Path (Join-Path $dst 'pyproject.toml'))) {
      Run $UvK @('build', '--wheel', '--python', $PyK, '--out-dir', (Join-Path $kit 'wheels'), $dst)
      Note "$s : project wheel built"
    }
  }
  # licenses kept next to the kit (GPL-3.0 Blender MCP: source is included as-is)
  Set-Content -Path (Join-Path $kit 'THIRD_PARTY.txt') -Encoding UTF8 -Value @"
Renat Table MCP kit — third-party software, unmodified, each with its own license file in its folder:
- servers\maxmsp-mcp  : MaxMSP-MCP-Server (Haokun Tian, Shuoyang Zheng) — MIT (LICENSE) · MaxMSP_Agent\node_modules — each package's own license
- servers\blender-lab-server : Blender Lab MCP server (blender.org) — GPL-3.0-or-later (manifest.json · source included)
- servers\pd-mcp-server : puredata-mcp (Jean-Francois Boisvenue) — MIT
- python : CPython 3.12 (python-build-standalone) — PSF License (python\LICENSE.txt)
- uv.exe : uv (Astral) — Apache-2.0 OR MIT
- wheels : Python packages from PyPI — each wheel carries its license in its metadata
Not included: TDMCP.tox (Derivative Inc.; the installer downloads it from github.com/TouchDesigner/TDMCP releases), Claude Code, TouchDesigner, Max.
"@
  $wn = @(Get-ChildItem (Join-Path $kit 'wheels') -Filter *.whl).Count
  Note "wheels: $wn"

  # 4) self-test: OFFLINE install from the kit alone into Out\selftest, then import each server
  $st = Join-Path $Out 'selftest'
  New-Item -ItemType Directory -Path $st | Out-Null
  $env:UV_CACHE_DIR = Join-Path $st 'uv-cache'; $env:UV_PYTHON_DOWNLOADS = 'never'; $env:UV_OFFLINE = '1'; $env:PIP_NO_INDEX = '1'
  foreach ($s in $Servers.Keys) {
    $d = Join-Path $st $s
    $null = & robocopy (Join-Path $kit "servers\$s") $d /E /NFL /NDL /NJH /NJS /NP
    Run $UvK @('venv', '--python', $PyK, (Join-Path $d '.venv'))
    $vp = Join-Path $d '.venv\Scripts\python.exe'
    Run $UvK @('pip', 'install', '--python', $vp, '--offline', '--no-index', '--find-links', (Join-Path $kit 'wheels'), '-r', (Join-Path $d 'requirements.cw-lock.txt'))
    $proj = Get-ChildItem (Join-Path $kit 'wheels') -Filter '*.whl' | Where-Object { $_.Name -match ('^' + @{ 'blender-lab-server' = 'blender_mcp'; 'pd-mcp-server' = 'puredata_mcp'; 'maxmsp-mcp' = '__none__' }[$s] + '-') } | Select-Object -First 1
    if ($proj) { Run $UvK @('pip', 'install', '--python', $vp, '--offline', '--no-index', '--no-deps', $proj.FullName) }
    Run $vp @('-c', $Servers[$s])
    Note "selftest $s : offline install + import OK"
  }
  Remove-Item -Recurse -Force $st, (Join-Path $Out 'buildenv')
  $sz = (Get-ChildItem $kit -Recurse -File | Measure-Object Length -Sum).Sum
  Note ("DONE kit {0:N0} B" -f $sz)
} catch { Note "FAIL $($_.Exception.Message)"; exit 1 }
