# Signed Google Play bundle in one go: creates the upload key on first run (asks for the password), then builds the AAB.
# Run from the project root:  powershell -ExecutionPolicy Bypass -File scripts\play-release.ps1
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$android = Join-Path $PSScriptRoot '..\android' | Resolve-Path
$jks = Join-Path $android 'cyberforge-upload.jks'
$props = Join-Path $android 'keystore.properties'

if (-not (Test-Path $props)) {
  if (Test-Path $jks) { throw "cyberforge-upload.jks already exists but keystore.properties is missing: fill it in from keystore.properties.example." }
  $p1 = Read-Host 'Новый пароль ключа (мин. 6 символов)' -AsSecureString
  $p2 = Read-Host 'Повтори пароль' -AsSecureString
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p1))
  $again = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p2))
  if ($plain -ne $again) { throw 'Пароли не совпадают.' }
  if ($plain.Length -lt 6) { throw 'Пароль короче 6 символов.' }
  & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $jks -alias cyberforge -keyalg RSA -keysize 2048 -validity 10000 `
    -dname 'CN=Cyber-Forge Arena' -storepass $plain -keypass $plain
  if ($LASTEXITCODE -ne 0) { throw 'keytool failed.' }
  # The file is git-ignored; keep a copy of the .jks and the password outside this computer.
  "storeFile=cyberforge-upload.jks`nstorePassword=$plain`nkeyAlias=cyberforge`nkeyPassword=$plain`n" | Set-Content -Encoding ascii $props
  Write-Host "Ключ создан: $jks" -ForegroundColor Green
}

Set-Location (Join-Path $android '..')
npm run android:sync
if ($LASTEXITCODE -ne 0) { throw 'android:sync failed.' }
Set-Location $android
.\gradlew.bat bundleRelease
if ($LASTEXITCODE -ne 0) { throw 'bundleRelease failed.' }
$aab = Join-Path $android 'app\build\outputs\bundle\release\app-release.aab'
& "$env:JAVA_HOME\bin\jarsigner.exe" -verify $aab | Select-Object -Last 1
Copy-Item $aab "$env:USERPROFILE\Desktop\CyberForgeArena-2.1-play.aab"
Write-Host "Готово: $env:USERPROFILE\Desktop\CyberForgeArena-2.1-play.aab" -ForegroundColor Green
