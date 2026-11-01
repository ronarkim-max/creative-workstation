$ErrorActionPreference='Stop'
$blender='C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
if(!(Test-Path -LiteralPath $blender)){throw 'Blender 5.2 installation was not found. No install was attempted.'}
$bridge=Join-Path $PSScriptRoot 'blender_bridge.py'
# Always a new factory scene, never the user's last .blend. Visible for interaction.
Start-Process -FilePath $blender -ArgumentList @('--factory-startup','--python',('"'+$bridge+'"'))
