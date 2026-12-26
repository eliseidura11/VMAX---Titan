@echo off
title VMAX Titan - adun fisierele pentru Claude
cd /d "%~dp0"
if not exist "VMAXTitan.uproject" (
  echo Pune fisierul asta in dosarul VMAXTitan, langa VMAXTitan.uproject, si ruleaza-l din nou.
  pause
  exit /b 1
)
powershell -NoProfile -Command "iex (((Get-Content -Raw -LiteralPath '%~f0') -split '#PS#',3)[2])"
echo.
pause
exit /b
#PS#
$ErrorActionPreference = 'Continue'
# Doar citeste si copiaza. Nu schimba si nu sterge nimic din proiect.
$proiect = (Get-Location).Path
$acasa = [Environment]::GetFolderPath('UserProfile')
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('VMAX_pentru_Claude_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Force $tmp | Out-Null
$raport = New-Object System.Collections.Generic.List[string]

function Copiaza($radacina, $fisier, $dosar) {
  try {
    $rel = $fisier.FullName.Substring($radacina.Length).TrimStart([char[]]'\/')
    $la = Join-Path (Join-Path $tmp $dosar) $rel
    New-Item -ItemType Directory -Force (Split-Path $la) | Out-Null
    Copy-Item -LiteralPath $fisier.FullName -Destination $la
  } catch { $raport.Add('NU AM PUTUT COPIA ' + $fisier.FullName + ' : ' + $_) }
}

Write-Host '1/3 Codul jocului...'
$ext = '.h', '.cpp', '.cs', '.py', '.bat', '.uplugin', '.uproject', '.ini', '.md'
foreach ($d in 'Plugins', 'Source', 'Content', 'Config') {
  if (Test-Path $d) {
    Get-ChildItem $d -Recurse -File -Force | Where-Object { $ext -contains $_.Extension.ToLower() } | ForEach-Object {
      Copiaza $proiect $_ 'proiect'
    }
  }
}
Get-ChildItem -File | Where-Object { ($ext + '.txt') -contains $_.Extension.ToLower() -and $_.Length -lt 5MB } | ForEach-Object { Copiaza $proiect $_ 'proiect' }
$raport.Add('--- Fisiere in proiect')
foreach ($d in 'Plugins', 'Source', 'Binaries', 'Content') {
  if (Test-Path $d) { Get-ChildItem $d -Recurse -File -Force | ForEach-Object { $raport.Add(('{0:yyyy-MM-dd HH:mm:ss} {1,10} {2}' -f $_.LastWriteTime, $_.Length, $_.FullName.Substring($proiect.Length))) } }
}

Write-Host '2/3 Istoricul asistentului din Unreal (doar ce tine de joc)...'
$locuri = @((Join-Path $acasa '.claude'))
if ($env:CLAUDE_CONFIG_DIR) { $locuri += $env:CLAUDE_CONFIG_DIR }
if (Test-Path 'Saved') { $locuri += (Join-Path $proiect 'Saved') }
$n = 0
foreach ($l in ($locuri | Select-Object -Unique)) {
  if (-not (Test-Path $l)) { $raport.Add('Nu exista ' + $l); continue }
  # conversatiile: pastram numai randurile care vorbesc despre fisierele jocului, fara poze
  Get-ChildItem $l -Recurse -File -Force -Filter '*.jsonl' -ErrorAction SilentlyContinue | ForEach-Object {
    $f = $_; $randuri = New-Object System.Collections.Generic.List[string]
    try {
      $fs = New-Object IO.FileStream($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
      $sr = New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)
      while ($null -ne ($r = $sr.ReadLine())) {
        if ($r.IndexOf('vmax', [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $r.IndexOf('"base64"') -lt 0) { $randuri.Add($r) }
      }
      $sr.Close()
    } catch { $raport.Add('NU AM PUTUT CITI ' + $f.FullName + ' : ' + $_) }
    if ($randuri.Count -gt 0) {
      $script:n++
      $la = Join-Path $tmp 'istoric'; New-Item -ItemType Directory -Force $la | Out-Null
      [IO.File]::WriteAllLines((Join-Path $la ('{0:000}_{1}' -f $script:n, $f.Name)), $randuri, (New-Object Text.UTF8Encoding($false)))
      $raport.Add(('ISTORIC {0:000} {1:yyyy-MM-dd HH:mm:ss} randuri {2} {3}' -f $script:n, $f.LastWriteTime, $randuri.Count, $f.FullName))
    }
  }
  # copiile de siguranta facute inainte de fiecare modificare
  $fh = Join-Path $l 'file-history'
  if (Test-Path $fh) {
    Get-ChildItem $fh -Recurse -File -Force | Where-Object { $_.Length -lt 5MB } | ForEach-Object {
      if (Select-String -LiteralPath $_.FullName -Pattern 'vmax' -Quiet) { Copiaza $fh $_ 'copii'; $raport.Add(('COPIE {0:yyyy-MM-dd HH:mm:ss} {1}' -f $_.LastWriteTime, $_.FullName)) }
    }
  }
}

Write-Host '3/3 Jurnalele de compilare...'
$jurnale = @()
if (Test-Path 'Saved\Logs') { $jurnale += Get-ChildItem 'Saved\Logs' -File -Filter '*.log' | Sort-Object LastWriteTime -Descending | Select-Object -First 2 }
$ubt = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'UnrealBuildTool\Log.txt'
if (Test-Path $ubt) { $jurnale += Get-Item $ubt }
New-Item -ItemType Directory -Force (Join-Path $tmp 'jurnale') | Out-Null
foreach ($j in $jurnale) { if ($j.Length -lt 30MB) { Copy-Item -LiteralPath $j.FullName -Destination (Join-Path $tmp ('jurnale\' + $j.Name)) } }

[IO.File]::WriteAllLines((Join-Path $tmp 'raport.txt'), $raport, (New-Object Text.UTF8Encoding($false)))
$zip = Join-Path $proiect 'Pentru_Claude.zip'
if (Test-Path $zip) { Remove-Item -LiteralPath $zip }
Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $zip
Remove-Item -LiteralPath $tmp -Recurse -Force
Write-Host ''
if (Test-Path $zip) {
  Write-Host ('Gata: Pentru_Claude.zip ({0:N1} MB), in dosarul proiectului. Conversatii gasite: {1}' -f ((Get-Item $zip).Length / 1MB), $n)
  if ($env:OS -eq 'Windows_NT') { Start-Process explorer.exe ('/select,"' + $zip + '"') }
} else { Write-Host 'Nu am putut face arhiva. Trimite-i lui Claude o captura cu fereastra asta.' }
