# Mobile fork: create the permanent Android signing key (once) and store it as
# GitHub Actions secrets, so every APK the Android beta workflow builds installs
# as an update over the previous one.
#
#   powershell -ExecutionPolicy Bypass -File scripts/android-signing-setup.ps1
#
# Needs: Java's keytool and the GitHub CLI (gh), signed in with access to the repo.
# The keystore is saved OUTSIDE the repository, in ~/.learnharness/. BACK IT UP:
# without it, future builds can't update the installed app.
param(
	[string]$Repo = "xtreaptor/learnharness-mobile"
)
$ErrorActionPreference = "Stop"

$keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $keytool) { throw "keytool not found. Install a Java JDK (for example Temurin 21) and try again." }
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "GitHub CLI (gh) not found. Install it from https://cli.github.com and run 'gh auth login'." }

$dir = Join-Path $HOME ".learnharness"
$keystore = Join-Path $dir "learnharness-android-release.keystore"
$passwordFile = Join-Path $dir "learnharness-android-release.password.txt"
New-Item -ItemType Directory -Force $dir | Out-Null

if (Test-Path $keystore) {
	Write-Host "Using the existing key at $keystore"
	if (-not (Test-Path $passwordFile)) { throw "Found the keystore but not its password file ($passwordFile)." }
	$password = (Get-Content $passwordFile -Raw).Trim()
} else {
	# 32 random alphanumeric characters.
	$chars = [char[]]"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
	$bytes = New-Object byte[] 32
	[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
	$password = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
	& $keytool -genkeypair -v -keystore $keystore -alias learnharness -keyalg RSA -keysize 4096 -validity 10000 `
		-storetype PKCS12 -storepass $password -keypass $password -dname "CN=LearnHarness Beta" | Out-Null
	if ($LASTEXITCODE -ne 0) { throw "keytool failed." }
	Set-Content -Path $passwordFile -Value $password -NoNewline
	Write-Host "Created a new signing key at $keystore"
}

[Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore)) | gh secret set ANDROID_KEYSTORE_BASE64 -R $Repo
if ($LASTEXITCODE -ne 0) { throw "Setting ANDROID_KEYSTORE_BASE64 failed." }
$password | gh secret set ANDROID_KEYSTORE_PASSWORD -R $Repo
if ($LASTEXITCODE -ne 0) { throw "Setting ANDROID_KEYSTORE_PASSWORD failed." }

Write-Host ""
Write-Host "Done. The Android beta workflow now signs with this key."
Write-Host "Back up both files in $dir somewhere safe (a password manager or USB drive)."
Write-Host "If you lose them, the next build can't update the installed app: you'd have to uninstall it first."
