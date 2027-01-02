# Create a new local Docker configuration without changing an existing file.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$target = Join-Path $root '.env'
if (Test-Path $target) { throw 'Existing .env preserved. Review deployment/compose.env.example instead.' }
function New-RevCheckSecret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '')
}
$lines = Get-Content (Join-Path $root 'deployment/compose.env.example') | ForEach-Object {
    if ($_ -match '^(JWT_SECRET|DB_PASSWORD|PLATFORM_ADMIN_PASSWORD|S3_SECRET_KEY)=$') {
        $_ + 'a3' + (New-RevCheckSecret)
    } else { $_ }
}
$stream = [IO.File]::Open($target, [IO.FileMode]::CreateNew)
try {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($lines -join [Environment]::NewLine))
    $stream.Write($bytes, 0, $bytes.Length)
} finally { $stream.Dispose() }
Write-Host 'Local Docker .env created. Keep it private. Run docker compose up --build from the repository root.'
