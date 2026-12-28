import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createHmac } from "node:crypto";
import { level } from "./public/game.js";
test("signed player progress", { timeout: 10000 }, async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "arcade-test-"));
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL("./server.js", import.meta.url))],
    {
      cwd,
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        BOT_TOKEN: "fixture",
        APP_URL: "",
      },
    },
  );
  t.after(async () => {
    if (child.exitCode === null) {
      const closed = once(child, "close");
      child.kill();
      await closed;
    }
    rmSync(cwd, { recursive: true, force: true });
  });
  let line = "";
  for await (const chunk of child.stdout) {
    line += chunk;
    if (line.includes("Pocket Arcade")) break;
  }
  let url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const data = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: 483 }),
  });
  const key = createHmac("sha256", "WebAppData").update("fixture").digest();
  data.set(
    "hash",
    createHmac("sha256", key)
      .update([...data].map((p) => p.join("=")).join("\n"))
      .digest("hex"),
  );
  const post = (body) =>
    fetch(url + "/api", {
      method: "POST",
      body: JSON.stringify({ auth: String(data), ...body }),
    });
  assert.equal((await post({ auth: "" })).status, 401);
  assert.equal((await post({ stage: 2, lang: "fa", moves: [] })).status, 422);
  assert.equal((await (await post({})).json()).lang, "en");
  assert.equal(
    (await post({ stage: 2, moves: level(2).solution })).status,
    422,
  );
  assert.equal((await post({ stage: 1, moves: [[0, 3]] })).status, 422);
  assert.equal(
    (await post({ lang: "fa", stage: 1, moves: level(1).solution })).status,
    200,
  );
  const user = await (await post({})).json();
  assert.equal(user.lang, "fa");
  assert.equal(user.completed, 1);
  assert.equal(user.wallet.coins, 300);
  const call = async (body) => (await (await post(body)).json()).wallet;
  assert.equal((await call({ stage: 1, moves: level(1).solution })).coins, 300);
  assert.equal((await call({ action: "claim" })).coins, 350);
  assert.equal((await call({ action: "claim" })).coins, 350);
  assert.equal((await call({ action: "equip", item: "sky" })).coins, 100);
  assert.equal((await call({ action: "equip", item: "mint" })).theme, "sky");
  assert.equal((await call({ action: "win" })).coins, 100);
  const chess = (body) =>
    fetch(url + "/api/chess", {
      method: "POST",
      body: JSON.stringify({ action: "status", auth: String(data), ...body }),
    });
  assert.equal((await chess({ auth: "" })).status, 401);
  assert.equal(
    (await chess({ auth: "invalid", guest: "a".repeat(64) })).status,
    401,
  );
  assert.equal((await (await chess({ action: "join" })).json()).key, "queue");
  const guest = await (
    await chess({ action: "join", auth: "", guest: "a".repeat(64) })
  ).json();
  assert.equal(guest.key, "queue");
  const signed = await (await chess({ action: "cancel" })).json();
  assert.equal(signed.elo, 1200);
  assert.equal(signed.key, "lobby");
});
