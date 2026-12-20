$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/TECHNOVA-png/mezoria712.git"
$Root = Join-Path $HOME "Downloads\MEZORIA-GITHUB"
$Project = Join-Path $Root "mezoria_project"
$EnvFile = Join-Path $Project ".env.local"
$OldEnv = Join-Path $HOME "Downloads\MEZORIA-HOMEPAGE-SHOP-HOODIES-UPDATE\mezoria_project\.env.local"

Write-Host ""
Write-Host "=== MEZORIA: GitHub sync + local setup ===" -ForegroundColor Magenta

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw "Git installed nahi hai. Git for Windows install karo, phir ye file dobara run karo."
}
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw "Node.js/npm nahi mil rahe. Node.js LTS install karo, terminal reopen karo, phir dobara run karo."
}

if (Test-Path (Join-Path $Root ".git")) {
  Write-Host "GitHub se latest code pull ho raha hai..." -ForegroundColor Cyan
  git -C $Root pull --ff-only
  if ($LASTEXITCODE -ne 0) { throw "Git pull fail hua. Local changes/branch issue check karo." }
} elseif (Test-Path $Root) {
  throw "$Root already exists lekin Git repository nahi. Is folder ko manually check/rename karo."
} else {
  Write-Host "GitHub repository clone ho rahi hai..." -ForegroundColor Cyan
  git clone $RepoUrl $Root
  if ($LASTEXITCODE -ne 0) { throw "GitHub clone fail hua." }
}

if (-not (Test-Path (Join-Path $Project "package.json"))) {
  throw "GitHub repo mein mezoria_project/package.json nahi mila."
}

if (-not (Test-Path $EnvFile)) {
  if (Test-Path $OldEnv) {
    Copy-Item $OldEnv $EnvFile
    Write-Host "Existing local .env.local copy kar di." -ForegroundColor Green
  } else {
    Write-Host "Supabase frontend connection values chahiye. Dashboard > Project Settings > API se URL aur publishable key lo." -ForegroundColor Yellow
    $supabaseUrl = Read-Host "Supabase Project URL (https://....supabase.co)"
    $supabaseKey = Read-Host "Supabase publishable key (sb_publishable_...)"
    if ([string]::IsNullOrWhiteSpace($supabaseUrl) -or [string]::IsNullOrWhiteSpace($supabaseKey)) {
      throw ".env.local values missing. App start nahi ki."
    }
    @"
VITE_SUPABASE_URL=$supabaseUrl
VITE_SUPABASE_PUBLISHABLE_KEY=$supabaseKey
"@ | Set-Content -Path $EnvFile -Encoding utf8
  }
}

Set-Location $Project
Write-Host "Dependencies install/update ho rahi hain..." -ForegroundColor Cyan
npm ci
if ($LASTEXITCODE -ne 0) { throw "npm ci fail hua. Error upar check karo." }

Write-Host "Production build check..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build fail hua. Website launch nahi ki; terminal error share karo." }

Write-Host "Build successful. Local website start ho rahi hai..." -ForegroundColor Green
Write-Host "Browser: http://localhost:5173" -ForegroundColor Green
Start-Process "http://localhost:5173"
npm run dev -- --host 127.0.0.1
