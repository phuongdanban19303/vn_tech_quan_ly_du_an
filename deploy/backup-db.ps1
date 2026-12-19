$ErrorActionPreference = "Stop"

$BackupDir = "D:\yb04-backups"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$OutFile = Join-Path $BackupDir "yb04_db_$Stamp.sql"

docker exec yb04-postgres-prod pg_dump -U postgres yb04_project_db > $OutFile
Write-Host "Da backup DB thanh cong: $OutFile"

# Giu lai 14 ban backup gan nhat
Get-ChildItem $BackupDir -Filter "yb04_db_*.sql" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 14 |
  Remove-Item -Force
