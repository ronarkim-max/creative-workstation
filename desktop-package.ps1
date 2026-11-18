param([Parameter(Mandatory=$true)][string]$RuntimeZip,[Parameter(Mandatory=$true)][string]$ExpectedSha256,[Parameter(Mandatory=$true)][string]$UiDist,[Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
if((Get-FileHash -LiteralPath $RuntimeZip -Algorithm SHA256).Hash -ne $ExpectedSha256){throw 'Electron runtime hash mismatch'}
if(Test-Path -LiteralPath $OutputDirectory){throw 'Output must be a new directory; existing files will not be overwritten'}
if(!(Test-Path -LiteralPath (Join-Path $UiDist 'index.html'))){throw 'Verified UI build missing'}
$archive=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $RuntimeZip).Path)
try { $required=($archive.Entries | Measure-Object -Property Length -Sum).Sum + 20MB } finally { $archive.Dispose() }
$drive=[IO.DriveInfo]::new([IO.Path]::GetPathRoot([IO.Path]::GetFullPath($OutputDirectory)))
if($drive.AvailableFreeSpace -lt $required){throw 'Insufficient disk space for runtime extraction; output was not created'}
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
[IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $RuntimeZip).Path,[IO.Path]::GetFullPath($OutputDirectory))
$appDir=Join-Path $OutputDirectory 'resources/app'
New-Item -ItemType Directory -Path $appDir | Out-Null
# PK-01: 목록을 손으로 적으면 새 모듈(mcp-hub.cjs)이 빠져 포장된 앱이 시작하자마자 "Cannot find module"로 죽었다 → desktop/ 의 시험 아닌 .cjs 전부 + package.json.
# (빠짐 방지 시험: desktop/package-files.test.cjs)
$appFiles=@(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'desktop') -Filter '*.cjs' -File | Where-Object { $_.Name -notlike '*.test.cjs' } | ForEach-Object { $_.FullName }) + (Join-Path $PSScriptRoot 'desktop/package.json')
Copy-Item -LiteralPath $appFiles -Destination $appDir
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'integrations') -Destination (Join-Path $OutputDirectory 'integrations') -Recurse
Copy-Item -LiteralPath $UiDist -Destination (Join-Path $appDir 'ui') -Recurse
$indexPath=Join-Path $appDir 'ui/index.html'
$html=[IO.File]::ReadAllText($indexPath)
# The current verified Vite bundle has only these root-relative static references.
# Fail on any other root URL rather than shipping an untested local-file path.
$html=$html.Replace('"/assets/','"./assets/').Replace('"/favicon.svg"','"./favicon.svg"')
if($html -match '(src|href)="/'){throw 'Unexpected absolute resource URL in bundled UI'}
$html=$html.Replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src ''self''; script-src ''self'' ''wasm-unsafe-eval''; style-src ''self'' ''unsafe-inline''; img-src ''self'' data: blob:; media-src ''self'' blob:; font-src ''self''; connect-src ''none''; object-src ''none''; base-uri ''none''; form-action ''none''">')
[IO.File]::WriteAllText($indexPath,$html)
# PK-01(Windows 실행본 시험에서 찾음, tools/package-windows.sh와 같은 규칙): CSS 안 url(/assets/…)은 file://에서 드라이브 뿌리를 가리켜
# 글꼴이 막혔다(ERR_BLOCKED_BY_CLIENT) → 같은 assets 폴더 기준 상대 경로로. data: 글꼴은 CSP가 막으므로 남아 있으면 중단.
foreach($css in Get-ChildItem -LiteralPath (Join-Path $appDir 'ui/assets') -Filter '*.css' -File){
  $t=[IO.File]::ReadAllText($css.FullName)
  if($t.Contains('url(/assets/')){ [IO.File]::WriteAllText($css.FullName,$t.Replace('url(/assets/','url(./')) }
  $t=[IO.File]::ReadAllText($css.FullName)
  if($t -match 'url\(/'){throw "Unexpected absolute url( in $($css.Name)"}
  if($t -match 'url\(data:font'){throw "Inlined data: font in $($css.Name) is blocked by the CSP font-src 'self'"}
}
Rename-Item -LiteralPath (Join-Path $OutputDirectory 'electron.exe') -NewName 'Renat Table.exe'
Write-Output (Join-Path $OutputDirectory 'Renat Table.exe')
