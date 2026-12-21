# DevEveryday VPS KV Server (`node:sqlite`, zero dependencies)

เซิร์ฟเวอร์ Key-Value ที่เข้ากันได้กับ Upstash Redis REST API (`POST /`, `POST /pipeline`, `POST /multi-exec`) เพื่อรันแทน Upstash Redis บน Windows Server 2025 VPS (`WIN-CFLU2KPJ108`, Node.js `v24.15.0`, `127.0.0.1:3100`)

## Files

- `server.mjs` — HTTP server (`node:http`, `node:crypto`, `node:sqlite`, WAL mode, zero npm dependencies)
- `backup.ps1` — Online SQLite snapshot via `VACUUM INTO` + retention pruning
- `test-server.mjs` — End-to-end test suite (`node:assert` + `fetch`, zero deps)

## Supported Commands (32)

`PING`, `DECR`, `DEL`, `EXPIRE`, `GET`, `HDEL`, `HGET`, `HGETALL`, `HINCRBY`, `HLEN`, `HMGET`, `HSET`, `HSETNX`, `INCR`, `INCRBY`, `LLEN`, `LPUSH`, `LRANGE`, `LREM`, `LTRIM`, `MGET`, `RPUSH`, `SADD`, `SET` (`EX`/`PX`/`NX`/`XX`), `ZADD` (`NX`/`XX`/`GT`/`LT`/`CH`), `ZCARD`, `ZRANGE` (`WITHSCORES`), `ZRANGEBYSCORE` (`-inf`/`+inf`/`LIMIT`/`WITHSCORES`), `ZREM`, `ZREMRANGEBYSCORE`, `ZREVRANGE` (`WITHSCORES`), `ZSCORE`.

## Environment Variables

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3100` | Listen port |
| `HOST` | `127.0.0.1` | Keep bound to localhost behind `cloudflared` |
| `DB_PATH` | `./data/kv.sqlite` | SQLite database path (WAL mode) |
| `API_TOKEN` | *(required)* | Bearer token (`crypto.timingSafeEqual`). Server refuses to start without it unless `--dev` or `ALLOW_NO_AUTH=1` |
| `MAX_BODY_BYTES` | `2097152` (2 MB) | Rejects larger bodies with HTTP `413` |
| `GC_INTERVAL_MS` | `60000` | Periodic expired-key cleanup interval |

## Quick Local Test

```powershell
node --version
node vps-kv-server/test-server.mjs
```

Run locally in dev mode:

```powershell
node vps-kv-server/server.mjs --dev
```

---

## Deployment on Windows Server 2025 (`WIN-CFLU2KPJ108`)

### 1. Run `server.mjs` as a Windows Service (NSSM)

```powershell
$ServiceName = "DevEverydayKV"
$AppDir = "C:\Services\deveveryday-kv"
$NodeExe = (Get-Command node).Source
$Token = [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])

nssm install $ServiceName $NodeExe "$AppDir\server.mjs"
nssm set $ServiceName AppDirectory $AppDir
nssm set $ServiceName AppEnvironmentExtra "PORT=3100" "HOST=127.0.0.1" "DB_PATH=$AppDir\data\kv.sqlite" "API_TOKEN=$Token"
nssm set $ServiceName AppStdout "$AppDir\logs\stdout.log"
nssm set $ServiceName AppStderr "$AppDir\logs\stderr.log"
nssm set $ServiceName AppRotateFiles 1
nssm set $ServiceName AppRotateBytes 5242880
nssm set $ServiceName Start SERVICE_AUTO_START
nssm start $ServiceName

# Verify health
Invoke-RestMethod http://127.0.0.1:3100/health
```

### 2. Scheduled Backup Every 10 Minutes (`backup.ps1`)

```powershell
$Action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File C:\Services\deveveryday-kv\backup.ps1 -DbPath C:\Services\deveveryday-kv\data\kv.sqlite -BackupDir C:\Backups\deveveryday -KeepCount 72 -KeepHours 48"
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName "DevEverydayKV-Backup" -Action $Action -Trigger $Trigger -User "SYSTEM" -RunLevel Highest -Force
```

### 3. Expose via Cloudflare Tunnel (`cloudflared`)

Keep port `3100` bound to `127.0.0.1` only (do NOT open Windows Firewall port 3100). Add an ingress rule in `cloudflared` config:

```yaml
ingress:
  - hostname: kv.deveveryday.example.com
    service: http://127.0.0.1:3100
  - service: http_status:404
```

Then install/start `cloudflared` as a service (`cloudflared service install`).

### 4. Swap Vercel Environment Variables

In Vercel Project Settings → Environment Variables, update **only 2 variables** (and ensure `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are unset if routing to KV):

- `UPSTASH_REDIS_REST_URL` = `https://kv.deveveryday.example.com`
- `UPSTASH_REDIS_REST_TOKEN` = `<same API_TOKEN set on the VPS>`

Redeploy Vercel. `lib/redis.ts` works with zero code changes.

---

## Ready-to-Paste R1 Prompt for 9argh on VPS (`WIN-CFLU2KPJ108`)

> **R1 Approval Request:** ติดตั้ง `cloudflared` + `NSSM` และเตรียมโฟลเดอร์สำหรับ `DevEverydayKV` บนเครื่อง `WIN-CFLU2KPJ108`
>
> ทำตามขั้นตอนนี้ทีละขั้น แล้วรายงานผลจริงทุกคำสั่ง:
> 1. ตรวจ `node --version` (ต้องเป็น v24.x), `winget --version`, และเช็คว่ามี `nssm` / `cloudflared` อยู่แล้วหรือไม่
> 2. สร้างโฟลเดอร์ `C:\Services\deveveryday-kv\data`, `C:\Services\deveveryday-kv\logs`, และ `C:\Backups\deveveryday`
> 3. ติดตั้ง `NSSM` และ `cloudflared` ผ่าน `winget install --id NSSM.NSSM -e` และ `winget install --id Cloudflare.cloudflared -e` (ถ้ายังไม่มี)
> 4. ห้ามเปิด inbound firewall port `3100` และห้ามเขียน `API_TOKEN` ลงใน vault/chat
> 5. รายงาน path ของ `node.exe`, `nssm.exe`, `cloudflared.exe` และสถานะโฟลเดอร์พร้อมสำหรับวางไฟล์ `server.mjs` และ `backup.ps1`
