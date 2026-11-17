# WIN-KIT-01 · CW-207: (1) -Hold: 앱보다 먼저 TD 화면 포트(127.0.0.1:7421)를 다른 프로그램(이 PowerShell)이 잡고 있게 함 — 그동안 앱을 켜면 포트를 못 연다고 정직하게 말해야 함.
#                     (2) -Impostor: 앱이 연 포트에 **비밀 값 없이** 붙어 TD인 척 인사 → 앱이 3초 안에 끊어야 함(PORT-TOKEN).
# 결과: out\port-<시각>.json
param([Parameter(Mandatory = $true)][string]$Work, [int]$Port = 7421, [switch]$Hold, [int]$Seconds = 90, [switch]$Impostor)
$ErrorActionPreference = 'Stop'
$out = Join-Path $Work ("out\port-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')
if ($Hold) {
  $l = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $Port)
  try { $l.Start() } catch { [ordered]@{ kind = 'port-hold'; port = $Port; held = $false; error = "$_" } | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding UTF8; throw }
  $from = Get-Date
  Write-Output "포트 $Port 잡음 — $Seconds 초 동안(그사이 앱을 켜고 안내를 봄)"
  Start-Sleep -Seconds $Seconds
  $l.Stop()
  [ordered]@{ kind = 'port-hold'; port = $Port; held = $true; from = $from.ToString('o'); to = (Get-Date).ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding UTF8
}
if ($Impostor) {
  $c = [Net.Sockets.TcpClient]::new()
  $r = [ordered]@{ kind = 'port-impostor'; port = $Port; connected = $false; closedByApp = $false; closedAfterMs = $null }
  try {
    $c.Connect('127.0.0.1', $Port); $r.connected = $true
    $json = [Text.Encoding]::UTF8.GetBytes('{"v":1,"token":"not-the-secret"}')
    $len = [BitConverter]::GetBytes([uint32]$json.Length); [Array]::Reverse($len)
    $s = $c.GetStream(); $s.Write([Text.Encoding]::ASCII.GetBytes('CWH1'), 0, 4); $s.Write($len, 0, 4); $s.Write($json, 0, $json.Length)
    $t0 = Get-Date; $s.ReadTimeout = 5000; $buf = [byte[]]::new(16)
    try { $n = $s.Read($buf, 0, 16); if ($n -eq 0) { $r.closedByApp = $true } } catch { $r.closedByApp = $true }
    $r.closedAfterMs = [int]((Get-Date) - $t0).TotalMilliseconds
  } catch { $r.error = "$_" } finally { $c.Close() }
  $r | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding UTF8
  $r | ConvertTo-Json
}
