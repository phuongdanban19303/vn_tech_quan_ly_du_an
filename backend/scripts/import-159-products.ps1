param(
    [string]$ContainerName = "yb04-postgres",
    [string]$DatabaseName = "yb04_project_db",
    [string]$DbUser = "postgres"
)

$ErrorActionPreference = "Stop"
$SqlPath = Join-Path $PSScriptRoot "import-159-products.sql"

if (-not (Test-Path $SqlPath)) {
    throw "Khong tim thay file SQL tai: $SqlPath"
}

Write-Host "Dang import 159 dong san pham vao PostgreSQL ($ContainerName / $DatabaseName)..." -ForegroundColor Cyan
Get-Content -Path $SqlPath -Raw -Encoding UTF8 | docker exec -i $ContainerName psql -U $DbUser -d $DatabaseName

if ($LASTEXITCODE -ne 0) {
    throw "Import 159 san pham that bai (Exit code: $LASTEXITCODE)."
}

Write-Host "Hoan tat! Da nap 159 dong san pham vao PostgreSQL." -ForegroundColor Green
