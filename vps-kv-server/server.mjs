import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const args = process.argv.slice(2);
const DEV_MODE = args.includes("--dev") || process.env.ALLOW_NO_AUTH === "1";

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || "127.0.0.1";
const DB_PATH = path.resolve(process.env.DB_PATH || "./data/kv.sqlite");
const API_TOKEN = process.env.API_TOKEN || "";
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 2 * 1024 * 1024);
const GC_INTERVAL_MS = Number(process.env.GC_INTERVAL_MS || 60_000);

if (!API_TOKEN && !DEV_MODE) {
  console.error(
    "[kv-server] Refusing to start: API_TOKEN is required in production. Pass --dev or set ALLOW_NO_AUTH=1 for local dev."
  );
  process.exit(1);
}

const TOKEN_HASH = API_TOKEN
  ? crypto.createHash("sha256").update(API_TOKEN).digest()
  : null;

function isAuthorized(req) {
  if (!TOKEN_HASH) return true;
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const provided = header.slice(7);
  if (!provided) return false;
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(TOKEN_HASH, providedHash);
}

// Initialize SQLite database in WAL mode
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS kv_s (
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL,
    exp INTEGER
  );

  CREATE TABLE IF NOT EXISTS kv_h (
    k TEXT NOT NULL,
    f TEXT NOT NULL,
    v TEXT NOT NULL,
    exp INTEGER,
    PRIMARY KEY (k, f)
  );

  CREATE TABLE IF NOT EXISTS kv_l (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    k TEXT NOT NULL,
    pos REAL NOT NULL,
    v TEXT NOT NULL,
    exp INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_l_k_pos ON kv_l (k, pos);

  CREATE TABLE IF NOT EXISTS kv_z (
    k TEXT NOT NULL,
    m TEXT NOT NULL,
    score REAL NOT NULL,
    exp INTEGER,
    PRIMARY KEY (k, m)
  );
  CREATE INDEX IF NOT EXISTS idx_z_k_score ON kv_z (k, score, m);

  CREATE TABLE IF NOT EXISTS kv_st (
    k TEXT NOT NULL,
    m TEXT NOT NULL,
    exp INTEGER,
    PRIMARY KEY (k, m)
  );

  CREATE INDEX IF NOT EXISTS idx_s_exp ON kv_s (exp) WHERE exp IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_h_exp ON kv_h (exp) WHERE exp IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_l_exp ON kv_l (exp) WHERE exp IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_z_exp ON kv_z (exp) WHERE exp IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_st_exp ON kv_st (exp) WHERE exp IS NOT NULL;
`);

// Prepared statements
const stmt = {
  // String
  sGet: db.prepare("SELECT v FROM kv_s WHERE k = ? AND (exp IS NULL OR exp > ?)"),
  sDelExp: db.prepare("DELETE FROM kv_s WHERE k = ? AND exp IS NOT NULL AND exp <= ?"),
  sExistsLive: db.prepare("SELECT 1 FROM kv_s WHERE k = ? AND (exp IS NULL OR exp > ?)"),
  sSetUpsert: db.prepare(
    "INSERT INTO kv_s (k, v, exp) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp"
  ),
  sSetNx: db.prepare(
    "INSERT INTO kv_s (k, v, exp) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING"
  ),
  sSetXx: db.prepare("UPDATE kv_s SET v = ?, exp = ? WHERE k = ?"),
  sIncrBy: db.prepare(
    "INSERT INTO kv_s (k, v, exp) VALUES (?, ?, NULL) ON CONFLICT(k) DO UPDATE SET v = excluded.v"
  ),
  sDel: db.prepare("DELETE FROM kv_s WHERE k = ?"),
  sExp: db.prepare("UPDATE kv_s SET exp = ? WHERE k = ? AND (exp IS NULL OR exp > ?)"),

  // Hash
  hGet: db.prepare("SELECT v FROM kv_h WHERE k = ? AND f = ? AND (exp IS NULL OR exp > ?)"),
  hGetAll: db.prepare("SELECT f, v FROM kv_h WHERE k = ? AND (exp IS NULL OR exp > ?) ORDER BY f"),
  hLen: db.prepare("SELECT COUNT(*) AS c FROM kv_h WHERE k = ? AND (exp IS NULL OR exp > ?)"),
  hDelExpField: db.prepare("DELETE FROM kv_h WHERE k = ? AND f = ? AND exp IS NOT NULL AND exp <= ?"),
  hDelExpKey: db.prepare("DELETE FROM kv_h WHERE k = ? AND exp IS NOT NULL AND exp <= ?"),
  hExistsField: db.prepare("SELECT 1 FROM kv_h WHERE k = ? AND f = ?"),
  hSet: db.prepare(
    "INSERT INTO kv_h (k, f, v, exp) VALUES (?, ?, ?, NULL) ON CONFLICT(k, f) DO UPDATE SET v = excluded.v, exp = NULL"
  ),
  hSetNx: db.prepare(
    "INSERT INTO kv_h (k, f, v, exp) VALUES (?, ?, ?, NULL) ON CONFLICT(k, f) DO NOTHING"
  ),
  hIncrBy: db.prepare(
    "INSERT INTO kv_h (k, f, v, exp) VALUES (?, ?, ?, NULL) ON CONFLICT(k, f) DO UPDATE SET v = excluded.v, exp = NULL"
  ),
  hDelField: db.prepare("DELETE FROM kv_h WHERE k = ? AND f = ?"),
  hDelKey: db.prepare("DELETE FROM kv_h WHERE k = ?"),
  hExp: db.prepare("UPDATE kv_h SET exp = ? WHERE k = ? AND (exp IS NULL OR exp > ?)"),

  // List
  lDelExp: db.prepare("DELETE FROM kv_l WHERE k = ? AND exp IS NOT NULL AND exp <= ?"),
  lMinPos: db.prepare("SELECT MIN(pos) AS p FROM kv_l WHERE k = ?"),
  lMaxPos: db.prepare("SELECT MAX(pos) AS p FROM kv_l WHERE k = ?"),
  lInsert: db.prepare("INSERT INTO kv_l (k, pos, v, exp) VALUES (?, ?, ?, NULL)"),
  lCount: db.prepare("SELECT COUNT(*) AS c FROM kv_l WHERE k = ? AND (exp IS NULL OR exp > ?)"),
  lRange: db.prepare(
    "SELECT v FROM kv_l WHERE k = ? AND (exp IS NULL OR exp > ?) ORDER BY pos LIMIT ? OFFSET ?"
  ),
  lRemAsc: db.prepare("SELECT id FROM kv_l WHERE k = ? AND v = ? ORDER BY pos ASC LIMIT ?"),
  lRemDesc: db.prepare("SELECT id FROM kv_l WHERE k = ? AND v = ? ORDER BY pos DESC LIMIT ?"),
  lRemAll: db.prepare("DELETE FROM kv_l WHERE k = ? AND v = ?"),
  lDelById: db.prepare("DELETE FROM kv_l WHERE id = ?"),
  lTrimKeep: db.prepare(
    "DELETE FROM kv_l WHERE k = ? AND id NOT IN (SELECT id FROM kv_l WHERE k = ? AND (exp IS NULL OR exp > ?) ORDER BY pos LIMIT ? OFFSET ?)"
  ),
  lDelKey: db.prepare("DELETE FROM kv_l WHERE k = ?"),
  lExp: db.prepare("UPDATE kv_l SET exp = ? WHERE k = ? AND (exp IS NULL OR exp > ?)"),

  // ZSet
  zDelExpMember: db.prepare("DELETE FROM kv_z WHERE k = ? AND m = ? AND exp IS NOT NULL AND exp <= ?"),
  zDelExpKey: db.prepare("DELETE FROM kv_z WHERE k = ? AND exp IS NOT NULL AND exp <= ?"),
  zGetScore: db.prepare("SELECT score FROM kv_z WHERE k = ? AND m = ?"),
  zGetScoreLive: db.prepare("SELECT score FROM kv_z WHERE k = ? AND m = ? AND (exp IS NULL OR exp > ?)"),
  zInsert: db.prepare("INSERT INTO kv_z (k, m, score, exp) VALUES (?, ?, ?, NULL)"),
  zUpdateScore: db.prepare("UPDATE kv_z SET score = ?, exp = NULL WHERE k = ? AND m = ?"),
  zCard: db.prepare("SELECT COUNT(*) AS c FROM kv_z WHERE k = ? AND (exp IS NULL OR exp > ?)"),
  zRangeAsc: db.prepare(
    "SELECT m, score FROM kv_z WHERE k = ? AND (exp IS NULL OR exp > ?) ORDER BY score ASC, m ASC LIMIT ? OFFSET ?"
  ),
  zRangeDesc: db.prepare(
    "SELECT m, score FROM kv_z WHERE k = ? AND (exp IS NULL OR exp > ?) ORDER BY score DESC, m DESC LIMIT ? OFFSET ?"
  ),
  zRemMember: db.prepare("DELETE FROM kv_z WHERE k = ? AND m = ?"),
  zDelKey: db.prepare("DELETE FROM kv_z WHERE k = ?"),
  zExp: db.prepare("UPDATE kv_z SET exp = ? WHERE k = ? AND (exp IS NULL OR exp > ?)"),

  // Set
  stDelExpMember: db.prepare("DELETE FROM kv_st WHERE k = ? AND m = ? AND exp IS NOT NULL AND exp <= ?"),
  stAdd: db.prepare("INSERT INTO kv_st (k, m, exp) VALUES (?, ?, NULL) ON CONFLICT(k, m) DO NOTHING"),
  stDelKey: db.prepare("DELETE FROM kv_st WHERE k = ?"),
  stExp: db.prepare("UPDATE kv_st SET exp = ? WHERE k = ? AND (exp IS NULL OR exp > ?)"),

  // Existence check for DEL
  hasS: db.prepare("SELECT 1 FROM kv_s WHERE k = ? AND (exp IS NULL OR exp > ?) LIMIT 1"),
  hasH: db.prepare("SELECT 1 FROM kv_h WHERE k = ? AND (exp IS NULL OR exp > ?) LIMIT 1"),
  hasL: db.prepare("SELECT 1 FROM kv_l WHERE k = ? AND (exp IS NULL OR exp > ?) LIMIT 1"),
  hasZ: db.prepare("SELECT 1 FROM kv_z WHERE k = ? AND (exp IS NULL OR exp > ?) LIMIT 1"),
  hasSt: db.prepare("SELECT 1 FROM kv_st WHERE k = ? AND (exp IS NULL OR exp > ?) LIMIT 1"),

  // GC
  gcS: db.prepare("DELETE FROM kv_s WHERE exp IS NOT NULL AND exp <= ?"),
  gcH: db.prepare("DELETE FROM kv_h WHERE exp IS NOT NULL AND exp <= ?"),
  gcL: db.prepare("DELETE FROM kv_l WHERE exp IS NOT NULL AND exp <= ?"),
  gcZ: db.prepare("DELETE FROM kv_z WHERE exp IS NOT NULL AND exp <= ?"),
  gcSt: db.prepare("DELETE FROM kv_st WHERE exp IS NOT NULL AND exp <= ?"),
};

function runGc() {
  const now = Date.now();
  stmt.gcS.run(now);
  stmt.gcH.run(now);
  stmt.gcL.run(now);
  stmt.gcZ.run(now);
  stmt.gcSt.run(now);
}

const gcTimer = setInterval(() => {
  try {
    runGc();
  } catch (err) {
    console.error("[kv-server] GC error:", err?.message || err);
  }
}, GC_INTERVAL_MS);
gcTimer.unref?.();

function toStr(val) {
  if (val === null || val === undefined) return "";
  return typeof val === "string" ? val : String(val);
}

function toInt(val, label = "value") {
  const s = toStr(val);
  if (!/^-?\d+$/.test(s)) {
    throw new Error(`ERR ${label} is not an integer or out of range`);
  }
  const n = Number(s);
  if (!Number.isSafeInteger(n)) {
    throw new Error(`ERR ${label} is not an integer or out of range`);
  }
  return n;
}

function toFloat(val, label = "value") {
  const s = toStr(val).trim();
  if (s === "") throw new Error(`ERR ${label} is not a valid float`);
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`ERR ${label} is not a valid float`);
  return n;
}

function parseScoreBound(val) {
  const s = toStr(val).trim();
  const lower = s.toLowerCase();
  if (lower === "-inf" || lower === "-infinity") {
    return { unbounded: true, neg: true, inclusive: true, value: -Infinity };
  }
  if (lower === "+inf" || lower === "inf" || lower === "+infinity" || lower === "infinity") {
    return { unbounded: true, neg: false, inclusive: true, value: Infinity };
  }
  const exclusive = s.startsWith("(");
  const num = Number(exclusive ? s.slice(1) : s);
  if (!Number.isFinite(num)) {
    throw new Error("ERR min or max is not a float");
  }
  return { unbounded: false, inclusive: !exclusive, value: num };
}

function normalizeRange(total, start, stop) {
  let s = start < 0 ? total + start : start;
  let e = stop < 0 ? total + stop : stop;
  if (s < 0) s = 0;
  if (e >= total) e = total - 1;
  if (total === 0 || s > e) return null;
  return { offset: s, limit: e - s + 1 };
}

function execCommand(cmdArr) {
  if (!Array.isArray(cmdArr) || cmdArr.length === 0) {
    throw new Error("ERR command must be a non-empty array");
  }
  const op = toStr(cmdArr[0]).toUpperCase();
  const a = cmdArr.slice(1);
  const now = Date.now();

  switch (op) {
    case "PING": {
      return a.length > 0 ? toStr(a[0]) : "PONG";
    }

    // ===== String =====
    case "GET": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'get' command");
      const row = stmt.sGet.get(toStr(a[0]), now);
      return row ? row.v : null;
    }

    case "MGET": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'mget' command");
      return a.map((k) => {
        const row = stmt.sGet.get(toStr(k), now);
        return row ? row.v : null;
      });
    }

    case "SET": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'set' command");
      const key = toStr(a[0]);
      const val = toStr(a[1]);
      let nx = false;
      let xx = false;
      let exp = null;

      for (let i = 2; i < a.length; i++) {
        const opt = toStr(a[i]).toUpperCase();
        if (opt === "NX") {
          nx = true;
        } else if (opt === "XX") {
          xx = true;
        } else if (opt === "EX") {
          if (i + 1 >= a.length) throw new Error("ERR syntax error");
          const secs = toFloat(a[++i], "EX");
          if (secs <= 0) throw new Error("ERR invalid expire time in 'set' command");
          exp = now + Math.round(secs * 1000);
        } else if (opt === "PX") {
          if (i + 1 >= a.length) throw new Error("ERR syntax error");
          const ms = toFloat(a[++i], "PX");
          if (ms <= 0) throw new Error("ERR invalid expire time in 'set' command");
          exp = now + Math.round(ms);
        } else {
          throw new Error(`ERR syntax error: unsupported option '${opt}'`);
        }
      }
      if (nx && xx) throw new Error("ERR syntax error: NX and XX are mutually exclusive");

      stmt.sDelExp.run(key, now);
      if (nx) {
        const info = stmt.sSetNx.run(key, val, exp);
        return info.changes === 1 ? "OK" : null;
      }
      if (xx) {
        const info = stmt.sSetXx.run(val, exp, key);
        return info.changes === 1 ? "OK" : null;
      }
      stmt.sSetUpsert.run(key, val, exp);
      return "OK";
    }

    case "INCR":
    case "DECR": {
      if (a.length < 1) throw new Error(`ERR wrong number of arguments for '${op.toLowerCase()}' command`);
      const key = toStr(a[0]);
      const delta = op === "INCR" ? 1 : -1;
      stmt.sDelExp.run(key, now);
      const existing = stmt.sGet.get(key, now);
      const next = (existing ? toInt(existing.v) : 0) + delta;
      stmt.sIncrBy.run(key, String(next));
      return next;
    }

    case "INCRBY": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'incrby' command");
      const key = toStr(a[0]);
      const delta = toInt(a[1]);
      stmt.sDelExp.run(key, now);
      const existing = stmt.sGet.get(key, now);
      const next = (existing ? toInt(existing.v) : 0) + delta;
      stmt.sIncrBy.run(key, String(next));
      return next;
    }

    case "DEL": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'del' command");
      let deleted = 0;
      for (const rawKey of a) {
        const k = toStr(rawKey);
        const existed = Boolean(
          stmt.hasS.get(k, now) ||
            stmt.hasH.get(k, now) ||
            stmt.hasL.get(k, now) ||
            stmt.hasZ.get(k, now) ||
            stmt.hasSt.get(k, now)
        );
        stmt.sDel.run(k);
        stmt.hDelKey.run(k);
        stmt.lDelKey.run(k);
        stmt.zDelKey.run(k);
        stmt.stDelKey.run(k);
        if (existed) deleted++;
      }
      return deleted;
    }

    case "EXPIRE": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'expire' command");
      const key = toStr(a[0]);
      const secs = toFloat(a[1], "expire");
      const exp = now + Math.round(secs * 1000);
      if (secs <= 0) {
        const existed = Boolean(
          stmt.hasS.get(key, now) ||
            stmt.hasH.get(key, now) ||
            stmt.hasL.get(key, now) ||
            stmt.hasZ.get(key, now) ||
            stmt.hasSt.get(key, now)
        );
        stmt.sDel.run(key);
        stmt.hDelKey.run(key);
        stmt.lDelKey.run(key);
        stmt.zDelKey.run(key);
        stmt.stDelKey.run(key);
        return existed ? 1 : 0;
      }
      let changed = 0;
      changed += stmt.sExp.run(exp, key, now).changes;
      changed += stmt.hExp.run(exp, key, now).changes;
      changed += stmt.lExp.run(exp, key, now).changes;
      changed += stmt.zExp.run(exp, key, now).changes;
      changed += stmt.stExp.run(exp, key, now).changes;
      return changed > 0 ? 1 : 0;
    }

    // ===== Hash =====
    case "HGET": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'hget' command");
      const row = stmt.hGet.get(toStr(a[0]), toStr(a[1]), now);
      return row ? row.v : null;
    }

    case "HMGET": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'hmget' command");
      const key = toStr(a[0]);
      return a.slice(1).map((f) => {
        const row = stmt.hGet.get(key, toStr(f), now);
        return row ? row.v : null;
      });
    }

    case "HLEN": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'hlen' command");
      return stmt.hLen.get(toStr(a[0]), now).c;
    }

    case "HSETNX": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'hsetnx' command");
      const key = toStr(a[0]);
      const field = toStr(a[1]);
      const val = toStr(a[2]);
      stmt.hDelExpField.run(key, field, now);
      return stmt.hSetNx.run(key, field, val).changes;
    }

    case "HGETALL": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'hgetall' command");
      const rows = stmt.hGetAll.all(toStr(a[0]), now);
      const flat = [];
      for (const r of rows) {
        flat.push(r.f, r.v);
      }
      return flat;
    }

    case "HSET": {
      if (a.length < 3 || (a.length - 1) % 2 !== 0) {
        throw new Error("ERR wrong number of arguments for 'hset' command");
      }
      const key = toStr(a[0]);
      let added = 0;
      for (let i = 1; i < a.length; i += 2) {
        const field = toStr(a[i]);
        const val = toStr(a[i + 1]);
        stmt.hDelExpField.run(key, field, now);
        const existed = stmt.hExistsField.get(key, field);
        stmt.hSet.run(key, field, val);
        if (!existed) added++;
      }
      return added;
    }

    case "HINCRBY": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'hincrby' command");
      const key = toStr(a[0]);
      const field = toStr(a[1]);
      const delta = toInt(a[2]);
      stmt.hDelExpField.run(key, field, now);
      const existing = stmt.hGet.get(key, field, now);
      const next = (existing ? toInt(existing.v, "hash value") : 0) + delta;
      stmt.hIncrBy.run(key, field, String(next));
      return next;
    }

    case "HDEL": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'hdel' command");
      const key = toStr(a[0]);
      let removed = 0;
      stmt.hDelExpKey.run(key, now);
      for (let i = 1; i < a.length; i++) {
        removed += stmt.hDelField.run(key, toStr(a[i])).changes;
      }
      return removed;
    }

    // ===== List =====
    case "LPUSH":
    case "RPUSH": {
      if (a.length < 2) throw new Error(`ERR wrong number of arguments for '${op.toLowerCase()}' command`);
      const key = toStr(a[0]);
      stmt.lDelExp.run(key, now);
      for (let i = 1; i < a.length; i++) {
        let pos;
        if (op === "LPUSH") {
          const minRow = stmt.lMinPos.get(key);
          pos = minRow && minRow.p !== null ? minRow.p - 1 : 0;
        } else {
          const maxRow = stmt.lMaxPos.get(key);
          pos = maxRow && maxRow.p !== null ? maxRow.p + 1 : 0;
        }
        stmt.lInsert.run(key, pos, toStr(a[i]));
      }
      return stmt.lCount.get(key, now).c;
    }

    case "LLEN": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'llen' command");
      return stmt.lCount.get(toStr(a[0]), now).c;
    }

    case "LTRIM": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'ltrim' command");
      const key = toStr(a[0]);
      const start = toInt(a[1]);
      const stop = toInt(a[2]);
      stmt.lDelExp.run(key, now);
      const total = stmt.lCount.get(key, now).c;
      if (total > 0) {
        const range = normalizeRange(total, start, stop);
        if (!range) {
          stmt.lDelKey.run(key);
        } else {
          stmt.lTrimKeep.run(key, key, now, range.limit, range.offset);
        }
      }
      return "OK";
    }

    case "LRANGE": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'lrange' command");
      const key = toStr(a[0]);
      const start = toInt(a[1]);
      const stop = toInt(a[2]);
      const total = stmt.lCount.get(key, now).c;
      const range = normalizeRange(total, start, stop);
      if (!range) return [];
      return stmt.lRange.all(key, now, range.limit, range.offset).map((r) => r.v);
    }

    case "LREM": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'lrem' command");
      const key = toStr(a[0]);
      const count = toInt(a[1]);
      const val = toStr(a[2]);
      stmt.lDelExp.run(key, now);
      if (count === 0) {
        return stmt.lRemAll.run(key, val).changes;
      }
      const victims =
        count > 0
          ? stmt.lRemAsc.all(key, val, count)
          : stmt.lRemDesc.all(key, val, Math.abs(count));
      let removed = 0;
      for (const row of victims) {
        removed += stmt.lDelById.run(row.id).changes;
      }
      return removed;
    }

    // ===== Set =====
    case "SADD": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'sadd' command");
      const key = toStr(a[0]);
      let added = 0;
      for (let i = 1; i < a.length; i++) {
        const member = toStr(a[i]);
        stmt.stDelExpMember.run(key, member, now);
        added += stmt.stAdd.run(key, member).changes;
      }
      return added;
    }

    // ===== Sorted Set (ZSet) =====
    case "ZADD": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'zadd' command");
      const key = toStr(a[0]);
      let i = 1;
      let nx = false;
      let xx = false;
      let gt = false;
      let lt = false;
      let ch = false;
      while (i < a.length) {
        const flag = toStr(a[i]).toUpperCase();
        if (flag === "NX") nx = true;
        else if (flag === "XX") xx = true;
        else if (flag === "GT") gt = true;
        else if (flag === "LT") lt = true;
        else if (flag === "CH") ch = true;
        else break;
        i++;
      }
      if (nx && xx) throw new Error("ERR XX and NX options at the same time are not compatible");
      if ((a.length - i) <= 0 || (a.length - i) % 2 !== 0) {
        throw new Error("ERR syntax error");
      }
      let resultCount = 0;
      for (; i < a.length; i += 2) {
        const score = toFloat(a[i], "score");
        const member = toStr(a[i + 1]);
        stmt.zDelExpMember.run(key, member, now);
        const existing = stmt.zGetScore.get(key, member);
        if (!existing) {
          if (xx) continue;
          stmt.zInsert.run(key, member, score);
          resultCount++;
        } else {
          if (nx) continue;
          const oldScore = existing.score;
          if (gt && !(score > oldScore)) continue;
          if (lt && !(score < oldScore)) continue;
          if (score !== oldScore) {
            stmt.zUpdateScore.run(score, key, member);
            if (ch) resultCount++;
          }
        }
      }
      return resultCount;
    }

    case "ZCARD": {
      if (a.length < 1) throw new Error("ERR wrong number of arguments for 'zcard' command");
      return stmt.zCard.get(toStr(a[0]), now).c;
    }

    case "ZSCORE": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'zscore' command");
      const row = stmt.zGetScoreLive.get(toStr(a[0]), toStr(a[1]), now);
      return row ? String(row.score) : null;
    }

    case "ZREM": {
      if (a.length < 2) throw new Error("ERR wrong number of arguments for 'zrem' command");
      const key = toStr(a[0]);
      stmt.zDelExpKey.run(key, now);
      let removed = 0;
      for (let i = 1; i < a.length; i++) {
        removed += stmt.zRemMember.run(key, toStr(a[i])).changes;
      }
      return removed;
    }

    case "ZRANGE":
    case "ZREVRANGE": {
      if (a.length < 3) throw new Error(`ERR wrong number of arguments for '${op.toLowerCase()}' command`);
      const key = toStr(a[0]);
      const start = toInt(a[1]);
      const stop = toInt(a[2]);
      let withScores = false;
      for (let i = 3; i < a.length; i++) {
        const opt = toStr(a[i]).toUpperCase();
        if (opt === "WITHSCORES") withScores = true;
        else throw new Error(`ERR syntax error: unsupported option '${opt}'`);
      }
      const total = stmt.zCard.get(key, now).c;
      const range = normalizeRange(total, start, stop);
      if (!range) return [];
      const rows =
        op === "ZRANGE"
          ? stmt.zRangeAsc.all(key, now, range.limit, range.offset)
          : stmt.zRangeDesc.all(key, now, range.limit, range.offset);
      if (!withScores) return rows.map((r) => r.m);
      const flat = [];
      for (const r of rows) {
        flat.push(r.m, String(r.score));
      }
      return flat;
    }

    case "ZRANGEBYSCORE": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'zrangebyscore' command");
      const key = toStr(a[0]);
      const min = parseScoreBound(a[1]);
      const max = parseScoreBound(a[2]);
      let withScores = false;
      let limitOffset = 0;
      let limitCount = -1;

      for (let i = 3; i < a.length; i++) {
        const opt = toStr(a[i]).toUpperCase();
        if (opt === "WITHSCORES") {
          withScores = true;
        } else if (opt === "LIMIT") {
          if (i + 2 >= a.length) throw new Error("ERR syntax error");
          limitOffset = toInt(a[++i], "offset");
          limitCount = toInt(a[++i], "count");
        } else {
          throw new Error(`ERR syntax error: unsupported option '${opt}'`);
        }
      }

      const conditions = ["k = ?", "(exp IS NULL OR exp > ?)"];
      const params = [key, now];
      if (!min.unbounded) {
        conditions.push(min.inclusive ? "score >= ?" : "score > ?");
        params.push(min.value);
      } else if (!min.neg) {
        return [];
      }
      if (!max.unbounded) {
        conditions.push(max.inclusive ? "score <= ?" : "score < ?");
        params.push(max.value);
      } else if (max.neg) {
        return [];
      }

      let sql = `SELECT m, score FROM kv_z WHERE ${conditions.join(" AND ")} ORDER BY score ASC, m ASC`;
      if (limitCount >= 0) {
        sql += " LIMIT ? OFFSET ?";
        params.push(limitCount, Math.max(0, limitOffset));
      } else if (limitOffset > 0) {
        sql += " LIMIT -1 OFFSET ?";
        params.push(limitOffset);
      }

      const rows = db.prepare(sql).all(...params);
      if (!withScores) return rows.map((r) => r.m);
      const flat = [];
      for (const r of rows) {
        flat.push(r.m, String(r.score));
      }
      return flat;
    }

    case "ZREMRANGEBYSCORE": {
      if (a.length < 3) throw new Error("ERR wrong number of arguments for 'zremrangebyscore' command");
      const key = toStr(a[0]);
      const min = parseScoreBound(a[1]);
      const max = parseScoreBound(a[2]);

      const conditions = ["k = ?"];
      const params = [key];
      if (!min.unbounded) {
        conditions.push(min.inclusive ? "score >= ?" : "score > ?");
        params.push(min.value);
      } else if (!min.neg) {
        return 0;
      }
      if (!max.unbounded) {
        conditions.push(max.inclusive ? "score <= ?" : "score < ?");
        params.push(max.value);
      } else if (max.neg) {
        return 0;
      }

      const sql = `DELETE FROM kv_z WHERE ${conditions.join(" AND ")}`;
      return db.prepare(sql).run(...params).changes;
    }

    default:
      throw new Error(`ERR unknown command '${op}'`);
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on("data", (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        aborted = true;
        const err = new Error("payload too large");
        err.statusCode = 413;
        req.resume();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (aborted) return;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(JSON.parse(text));
      } catch {
        const err = new Error("invalid JSON body");
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on("error", (err) => {
      if (!aborted) reject(err);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  // Healthcheck (unauthenticated, no secret leakage)
  if (req.method === "GET" && pathname === "/health") {
    return sendJson(res, 200, { ok: true });
  }

  // Require Bearer token on all other endpoints
  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: "unauthorized" });
  }

  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "method not allowed" });
  }

  if (pathname !== "/" && pathname !== "/pipeline" && pathname !== "/multi-exec") {
    return sendJson(res, 404, { error: "not found" });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const status = err.statusCode || 400;
    return sendJson(res, status, { error: err.message }, status === 413 ? { Connection: "close" } : {});
  }

  if (!Array.isArray(body)) {
    return sendJson(res, 400, { error: "request body must be a JSON array" });
  }

  // Single command: POST /
  if (pathname === "/") {
    try {
      const result = execCommand(body);
      return sendJson(res, 200, { result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // Pipeline: POST /pipeline (independent execution per command)
  if (pathname === "/pipeline") {
    const results = body.map((cmdArr) => {
      try {
        return { result: execCommand(cmdArr) };
      } catch (err) {
        return { error: err.message };
      }
    });
    return sendJson(res, 200, results);
  }

  // Transaction: POST /multi-exec (all-or-nothing)
  if (pathname === "/multi-exec") {
    const results = [];
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const cmdArr of body) {
        results.push({ result: execCommand(cmdArr) });
      }
      db.exec("COMMIT");
      return sendJson(res, 200, results);
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback error if transaction already closed
      }
      return sendJson(res, 400, { error: err.message });
    }
  }
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(gcTimer);
  console.log(`[kv-server] ${signal} received, shutting down...`);
  server.close(() => {
    try {
      db.close();
    } catch (err) {
      console.error("[kv-server] error closing DB:", err?.message || err);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref?.();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

server.listen(PORT, HOST, () => {
  console.log(
    `[kv-server] listening on http://${HOST}:${PORT} (db=${DB_PATH}, auth=${TOKEN_HASH ? "required" : "DISABLED"})`
  );
});
