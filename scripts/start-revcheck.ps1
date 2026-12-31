<#
.SYNOPSIS
  Starts RevCheck on Windows (PowerShell): backend (Spring Boot) + web app (Vite).
.EXAMPLE
  .\scripts\start-revcheck.ps1 -SkipBuild
#>
param([switch]$SkipBuild, [int]$ApiPort = 8080, [int]$WebPort = 5173)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

if (-not (Test-Path ".env")) { Write-Error ".env not found. Copy .env.example to .env and set the values first."; exit 1 }

# Load .env into this process (KEY=VALUE lines, # comments)
Get-Content ".env" | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    $name = $matches[1]; $value = $matches[2].Trim()
    [Environment]::SetEnvironmentVariable($name, $value, "Process")
  }
}

if (-not $PSBoundParameters.ContainsKey("ApiPort") -and $env:SERVER_PORT) {
  $ApiPort = [int]$env:SERVER_PORT
}
$env:SERVER_PORT = "$ApiPort"
$env:PORT = "$ApiPort"
if ($PSBoundParameters.ContainsKey("WebPort")) {
  $env:APP_BASE_URL = "http://localhost:$WebPort"
  $env:CORS_ALLOWED_ORIGINS = "$env:APP_BASE_URL,http://127.0.0.1:$WebPort"
}
if (-not $SkipBuild) {
  Write-Host "[RevCheck] Building backend..." -ForegroundColor Cyan
  Push-Location backend
  & mvn -B -q -DskipTests package
  if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Backend build failed" }
  Pop-Location
  Write-Host "[RevCheck] Installing web dependencies..." -ForegroundColor Cyan
  Push-Location frontend
  & npm.cmd ci
  if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Dependency install failed" }
  Pop-Location
}

$jar = Join-Path $root 'backend\target\revcheck-backend.jar'
$vite = Join-Path $root 'frontend\node_modules\vite\bin\vite.js'
if (-not (Test-Path $jar) -or -not (Test-Path $vite)) { throw 'Run without -SkipBuild first.' }
Write-Host "[RevCheck] Starting backend on http://localhost:$ApiPort ..." -ForegroundColor Cyan
$backend = Start-Process -PassThru -WorkingDirectory "$root\backend" -FilePath "java" -ArgumentList "-jar",('"' + $jar + '"') -WindowStyle Normal
Write-Host "[RevCheck] Starting web app on http://localhost:$WebPort ..." -ForegroundColor Cyan
$web = Start-Process -PassThru -WorkingDirectory "$root\frontend" -FilePath "node" -ArgumentList ('"' + $vite + '"'),"--port","$WebPort" -WindowStyle Normal

Set-Content -Path "$root\.revcheck-pids" -Value "$($backend.Id),$($web.Id)"
Write-Host ""
Write-Host "  Web app:   http://localhost:$WebPort" -ForegroundColor Green
Write-Host "  API docs:  http://localhost:$ApiPort/api/docs-ui.html" -ForegroundColor Green
Write-Host "  Stop with: .\scripts\stop-revcheck.ps1" -ForegroundColor Yellow
