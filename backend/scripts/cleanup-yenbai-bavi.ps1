param(
    [string]$ContainerName = "yb04-postgres",
    [string]$DatabaseName = "yb04_project_db",
    [string]$DbUser = "postgres"
)

$ErrorActionPreference = "Stop"
$SqlPath = Join-Path $PSScriptRoot "cleanup-yenbai-bavi.sql"

if (-not (Test-Path $SqlPath)) {
    throw "Khong tim thay file SQL tai: $SqlPath"
}

Write-Host "Dang xoa du lieu mau Yen Bai & Ba Vi trong PostgreSQL ($ContainerName / $DatabaseName)..." -ForegroundColor Cyan
Get-Content -Path $SqlPath -Raw -Encoding UTF8 | docker exec -i $ContainerName psql -U $DbUser -d $DatabaseName

if ($LASTEXITCODE -ne 0) {
    throw "Thuc thi script SQL that bai (Exit code: $LASTEXITCODE)."
}

Write-Host "Hoan tat! Da xoa sach goi thau/du an Yen Bai & Ba Vi va 86 san pham mau." -ForegroundColor Green
