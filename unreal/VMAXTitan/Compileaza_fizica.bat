@echo off
setlocal EnableExtensions
title VMAX Titan - compilez fizica kartului
cd /d "%~dp0"
set "VER=5.9"
set "UE="
for /f "tokens=2,*" %%A in ('reg query "HKLM\SOFTWARE\EpicGames\Unreal Engine\%VER%" /v InstalledDirectory 2^>nul ^| find "InstalledDirectory"') do set "UE=%%B"
if not defined UE if exist "%ProgramFiles%\Epic Games\UE_%VER%\Engine" set "UE=%ProgramFiles%\Epic Games\UE_%VER%"
if not defined UE if exist "%USERPROFILE%\Epic Games\UE_%VER%\Engine" set "UE=%USERPROFILE%\Epic Games\UE_%VER%"
if not defined UE set /p "UE=Nu gasesc Unreal %VER%. Scrie dosarul in care e instalat (de ex. D:\Epic Games\UE_5.9): "
if not exist "%UE%\Engine\Build\BatchFiles\RunUAT.bat" (
  echo Nu gasesc RunUAT.bat in "%UE%". Verifica instalarea Unreal si incearca din nou.
  pause & exit /b 1
)
tasklist /fi "imagename eq UnrealEditor.exe" | find /i "UnrealEditor.exe" >nul && (
  echo Unreal e deschis. Inchide-l, apoi apasa o tasta.
  pause >nul
)
rem ---- compilatorul: Unreal 5.9 merge cu MSVC 14.50 (sau 14.44), nu cu 14.51
set "PF86=%ProgramFiles(x86)%"
set "VSI=%PF86%\Microsoft Visual Studio\Installer"
set "VS="
if exist "%VSI%\vswhere.exe" (
  pushd "%VSI%"
  for /f "delims=" %%A in ('.\vswhere.exe -latest -products * -property installationPath') do set "VS=%%A"
  popd
)
if not defined VS (
  echo Nu gasesc Visual Studio. Instaleaza Visual Studio 2026 Community, cu "Desktop development with C++" si "Game development with C++".
  pause & exit /b 1
)
:verifica
set "MSVC="
if exist "%VS%\VC\Tools\MSVC\14.44*" set "MSVC=14.44"
if exist "%VS%\VC\Tools\MSVC\14.50*" set "MSVC=14.50"
if defined MSVC goto compileaza
echo.
echo Lipseste compilatorul MSVC 14.50, cel cu care merge Unreal %VER%. Ai instalat:
dir /b "%VS%\VC\Tools\MSVC" 2>nul
echo.
choice /c DN /m "Il instalez acum prin Visual Studio Installer? D = da, N = nu"
if errorlevel 2 exit /b 1
start "" /wait "%VSI%\setup.exe" modify --installPath "%VS%" --add Microsoft.VisualStudio.Component.VC.14.50.18.0.x86.x64 --passive --norestart
echo Cand instalarea s-a terminat, apasa o tasta.
pause >nul
goto verifica
:compileaza
echo Compilator: MSVC %MSVC%
set "TMPB=%TEMP%\VMAXKart_compilat"
echo Compilez cu "%UE%". Prima data dureaza cateva minute.
rem pluginul se compileaza in proiect (nu intr-un pachet separat): asa merge si Live Coding din editor
call "%UE%\Engine\Build\BatchFiles\Build.bat" UnrealEditor Win64 Development -Project="%~dp0VMAXTitan.uproject" -WaitMutex
if errorlevel 1 (
  echo.
  echo Compilarea nu a reusit. Pun erorile in Erori_compilare.txt; trimite-i fisierul lui Claude.
  findstr /i /c:": error" /c:"fatal error" /c:"toolchain" "%LOCALAPPDATA%\UnrealBuildTool\Log.txt" > "Erori_compilare.txt"
  start "" notepad "Erori_compilare.txt"
  pause & exit /b 1
)
powershell -NoProfile -Command "$f='VMAXTitan.uproject'; $j=Get-Content $f -Raw | ConvertFrom-Json; ($j.Plugins | Where-Object Name -eq 'VMAXKart').Enabled=$true; [IO.File]::WriteAllText((Resolve-Path $f), ($j | ConvertTo-Json -Depth 8))"
set "PSERR=%ERRORLEVEL%"
if exist "%TMPB%" rmdir /s /q "%TMPB%"
if not "%PSERR%"=="0" (
  echo Fizica e compilata, dar nu am putut porni pluginul. Deschide proiectul: Edit, Plugins, bifeaza VMAX Kart.
  pause & exit /b 1
)
echo.
echo Gata. Deschide VMAXTitan.uproject, apoi meniul VMAX, Pune kartul care se conduce.
pause
