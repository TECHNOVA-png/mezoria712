$ErrorActionPreference = "Stop"
$ProjectPath = Join-Path $PSScriptRoot "mezoria_project"
if (-not (Test-Path (Join-Path $ProjectPath "package.json"))) {
  Write-Host "Could not find mezoria_project/package.json. Run this script from the repository root." -ForegroundColor Red
  exit 1
}
Set-Location $ProjectPath
Write-Host "MÉZORIA - checking dependencies..." -ForegroundColor Magenta
if (-not (Test-Path "node_modules")) {
  npm ci
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Host "Running TypeScript check..." -ForegroundColor Magenta
npm run typecheck
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Building production bundle..." -ForegroundColor Magenta
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Starting MÉZORIA Vite server..." -ForegroundColor Magenta
npm run dev -- --host 127.0.0.1
