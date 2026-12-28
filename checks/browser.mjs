import { checkHokm } from "./hokm.mjs";
import { checkLudo } from "./ludo.mjs";
import { createRequire } from "node:module";
import { checkChess } from "./chess.mjs";
import { checkBackgammon } from "./backgammon.mjs";
import { checkRooms } from "./rooms.mjs";
import { checkLayout } from "./layout.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHmac } from "node:crypto";
import { level, total } from "../public/game.js";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_CORE || "playwright-core",
);
const cwd = mkdtempSync(join(tmpdir(), "arcade-browser-"));
const child = spawn(process.execPath, [resolve("server.js")], {
  cwd,
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "0",
    BOT_TOKEN: "fixture",
    APP_URL: "",
  },
});
let browser;
try {
  let log = "";
  for await (const data of child.stdout) {
    log += data;
    if (log.includes("Pocket Arcade")) break;
  }
  const url = log.match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  if (process.env.LAYOUT_PREVIEW)
    await checkLayout(browser, url, process.env.LAYOUT_PREVIEW);
  await checkHokm(browser, url);
  await checkRooms(browser, url, join(cwd, "arcade.sqlite"));
  await checkBackgammon(browser, url);
  await checkChess(browser, url);
  await checkLudo(browser, url);
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/favicon.ico"))
      errors.push([r.url(), r.status()]);
  });
  const capture = async (name) => {
    if (process.env.UI_PREVIEW) {
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({
        path: process.env.UI_PREVIEW + "/" + name + ".png",
        animations: "disabled",
        fullPage: true,
      });
    }
  };
  const at = (k) => p.locator('[data-action="' + k + '"]').last();
  const click = (k) => at(k).click();
  const wait = (k) => at(k).waitFor();
  await p.goto(url);
  await capture("arcade");
  await click("levels");
  await capture("levels");
  await p.waitForSelector(".cat-walk");
  assert.ok(await at("level-2").isDisabled());
  await click("back");
  await click("play-cats");
  await capture("cats");
  await click("album");
  await capture("album");
  await click("close");
  await click("daily");
  await capture("daily");
  await click("claim");
  await capture("reward");
  await click("close");
  await click("daily");
  await p.waitForSelector("time");
  await click("close");
  await click("shop");
  await capture("shop");
  await click("offer-sky");
  assert.ok(await at("equip-sky").isDisabled());
  await click("close");
  await click("offer-mint");
  await click("equip-mint");
  await click("close");
  await click("level-1");
  await p.waitForSelector(".scene.mint");
  await capture("kittens");
  await click("settings");
  await capture("settings");
  for (const key of ["music", "sound", "haptics"]) await click(key);
  await p.selectOption("select", "fa");
  await click("close");
  await click("extra");
  await click("organize");
  await click("tap-1");
  await p.waitForSelector(".picking", { state: "detached" });
  await p.reload();
  await click("play-cats");
  assert.match(await at("level-1").innerText(), /ادامه/);
  await click("level-1");
  assert.equal(await p.locator(".shelf").count(), 6);
  await click("settings");
  await click("hint");
  await p.waitForSelector(".guide");
  await click("undo");
  await click("undo");
  await click("settings");
  await click("restart");
  for (const [i, j] of level(1).solution) {
    await click("tap-" + i);
    assert.ok(
      await at("tap-" + j).evaluate((el) => el.classList.contains("target")),
      "Expected move " + i + " to " + j,
    );
    await click("tap-" + j);
    await p.waitForSelector(".scene.moving", { state: "detached" });
  }
  await wait("level-2");
  await p.waitForSelector(".cat-box");
  await capture("victory");
  await click("level-2");
  await click("back");
  await click("home");
  assert.equal(await p.locator("progress").getAttribute("value"), "1");
  console.log(
    "Guest, animations, resume, tools, hints, RTL, shop, daily passed",
  );
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: 713 }),
  });
  const key = createHmac("sha256", "WebAppData").update("fixture").digest();
  params.set(
    "hash",
    createHmac("sha256", key)
      .update([...params].map((x) => x.join("=")).join("\n"))
      .digest("hex"),
  );
  await p.route("https://telegram.org/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body:
        "window.Telegram={WebApp:{initData:" +
        JSON.stringify(String(params)) +
        ",initDataUnsafe:{user:{id:713}},ready(){},expand(){},BackButton:{show(){},hide(){},onClick(f){window.goBack=f}}}}",
    }),
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 320, height: 568 });
  await p.goto(url + "/?test=1#tgWebAppData=fixture");
  await click("play-cats");
  await click("level-1");
  for (let n = 1; n <= total; n++) {
    await p.waitForSelector(".board");
    if (n === 3) {
      assert.equal(await p.locator(".parcel").count(), 1);
      await click("tap-0");
      await click("tap-12");
      assert.equal(await at("tap-12").locator(".actor").count(), 1);
      assert.equal(await at("tap-0").locator(".actor").count(), 3);
      await click("undo");
      assert.equal(await at("tap-12").locator(".actor").count(), 0);
    }
    await p.evaluate(async (moves) => {
      for (const pair of moves)
        for (const i of pair) {
          document.querySelector('[data-action="tap-' + i + '"]').click();
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
    }, level(n).solution);
    await p.waitForSelector(".win");
    if (n === 5) {
      await p.evaluate(() => window.goBack());
      await click("bank");
      await capture("bank");
      await click("collect");
      await p.waitForSelector(".reward");
      await click("close");
    }
    if (n < total) await click("level-" + (n + 1));
  }
  await p.reload();
  await wait("levels");
  assert.equal(await p.locator("progress").getAttribute("value"), "40");
  await click("play-cats");
  await click("shop");
  await click("offer-ocean");
  await click("equip-ocean");
  await p.waitForSelector('.product[data-action="equip-ocean"]:disabled');
  await click("close");
  await click("daily");
  await click("claim");
  await p.waitForSelector(".reward");
  await click("close");
  await click("levels");
  assert.equal(await p.locator(".grid button:disabled").count(), 0);
  const hostParams = new URLSearchParams({
    auth_date: params.get("auth_date"),
    user: JSON.stringify({ id: 714 }),
  });
  hostParams.set(
    "hash",
    createHmac("sha256", key)
      .update([...hostParams].map((x) => x.join("=")).join("\n"))
      .digest("hex"),
  );
  const hostChess = async (action, extra = {}) =>
    (
      await fetch(url + "/api/chess", {
        method: "POST",
        body: JSON.stringify({ auth: String(hostParams), action, ...extra }),
      })
    ).json();
  const { outgoing } = await hostChess("makeLink");
  await p.goto(
    url +
      "/?tgWebAppStartParam=chess_" +
      outgoing.token +
      "#tgWebAppData=fixture",
  );
  await p.click('[data-chess^="acceptInvite-"]');
  await p.waitForSelector('[data-chess="ready"]');
  const g = (await hostChess("status")).game;
  await hostChess("ready", { game: g.id, version: g.version });
  await p.click('[data-chess="ready"]');
  await p.waitForSelector(".ch-grid");
  assert.equal((await hostChess("status")).game.friendly, true);
  console.log("Telegram launch parameter and signed friendly match passed");
  assert.deepEqual(errors, []);
  console.log(
    "Signed test user, all 40 levels, bank, avatar, daily, reload passed",
  );
} finally {
  await browser?.close();
  if (child.exitCode === null) {
    const stopped = once(child, "close");
    child.kill();
    await stopped;
  }
  rmSync(cwd, { recursive: true, force: true });
}
