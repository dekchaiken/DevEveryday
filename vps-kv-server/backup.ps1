<#
.SYNOPSIS
  Safe online SQLite snapshot backup for DevEveryday VPS KV server.
.DESCRIPTION
  Uses Node.js built-in node:sqlite (DatabaseSync) to run VACUUM INTO
  for a consistent live snapshot without stopping the KV service,
  then prunes old snapshots by retention count and age.
#>
param(
  [string]$DbPath = (Join-Path $PSScriptRoot "data\kv.sqlite"),
  [string]$BackupDir = "C:\Backups\deveveryday",
  [int]$KeepCount = 72,
  [int]$KeepHours = 48
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $DbPath)) {
  Write-Error "Database file not found: $DbPath"
  exit 1
}

if (-not (Test-Path -LiteralPath $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targetFile = Join-Path $BackupDir "kv-$stamp.sqlite"

# Use VACUUM INTO via node:sqlite for safe online snapshot of WAL database
$jsScript = @'
import { DatabaseSync } from "node:sqlite";
const src = process.env.KV_SRC;
const dst = process.env.KV_DST;
if (!src || !dst) throw new Error("Missing KV_SRC or KV_DST");
const escaped = dst.replace(/'/g, "''");
const db = new DatabaseSync(src, { readOnly: true });
try {
  db.exec(`VACUUM INTO '${escaped}'`);
} finally {
  db.close();
}
'@

$env:KV_SRC = (Resolve-Path -LiteralPath $DbPath).Path
$env:KV_DST = $targetFile

try {
  $nodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $nodeExe -and (Test-Path -LiteralPath "C:\Program Files\nodejs\node.exe")) {
    $nodeExe = "C:\Program Files\nodejs\node.exe"
  }
  if (-not $nodeExe) {
    throw "node.exe not found in PATH or C:\Program Files\nodejs\node.exe"
  }
  # Pipe script via stdin so PowerShell 5.1 does not strip quotes from -e arguments
  $jsScript | & $nodeExe --input-type=module
  if ($LASTEXITCODE -ne 0) {
    throw "node VACUUM INTO exited with code $LASTEXITCODE"
  }
} finally {
  Remove-Item Env:KV_SRC -ErrorAction SilentlyContinue
  Remove-Item Env:KV_DST -ErrorAction SilentlyContinue
}

if (-not (Test-Path -LiteralPath $targetFile)) {
  throw "Backup file was not created: $targetFile"
}

$sizeBytes = (Get-Item -LiteralPath $targetFile).Length
if ($sizeBytes -le 0) {
  Remove-Item -LiteralPath $targetFile -Force -ErrorAction SilentlyContinue
  throw "Backup file is empty: $targetFile"
}

Write-Output "Backup created: $targetFile ($sizeBytes bytes)"

# Prune backups older than KeepHours or beyond KeepCount (newest first)
$cutoff = (Get-Date).AddHours(-$KeepHours)
$allBackups = Get-ChildItem -LiteralPath $BackupDir -Filter "kv-*.sqlite" -File |
  Sort-Object LastWriteTime -Descending

$removed = 0
for ($i = 0; $i -lt $allBackups.Count; $i++) {
  $file = $allBackups[$i]
  if ($i -ge $KeepCount -or $file.LastWriteTime -lt $cutoff) {
    Remove-Item -LiteralPath $file.FullName -Force
    $removed++
  }
}

Write-Output "Pruned $removed old backup(s). Kept $($allBackups.Count - $removed)."
