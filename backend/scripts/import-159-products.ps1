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

[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Write-Host "Dang copy file UTF-8 va import 159 dong san pham vao PostgreSQL ($ContainerName / $DatabaseName)..." -ForegroundColor Cyan

docker cp $SqlPath "${ContainerName}:/tmp/import-159-products.sql"
if ($LASTEXITCODE -ne 0) {
    throw "Khong the copy file SQL vao container $ContainerName (Exit code: $LASTEXITCODE)."
}

docker exec $ContainerName psql -U $DbUser -d $DatabaseName -v ON_ERROR_STOP=1 -c "SET client_encoding TO 'UTF8';" -f /tmp/import-159-products.sql
if ($LASTEXITCODE -ne 0) {
    throw "Import 159 san pham that bai (Exit code: $LASTEXITCODE)."
}

Write-Host "Kiem tra tieng Viet UTF-8 sau import:" -ForegroundColor Yellow
docker exec $ContainerName psql -U $DbUser -d $DatabaseName -c "SELECT id, sku, name, note FROM products WHERE id IN ('prd-159-145', 'prd-159-146', 'prd-159-149');"
