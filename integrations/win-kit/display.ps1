# WIN-KIT-01 · PK-05 · CW-906 · PK-19: 이 PC의 화면들(개수·해상도·배율). 결과: out\display-<시각>.json (읽기만 — 설정 안 바꿈)
param([Parameter(Mandatory = $true)][string]$Work)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class CwDpi { [DllImport("user32.dll")] public static extern int GetDpiForSystem(); }
'@ -ErrorAction SilentlyContinue
$screens = [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { [ordered]@{ primary = $_.Primary; width = $_.Bounds.Width; height = $_.Bounds.Height; workW = $_.WorkingArea.Width; workH = $_.WorkingArea.Height } }
$dpi = try { [CwDpi]::GetDpiForSystem() } catch { $null }
$r = [ordered]@{ kind = 'display'; count = @($screens).Count; systemDpi = $dpi; scale = if ($dpi) { [math]::Round($dpi / 96, 2) } else { $null }; screens = @($screens) }
$r | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $Work ("out\display-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')) -Encoding UTF8
$r | ConvertTo-Json -Depth 4
