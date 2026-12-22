$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/TECHNOVA-png/mezoria712.git"
$Branch = "feature/mezoria-chatbot-panels-20261221"
$Root = Join-Path $HOME "Downloads\MEZORIA-ONE-HOUR"
$Project = Join-Path $Root "mezoria_project"
$EnvFile = Join-Path $Project ".env.local"
$Port = 5180

Write-Host ""
Write-Host "=== MEZORIA QUICK PREVIEW ===" -ForegroundColor Magenta

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw "Git for Windows install karo, terminal reopen karo, phir dobara run karo."
}
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw "Node.js 22 LTS install karo, terminal reopen karo, phir dobara run karo."
}

$NodeVersion = (& node --version 2>$null | Out-String).Trim()
if ($NodeVersion -notmatch '^v?22\\.') {
  throw "Is project ke CI ke saath Node 22 use ho raha hai. Detected version: $NodeVersion. Node 22 LTS install karo aur terminal reopen karke dobara run karo."
}

if (Test-Path (Join-Path $Root ".git")) {
  git -C $Root fetch origin $Branch
  if ($LASTEXITCODE -ne 0) { throw "Feature branch fetch nahi hui." }
  git -C $Root checkout $Branch
  if ($LASTEXITCODE -ne 0) { throw "Feature branch checkout nahi hui." }
  git -C $Root pull --ff-only origin $Branch
  if ($LASTEXITCODE -ne 0) { throw "Git pull fail hua. Local changes ko preserve karo; reset mat karna." }
} elseif (Test-Path $Root) {
  throw "$Root folder pehle se hai lekin Git repo nahi. Isay manually inspect/rename karo."
} else {
  git clone --single-branch --branch $Branch $RepoUrl $Root
  if ($LASTEXITCODE -ne 0) { throw "Feature branch clone fail hui." }
}

if (-not (Test-Path (Join-Path $Project "package.json"))) {
  throw "mezoria_project/package.json nahi mila."
}

if (-not (Test-Path $EnvFile)) {
  $OldCandidates = @(
    (Join-Path $HOME "Downloads\MEZORIA-PREVIEW\mezoria_project\.env.local"),
    (Join-Path $HOME "Downloads\MEZORIA-HOMEPAGE-SHOP-HOODIES-UPDATE\mezoria_project\.env.local")
  )
  $OldEnv = $OldCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($OldEnv) {
    Copy-Item $OldEnv $EnvFile
    Write-Host "Existing local Supabase frontend config copied." -ForegroundColor Green
  } else {
    $supabaseUrl = Read-Host "Supabase Project URL"
    $supabaseKey = Read-Host "Supabase publishable key (sb_publishable_...)"
    if ([string]::IsNullOrWhiteSpace($supabaseUrl) -or [string]::IsNullOrWhiteSpace($supabaseKey)) {
      throw "Frontend environment values missing."
    }
    @"
VITE_SUPABASE_URL=$supabaseUrl
VITE_SUPABASE_PUBLISHABLE_KEY=$supabaseKey
"@ | Set-Content -Path $EnvFile -Encoding utf8
  }
}

Set-Location $Project
Write-Host "Installing locked dependencies..." -ForegroundColor Cyan
npm ci
if ($LASTEXITCODE -ne 0) {
  throw "npm ci fail hua. Project folder ke node_modules ko use karne wala app/terminal close karo; package-lock.json delete mat karna."
}

Write-Host "Running production build..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build fail hua. Error output share karo; preview start nahi ki." }

$Commit = (git -C $Root rev-parse --short HEAD).Trim()
Write-Host "Build passed. Commit: $Commit" -ForegroundColor Green
Write-Host "Preview: http://127.0.0.1:$Port" -ForegroundColor Green
Start-Process "http://127.0.0.1:$Port"
npm run dev -- --host 127.0.0.1 --port $Port
