# Only stop processes whose command lines still match this checkout.
$root = Split-Path $PSScriptRoot -Parent
$pidFile = Join-Path $root '.revcheck-pids'
if (-not (Test-Path $pidFile)) { Write-Host 'No recorded RevCheck processes.'; return }
$expected = @((Join-Path $root 'backend\target\revcheck-backend.jar'), (Join-Path $root 'frontend\node_modules\vite\bin\vite.js'))
$ids = (Get-Content $pidFile -Raw).Trim() -split ','
for ($i = 0; $i -lt 2; $i++) {
    if ($ids[$i] -notmatch '^\d+$') { continue }
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($ids[$i])"
    if ($proc -and $proc.CommandLine -and $proc.CommandLine.Contains($expected[$i])) {
        Stop-Process -Id $proc.ProcessId -ErrorAction Stop
    } elseif ($proc) {
        Write-Warning "Skipped unrelated or unverified process $($ids[$i])."
    }
}
Remove-Item -LiteralPath $pidFile
