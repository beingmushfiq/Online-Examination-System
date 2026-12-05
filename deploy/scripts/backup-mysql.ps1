<#
.SYNOPSIS
    Creates a consistent MySQL backup with SHA-256 verification and optionally executes a non-destructive restore drill.
.DESCRIPTION
    Uses mysqldump (--single-transaction --routines --triggers --events) so InnoDB tables remain consistent
    without taking offline locks. Never touches production when run with local/staging parameters.
#>
[CmdletBinding()]
param(
    [string]$DbHost = '127.0.0.1',
    [int]$Port = 3306,
    [string]$Database = 'oes_e2e',
    [string]$Username = 'root',
    [string]$Password = '',
    [string]$OutputDir = "$PSScriptRoot\..\..\backend\storage\backups",
    [string]$MysqlBinDir = 'C:\laragon\bin\mysql\mysql-8.0.40-winx64\bin',
    [switch]$VerifyRestore
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$mysqldump = Join-Path $MysqlBinDir 'mysqldump.exe'
$mysql = Join-Path $MysqlBinDir 'mysql.exe'
if (-not (Test-Path $mysqldump)) { $mysqldump = 'mysqldump' }
if (-not (Test-Path $mysql)) { $mysql = 'mysql' }

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$dumpFile = Join-Path $OutputDir "$Database-$timestamp.sql"
$shaFile = "$dumpFile.sha256"

$commonArgs = @("--host=$DbHost", "--port=$Port", "--user=$Username")
if ($Password -ne '') {
    $env:MYSQL_PWD = $Password
}

try {
    Write-Host "[backup-mysql] Dumping database '$Database' to $dumpFile ..."
    & $mysqldump @commonArgs --single-transaction --routines --triggers --events --set-gtid-purged=OFF --default-character-set=utf8mb4 --result-file="$dumpFile" $Database
    if ($LASTEXITCODE -ne 0) {
        throw "mysqldump exited with code $LASTEXITCODE"
    }

    $hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $(Split-Path $dumpFile -Leaf)" | Out-File -FilePath $shaFile -Encoding ascii -NoNewline
    $sizeKb = [math]::Round((Get-Item $dumpFile).Length / 1KB, 2)
    Write-Host "[backup-mysql] Dump complete ($sizeKb KB). SHA-256: $hash"

    if ($VerifyRestore) {
        $verifyDb = "${Database}_restore_verify"
        Write-Host "[backup-mysql] Running restore verification drill into temporary schema '$verifyDb' ..."
        & $mysql @commonArgs -e "DROP DATABASE IF EXISTS ``$verifyDb``; CREATE DATABASE ``$verifyDb`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
        if ($LASTEXITCODE -ne 0) { throw "Failed creating temporary schema '$verifyDb'" }

        try {
            Get-Content -Raw -Encoding UTF8 $dumpFile | & $mysql @commonArgs $verifyDb
            if ($LASTEXITCODE -ne 0) { throw "Restore into '$verifyDb' failed with code $LASTEXITCODE" }

            $verifyQuery = "SELECT (SELECT COUNT(*) FROM users) AS users_cnt, (SELECT COUNT(*) FROM exams) AS exams_cnt, (SELECT COUNT(*) FROM questions) AS questions_cnt, (SELECT COUNT(*) FROM exam_attempts) AS attempts_cnt, (SELECT COUNT(*) FROM results) AS results_cnt;"
            $rowCounts = & $mysql @commonArgs -N -B $verifyDb -e $verifyQuery
            if ($LASTEXITCODE -ne 0) { throw "Verification query failed on '$verifyDb'" }

            Write-Host "[backup-mysql] Restored counts (users, exams, questions, exam_attempts, results): $rowCounts"
            Write-Host "[backup-mysql] Temporary schema '$verifyDb' will be dropped. Restore drill PASSED."
        }
        finally {
            & $mysql @commonArgs -e "DROP DATABASE IF EXISTS ``$verifyDb``;" | Out-Null
        }
    }
}
finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}
