# Builds the VST3 and installs it for all users. Run it in PowerShell as administrator.
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot

& "$PSScriptRoot/fetch-windows.ps1"
cmake -S $Root -B "$Root/build" -A x64
if ($LASTEXITCODE -ne 0) { throw 'CMake failed' }
cmake --build "$Root/build" --config Release --target Bullfinch_VST3
if ($LASTEXITCODE -ne 0) { throw 'The build failed' }

$Target = "$env:CommonProgramFiles/VST3"
New-Item -ItemType Directory -Force $Target | Out-Null
Copy-Item "$Root/build/Bullfinch_artefacts/Release/VST3/Bullfinch.vst3" $Target -Recurse -Force
Write-Host "Installed $Target/Bullfinch.vst3"
