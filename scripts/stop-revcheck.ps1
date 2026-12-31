<# Stops the processes started by start-revcheck.ps1 #>
$pidFile = Join-Path $PSScriptRoot "..\.revcheck-pids"
if (Test-Path $pidFile) {
  Get-Content $pidFile -Raw | Split-Content | ForEach-Object { $_ -split ',' } | ForEach-Object {
    if ($_ -match '^\d+$') { Stop-Process -Id ([int]$_) -Force -ErrorAction SilentlyContinue }
  }
  Remove-Item $pidFile -Force
}
Get-Process java,node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*RevCheck*" -or $_.MainWindowTitle -like "*RevCheck*" } | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host "[RevCheck] Stopped." -ForegroundColor Green
