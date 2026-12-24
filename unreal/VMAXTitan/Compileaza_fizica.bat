@echo off
setlocal EnableExtensions
title VMAX Titan - compilez fizica kartului
cd /d "%~dp0"
set "VER=5.9"
set "UE="
for /f "tokens=2,*" %%A in ('reg query "HKLM\SOFTWARE\EpicGames\Unreal Engine\%VER%" /v InstalledDirectory 2^>nul ^| find "InstalledDirectory"') do set "UE=%%B"
if not defined UE if exist "%ProgramFiles%\Epic Games\UE_%VER%\Engine" set "UE=%ProgramFiles%\Epic Games\UE_%VER%"
if not defined UE set /p "UE=Nu gasesc Unreal %VER%. Scrie dosarul in care e instalat (de ex. D:\Epic Games\UE_5.9): "
if not exist "%UE%\Engine\Build\BatchFiles\RunUAT.bat" (
  echo Nu gasesc RunUAT.bat in "%UE%". Verifica instalarea Unreal si incearca din nou.
  pause & exit /b 1
)
tasklist /fi "imagename eq UnrealEditor.exe" | find /i "UnrealEditor.exe" >nul && (
  echo Unreal e deschis. Inchide-l, apoi apasa o tasta.
  pause >nul
)
set "TMPB=%TEMP%\VMAXKart_compilat"
if exist "%TMPB%" rmdir /s /q "%TMPB%"
echo Compilez cu "%UE%". Prima data dureaza cateva minute.
call "%UE%\Engine\Build\BatchFiles\RunUAT.bat" BuildPlugin -Plugin="%~dp0Plugins\VMAXKart\VMAXKart.uplugin" -Package="%TMPB%" -TargetPlatforms=Win64
if errorlevel 1 (
  echo.
  echo Compilarea nu a reusit. Cauza obisnuita: lipseste Visual Studio cu "Desktop development with C++" si "Game development with C++".
  echo Daca exista deja, trimite-i lui Claude randurile cu "error" de mai sus.
  pause & exit /b 1
)
robocopy "%TMPB%\Binaries" "Plugins\VMAXKart\Binaries" /E >nul
robocopy "%TMPB%\Intermediate" "Plugins\VMAXKart\Intermediate" /E >nul
powershell -NoProfile -Command "$f='VMAXTitan.uproject'; $j=Get-Content $f -Raw | ConvertFrom-Json; ($j.Plugins | Where-Object Name -eq 'VMAXKart').Enabled=$true; [IO.File]::WriteAllText((Resolve-Path $f), ($j | ConvertTo-Json -Depth 8))"
if errorlevel 1 (
  echo Fizica e compilata, dar nu am putut porni pluginul. Deschide proiectul: Edit, Plugins, bifeaza VMAX Kart.
  pause & exit /b 1
)
echo.
echo Gata. Deschide VMAXTitan.uproject, apoi meniul VMAX, Pune kartul care se conduce.
pause
