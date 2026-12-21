import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.join(__dirname, "server.mjs");
const TEST_TOKEN = "test-secret-token-deveveryday-12345";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHealth(baseUrl, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(50);
  }
  throw new Error(`Server did not become healthy at ${baseUrl}`);
}

function startServer({ port, dbPath, token, args = [], extraEnv = {} }) {
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    DB_PATH: dbPath,
    GC_INTERVAL_MS: "60000",
    ...extraEnv,
  };
  if (token !== undefined) env.API_TOKEN = token;
  else delete env.API_TOKEN;

  const child = spawn(process.execPath, [SERVER_PATH, ...args], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d) => {
    stderr += d.toString();
  });
  return { child, getStderr: () => stderr };
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

async function post(baseUrl, pathname, body, token = TEST_TOKEN) {
  const headers = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function cmd(baseUrl, ...args) {
  const { status, json } = await post(baseUrl, "/", args);
  assert.equal(status, 200, `CMD ${JSON.stringify(args)} failed (${status}): ${JSON.stringify(json)}`);
  return json.result;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vps-kv-test-"));
const dbPath = path.join(tmpDir, "kv.sqlite");
let passed = 0;

function check(name) {
  passed++;
  console.log(`PASS [${passed}]: ${name}`);
}

let srv = null;

try {
  // 1. Refuse to start without API_TOKEN in production
  {
    const port = await getFreePort();
    const { child, getStderr } = startServer({ port, dbPath, token: undefined });
    const exitCode = await new Promise((resolve) => child.once("exit", resolve));
    assert.notEqual(exitCode, 0, "Server must refuse to start without API_TOKEN");
    assert.match(getStderr(), /API_TOKEN/i);
    check("Refuses start without API_TOKEN");
  }

  // 2. Start server with auth token
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  srv = startServer({ port, dbPath, token: TEST_TOKEN, extraEnv: { MAX_BODY_BYTES: "4096" } });
  await waitForHealth(baseUrl);

  // 3. Healthcheck (no auth, no secret leak)
  {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.deepEqual(json, { ok: true });
    assert.ok(!JSON.stringify(json).includes(TEST_TOKEN));
    check("GET /health returns { ok: true } without auth or secrets");
  }

  // 4. Auth rejection
  {
    const noAuth = await post(baseUrl, "/", ["PING"], null);
    assert.equal(noAuth.status, 401);
    const badAuth = await post(baseUrl, "/", ["PING"], "wrong-token");
    assert.equal(badAuth.status, 401);
    const shortAuth = await post(baseUrl, "/", ["PING"], "x");
    assert.equal(shortAuth.status, 401);
    check("Auth rejects missing and invalid tokens with 401");
  }

  // 5. Body size limit
  {
    const big = JSON.stringify(["SET", "big", "a".repeat(5000)]);
    const res = await post(baseUrl, "/", big);
    assert.equal(res.status, 413);
    check("Rejects oversized payload with 413");
  }

  // 6. PING
  assert.equal(await cmd(baseUrl, "PING"), "PONG");
  assert.equal(await cmd(baseUrl, "PING", "hello"), "hello");
  check("PING");

  // 7. Strings: SET (EX/PX/NX/XX), GET, MGET, INCR, DECR, INCRBY, DEL, EXPIRE
  assert.equal(await cmd(baseUrl, "SET", "k1", "v1"), "OK");
  assert.equal(await cmd(baseUrl, "GET", "k1"), "v1");
  assert.equal(await cmd(baseUrl, "GET", "missing"), null);
  assert.equal(await cmd(baseUrl, "SET", "k1", "v2", "NX"), null);
  assert.equal(await cmd(baseUrl, "GET", "k1"), "v1");
  assert.equal(await cmd(baseUrl, "SET", "k1", "v2", "XX"), "OK");
  assert.equal(await cmd(baseUrl, "GET", "k1"), "v2");
  assert.equal(await cmd(baseUrl, "SET", "k_missing", "v", "XX"), null);
  assert.deepEqual(await cmd(baseUrl, "MGET", "k1", "missing", "k_missing"), ["v2", null, null]);
  assert.equal(await cmd(baseUrl, "INCR", "counter"), 1);
  assert.equal(await cmd(baseUrl, "INCRBY", "counter", 9), 10);
  assert.equal(await cmd(baseUrl, "DECR", "counter"), 9);
  assert.equal(await cmd(baseUrl, "DEL", "k1", "missing"), 1);
  assert.equal(await cmd(baseUrl, "GET", "k1"), null);
  assert.equal(await cmd(baseUrl, "SET", "ttl_px", "temp", "PX", 120), "OK");
  assert.equal(await cmd(baseUrl, "GET", "ttl_px"), "temp");
  assert.equal(await cmd(baseUrl, "SET", "ttl_ex", "temp2", "EX", 10), "OK");
  assert.equal(await cmd(baseUrl, "EXPIRE", "ttl_ex", 0), 1);
  assert.equal(await cmd(baseUrl, "GET", "ttl_ex"), null);
  assert.equal(await cmd(baseUrl, "EXPIRE", "nonexistent", 10), 0);
  await sleep(160);
  assert.equal(await cmd(baseUrl, "GET", "ttl_px"), null);
  check("Strings (SET/GET/MGET/INCR/DECR/INCRBY/DEL/EXPIRE + TTL)");

  // 8. Hashes: HSET, HSETNX, HGET, HMGET, HLEN, HGETALL, HINCRBY, HDEL
  assert.equal(await cmd(baseUrl, "HSET", "h1", "b", "2", "a", "1"), 2);
  assert.equal(await cmd(baseUrl, "HSET", "h1", "a", "10"), 0);
  assert.equal(await cmd(baseUrl, "HSETNX", "h1", "a", "99"), 0);
  assert.equal(await cmd(baseUrl, "HSETNX", "h1", "c", "3"), 1);
  assert.equal(await cmd(baseUrl, "HLEN", "h1"), 3);
  assert.equal(await cmd(baseUrl, "HGET", "h1", "a"), "10");
  assert.equal(await cmd(baseUrl, "HGET", "h1", "none"), null);
  assert.deepEqual(await cmd(baseUrl, "HMGET", "h1", "c", "missing", "a"), ["3", null, "10"]);
  assert.equal(await cmd(baseUrl, "HDEL", "h1", "c"), 1);
  assert.deepEqual(await cmd(baseUrl, "HGETALL", "h1"), ["a", "10", "b", "2"]);
  assert.equal(await cmd(baseUrl, "HINCRBY", "h1", "b", 5), 7);
  assert.equal(await cmd(baseUrl, "HDEL", "h1", "a", "missing"), 1);
  assert.deepEqual(await cmd(baseUrl, "HGETALL", "h1"), ["b", "7"]);
  check("Hashes (HSET/HSETNX/HGET/HMGET/HLEN/HGETALL/HINCRBY/HDEL)");

  // 9. Lists: LPUSH, RPUSH, LLEN, LRANGE (incl. negative indices), LREM, LTRIM
  assert.equal(await cmd(baseUrl, "RPUSH", "l1", "a", "b", "a"), 3);
  assert.equal(await cmd(baseUrl, "LPUSH", "l1", "z"), 4);
  assert.equal(await cmd(baseUrl, "LLEN", "l1"), 4);
  assert.deepEqual(await cmd(baseUrl, "LRANGE", "l1", 0, -1), ["z", "a", "b", "a"]);
  assert.deepEqual(await cmd(baseUrl, "LRANGE", "l1", -2, -1), ["b", "a"]);
  assert.equal(await cmd(baseUrl, "LREM", "l1", 1, "a"), 1);
  assert.deepEqual(await cmd(baseUrl, "LRANGE", "l1", 0, -1), ["z", "b", "a"]);
  assert.equal(await cmd(baseUrl, "LREM", "l1", 0, "z"), 1);
  assert.deepEqual(await cmd(baseUrl, "LRANGE", "l1", 0, -1), ["b", "a"]);
  assert.equal(await cmd(baseUrl, "RPUSH", "l_trim", "1", "2", "3", "4"), 4);
  assert.equal(await cmd(baseUrl, "LTRIM", "l_trim", 1, -2), "OK");
  assert.deepEqual(await cmd(baseUrl, "LRANGE", "l_trim", 0, -1), ["2", "3"]);
  assert.equal(await cmd(baseUrl, "LTRIM", "l_trim", 5, 10), "OK");
  assert.equal(await cmd(baseUrl, "LLEN", "l_trim"), 0);
  check("Lists (LPUSH/RPUSH/LLEN/LRANGE/LREM/LTRIM)");

  // 10. Set: SADD
  assert.equal(await cmd(baseUrl, "SADD", "s1", "u1", "u2", "u1"), 2);
  assert.equal(await cmd(baseUrl, "SADD", "s1", "u2"), 0);
  assert.equal(await cmd(baseUrl, "DEL", "s1"), 1);
  check("Set (SADD)");

  // 11. ZSet: ZADD, ZCARD, ZSCORE, ZRANGE, ZREVRANGE, ZRANGEBYSCORE, ZREM, ZREMRANGEBYSCORE
  assert.equal(await cmd(baseUrl, "ZADD", "z1", 10, "m1", 20, "m2", 30, "m3"), 3);
  assert.equal(await cmd(baseUrl, "ZADD", "z1", "NX", 99, "m1"), 0);
  assert.equal(await cmd(baseUrl, "ZADD", "z1", "CH", 25, "m2"), 1);
  assert.equal(await cmd(baseUrl, "ZCARD", "z1"), 3);
  assert.equal(await cmd(baseUrl, "ZSCORE", "z1", "m2"), "25");
  assert.equal(await cmd(baseUrl, "ZSCORE", "z1", "missing"), null);
  assert.deepEqual(await cmd(baseUrl, "ZRANGE", "z1", 0, -1), ["m1", "m2", "m3"]);
  assert.deepEqual(await cmd(baseUrl, "ZRANGE", "z1", -1, -1, "WITHSCORES"), ["m3", "30"]);
  assert.deepEqual(await cmd(baseUrl, "ZREVRANGE", "z1", 0, 1, "WITHSCORES"), ["m3", "30", "m2", "25"]);
  assert.deepEqual(await cmd(baseUrl, "ZRANGEBYSCORE", "z1", 15, "+inf"), ["m2", "m3"]);
  assert.deepEqual(await cmd(baseUrl, "ZRANGEBYSCORE", "z1", "-inf", "+inf", "LIMIT", 1, 1), ["m2"]);
  assert.equal(await cmd(baseUrl, "ZREM", "z1", "m1", "missing"), 1);
  assert.equal(await cmd(baseUrl, "ZREMRANGEBYSCORE", "z1", "-inf", 25), 1);
  assert.deepEqual(await cmd(baseUrl, "ZRANGE", "z1", 0, -1), ["m3"]);
  check("ZSet (ZADD/ZCARD/ZSCORE/ZRANGE/ZREVRANGE/ZRANGEBYSCORE/ZREM/ZREMRANGEBYSCORE)");

  // 12. Pipeline (partial error does not abort other commands)
  {
    const { status, json } = await post(baseUrl, "/pipeline", [
      ["SET", "pipe1", "ok"],
      ["UNKNOWN_CMD", "x"],
      ["GET", "pipe1"],
    ]);
    assert.equal(status, 200);
    assert.equal(json.length, 3);
    assert.equal(json[0].result, "OK");
    assert.ok(json[1].error);
    assert.equal(json[2].result, "ok");
    check("POST /pipeline executes commands independently");
  }

  // 13. Multi-exec commit & rollback
  {
    const okTx = await post(baseUrl, "/multi-exec", [
      ["SET", "tx_ok", "1"],
      ["INCR", "tx_ok"],
    ]);
    assert.equal(okTx.status, 200);
    assert.equal(okTx.json[1].result, 2);
    assert.equal(await cmd(baseUrl, "GET", "tx_ok"), "2");

    const badTx = await post(baseUrl, "/multi-exec", [
      ["SET", "tx_rollback", "should_not_exist"],
      ["UNKNOWN_CMD", "boom"],
    ]);
    assert.equal(badTx.status, 400);
    assert.ok(badTx.json.error);
    assert.equal(await cmd(baseUrl, "GET", "tx_rollback"), null);
    check("POST /multi-exec commits atomically and rolls back on error");
  }

  // 14. Persistence across restart
  await stopServer(srv.child);
  const port2 = await getFreePort();
  const baseUrl2 = `http://127.0.0.1:${port2}`;
  srv = startServer({ port: port2, dbPath, token: TEST_TOKEN });
  await waitForHealth(baseUrl2);
  assert.equal(await cmd(baseUrl2, "GET", "tx_ok"), "2");
  assert.equal(await cmd(baseUrl2, "HGET", "h1", "b"), "7");
  assert.deepEqual(await cmd(baseUrl2, "LRANGE", "l1", 0, -1), ["b", "a"]);
  assert.deepEqual(await cmd(baseUrl2, "ZRANGE", "z1", 0, -1), ["m3"]);
  await stopServer(srv.child);
  check("Persistence across restart");

  console.log(`\nALL ${passed} TEST GROUPS PASSED (Node ${process.version})`);
} finally {
  if (srv?.child) await stopServer(srv.child);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
