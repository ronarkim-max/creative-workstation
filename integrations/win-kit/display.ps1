# WIN-KIT-01 · PK-05 · CW-906 · PK-19: 이 PC의 화면들(개수·해상도·배율·주사율). 결과: out\display-<시각>.json (읽기만 — 설정 안 바꿈)
param([Parameter(Mandatory = $true)][string]$Work)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class CwDpi { [DllImport("user32.dll")] public static extern int GetDpiForSystem(); }
'@ -ErrorAction SilentlyContinue
$screens = [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { [ordered]@{ primary = $_.Primary; width = $_.Bounds.Width; height = $_.Bounds.Height; workW = $_.WorkingArea.Width; workH = $_.WorkingArea.Height } }
$dpi = try { [CwDpi]::GetDpiForSystem() } catch { $null }
# CW-405-RATE: 화면 주사율(Hz · 읽기만) — 앱 프레임이 30장/초일 때 화면 탓인지 가르는 근거
$refresh = try { @(Get-CimInstance Win32_VideoController -ErrorAction Stop | Where-Object { $_.CurrentRefreshRate } | ForEach-Object { [int]$_.CurrentRefreshRate }) } catch { @() }
$r = [ordered]@{ kind = 'display'; count = @($screens).Count; systemDpi = $dpi; scale = if ($dpi) { [math]::Round($dpi / 96, 2) } else { $null }; screens = @($screens); refresh = @($refresh) }
$r | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $Work ("out\display-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')) -Encoding UTF8
$r | ConvertTo-Json -Depth 4
