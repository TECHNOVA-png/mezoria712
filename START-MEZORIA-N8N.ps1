$ErrorActionPreference = "Stop"
$ComposeDir = Join-Path $PSScriptRoot "automation\n8n"
$EnvFile = Join-Path $ComposeDir ".env"

Write-Host "MÉZORIA n8n local setup" -ForegroundColor Magenta
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Docker CLI was not found. Install Docker Desktop for Windows, start it, then run this script again." -ForegroundColor Yellow
  exit 1
}

if (-not (Test-Path $EnvFile)) {
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $key = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','A').Replace('/','B')
  "N8N_ENCRYPTION_KEY=$key" | Set-Content -Path $EnvFile -Encoding ascii
  Write-Host "Created a private local n8n encryption key." -ForegroundColor Green
} else {
  Write-Host "Keeping your existing n8n encryption key." -ForegroundColor Green
}

$desktopCandidates = @(
  "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
  "$env:LOCALAPPDATA\Docker\Docker Desktop.exe"
)
$desktop = $desktopCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($desktop) {
  $process = Get-Process "Docker Desktop" -ErrorAction SilentlyContinue
  if (-not $process) {
    Start-Process -FilePath $desktop
    Write-Host "Starting Docker Desktop..."
  }
}

$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  } catch {}
  Start-Sleep -Seconds 2
}
if (-not $ready) {
  Write-Host "Docker Engine is not ready. Open Docker Desktop, wait until it says Running, then run this script again." -ForegroundColor Yellow
  exit 1
}

Push-Location $ComposeDir
try {
  docker compose up -d
  if ($LASTEXITCODE -ne 0) { throw "Docker Compose could not start n8n." }
  Write-Host "MÉZORIA n8n is running. Open http://localhost:5678" -ForegroundColor Green
  docker compose ps
} finally {
  Pop-Location
}
