import assert from "node:assert/strict";
import { startLudo } from "../public/ludo.js";
import { join } from "node:path";
import { createHmac } from "node:crypto";

export async function checkLudo(browser, url) {
  const pages = [],
    errors = [],
    dir = process.env.LUDO_PREVIEW;
  async function create(lang, link = url, captureHome = false) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    pages.push(p);
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript((lang) => {
      if (!localStorage.arcade)
        localStorage.arcade = JSON.stringify({ lang, completed: 0 });
    }, lang);
    await p.goto(link);
    if (link === url) {
      await p.waitForSelector(".game-list");
      if (captureHome) await shot(p, "home", [320, 390, 1366]);
      await p.tap("[data-action=play-ludo]");
      await button(p, "join").waitFor();
    }
    return p;
  }
  const button = (p, k) => p.locator('[data-ld="' + k + '"]').last();
  const tap = (p, k) => button(p, k).tap();
  async function checkView(p, color) {
    const board = p.locator(".ld-board");
    // A bot move can replace the board between two Playwright calls.
    // Measure both rectangles from the same rendered turn.
    const { frame, base } = await board.evaluate((el, color) => ({
      frame: el.getBoundingClientRect().toJSON(),
      base: el.querySelector(".ld-base.ld-c" + color).getBoundingClientRect().toJSON(),
    }), color);
    assert.ok(frame.width > 0 && base.width > 0);
    assert.ok(base.x + base.width < frame.x + frame.width / 2);
    assert.ok(base.y > frame.y + frame.height / 2);
    assert.equal(
      await p.locator(".ld-moves, [data-ld^='move:']:not(.ld-piece)").count(),
      0,
    );
    assert.ok(
      (await board.locator(".ld-piece").allTextContents()).every(
        (text) => !text,
      ),
    );
    const badges = await p.evaluate(() =>
      Array.from(document.querySelectorAll(".ld-row .ld-player"), (el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const c = [...el.classList].find((name) => /^ld-c\d$/.test(name));
        const base = document
          .querySelector(".ld-base." + c)
          .getBoundingClientRect();
        const board = document
          .querySelector(".ld-board")
          .getBoundingClientRect();
        return (
          x + width / 2 < board.x + board.width / 2 ===
            base.x < board.x + board.width / 2 &&
          y + height / 2 < board.y + board.height / 2 ===
            base.y < board.y + board.height / 2
        );
      }),
    );
    assert.ok(badges.length >= 2 && badges.every(Boolean));
  }
  async function telegram(id, token) {
    const p = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    pages.push(p);
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    const params = new URLSearchParams({
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id }),
    });
    if (token) params.set("start_param", "ludo_" + token);
    const key = createHmac("sha256", "WebAppData").update("fixture").digest();
    params.set(
      "hash",
      createHmac("sha256", key)
        .update(
          [...params]
            .map((x) => x.join("="))
            .sort()
            .join("\n"),
        )
        .digest("hex"),
    );
    await p.route("https://telegram.org/**", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `window.Telegram={WebApp:{initData:${JSON.stringify(String(params))},initDataUnsafe:{user:{id:${id}}},ready(){},expand(){},BackButton:{show(){},hide(){},onClick(f){window.goBack=f}}}}`,
      }),
    );
    await p.goto(url + "/#tgWebAppData=fixture");
    return p;
  }
  async function shot(p, name, widths = [320, 390]) {
    const lang = await p.getAttribute("html", "lang");
    for (const width of widths) {
      await p.setViewportSize({
        width,
        height: width === 320 ? 568 : width === 390 ? 844 : 920,
      });
      await p.evaluate(() => document.fonts.ready);
      const bad = await p.evaluate(() => {
        const out = [];
        if (document.documentElement.scrollWidth > innerWidth)
          out.push("page width");
        if (
          document.querySelector(".ld-board") &&
          document.documentElement.scrollHeight > innerHeight + 1
        )
          out.push("board height");
        for (const el of document.querySelectorAll(
          ".view-ludo button:not(.ld-piece),.ld-player,.ld-panel",
        )) {
          if (el.scrollWidth > el.clientWidth + 3) out.push(el.textContent);
        }
        return out;
      });
      if (bad.length) errors.push({ name, lang, width, bad });
      if (dir)
        await p.screenshot({
          path: join(dir, name + "-" + lang + "-" + width + ".png"),
          animations: "disabled",
          fullPage: true,
        });
    }
  }
  try {
    for (const lang of ["fa", "en"]) {
      const p = await create(lang, url, true);
      await p.waitForSelector("[data-ld=join]:enabled");
      await shot(p, "setup", [320, 390, 1366]);
      await tap(p, "style:teams");
      await shot(p, "team-setup", [320, 390, 1366]);
      await tap(p, "size:2");
      assert.equal(await button(p, "style:teams").count(), 0);
      await tap(p, "size:4");
      assert.equal(
        await button(p, "style:solo").getAttribute("aria-pressed"),
        "true",
      );
      await button(p, "create")
        .locator("span")
        .evaluate((el) => (el.textContent += " · " + el.textContent));
      await shot(p, "long");
      await tap(p, "help");
      await shot(p, "help");
      await tap(p, "back");
      await tap(p, "mode:advanced");
      await tap(p, "local");
      await shot(p, "board", [320, 390, 1366]);
      await checkView(p, 0);
      assert.equal(await p.locator(".ld-piece").count(), 16);
      await tap(p, "roll");
      await tap(p, "back");
      await shot(p, "confirm");
      await tap(p, "leave");
      await tap(p, "resume");
      await tap(p, "back");
      await tap(p, "leave");
      const board = startLudo(4, "advanced");
      board.die = 3;
      board.pieces = [
        [5, 19, 45, 51],
        [8, 14, 28, 47],
        [0, 2, 6, 56],
        [17, 33, 56, -1],
      ];
      const fixture = async (b) => {
        await tap(p, "back");
        await p.waitForSelector(".game-list");
        await p.evaluate(
          (board) =>
            localStorage.setItem(
              "ludo:v1:guest",
              JSON.stringify({
                n: board.n,
                mode: board.mode,
                teams: board.teams,
                local: true,
                seat: -1,
                bots: false,
                board,
              }),
            ),
          b,
        );
        await p.tap("[data-action=play-ludo]");
        await tap(p, "resume");
      };
      await fixture(board);
      await shot(p, "moves", [320, 390, 1366]);
      await checkView(p, 0);
      await tap(p, "boost");
      await p.locator('button[data-token="0-0"]').tap();
      await checkView(p, 1);
      assert.equal(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board
              .pieces[0][0],
        ),
        10,
      );
      await tap(p, "back");
      await tap(p, "leave");
      const start = startLudo(4, lang === "fa" ? "advanced" : "classic");
      await fixture(start);
      const fixedRoll = async (die) => {
        await p.evaluate((die) => {
          const random = Math.random;
          Math.random = () => (die - 0.5) / 6;
          try {
            document.querySelector('[data-ld="roll"]').click();
          } finally {
            Math.random = random;
          }
        }, die);
      };
      await fixedRoll(6);
      await p.waitForSelector('[data-token="0-0"]:not(.yard)');
      for (let i = 1; i < 4; i++) {
        await fixedRoll(6);
        assert.ok(await p.locator("button.ld-piece:not(.yard)").count());
        await p.locator("button.ld-piece.yard").first().tap();
      }
      assert.equal(await p.locator(".ld-piece.shared").count(), 4);
      await shot(p, "stack", [320, 390, 1366]);
      await fixedRoll(3);
      await p.waitForFunction(
        () =>
          JSON.parse(localStorage.getItem("ludo:v1:guest")).board.turn === 1,
      );
      assert.deepEqual(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board.pieces[0],
        ),
        [3, 0, 0, 0],
      );
      await tap(p, "back");
      await tap(p, "leave");
      const single = startLudo(2, "advanced");
      single.pieces[0][0] = 5;
      await fixture(single);
      await fixedRoll(2);
      await tap(p, "boost");
      assert.equal(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board
              .pieces[0][0],
        ),
        9,
      );
      await tap(p, "back");
      await tap(p, "leave");
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.setViewportSize({ width: 320, height: 568 });
      const pair = startLudo(2);
      pair.die = 2;
      pair.pieces[0] = [5, 6, -1, -1];
      await fixture(pair);
      await checkView(p, 0);
      // Start on the second piece and drift toward its neighbour. A swipe
      // cancels, but small finger movement should still play the initial piece.
      const session = await p.context().newCDPSession(p);
      const box = await p.locator('button[data-token="0-1"]').boundingBox();
      const touch = (type, dy = 0) =>
        session.send("Input.dispatchTouchEvent", {
          type,
          touchPoints:
            type === "touchEnd"
              ? []
              : [{ x: box.x + box.width / 2, y: box.y + box.height / 2 + dy }],
        });
      await touch("touchStart");
      await touch("touchMove", 40);
      await touch("touchEnd");
      assert.equal(await p.locator("button.ld-piece").count(), 2);
      await touch("touchStart");
      await touch("touchMove", 18);
      await touch("touchEnd");
      await session.detach();
      await p.waitForFunction(
        () => document.querySelector(".ld-frame").getAnimations().length > 0,
      );
      await p.waitForSelector('.ld-table[aria-busy="true"]', {
        state: "detached",
      });
      await checkView(p, 2);
      assert.deepEqual(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board.pieces[0],
        ),
        [5, 8, -1, -1],
      );
      await tap(p, "back");
      await tap(p, "leave");
      const shared = startLudo(3, "advanced");
      shared.turn = 2;
      shared.die = 6;
      shared.pieces[0][0] = 34;
      shared.pieces[1][0] = 21;
      shared.pieces[2][0] = 8;
      await fixture(shared);
      await p.locator('button[data-token="2-3"]').tap();
      await p.waitForSelector('.ld-table[aria-busy="true"]', {
        state: "detached",
      });
      await checkView(p, 2);
      assert.equal(await p.locator(".ld-piece.shared").count(), 3);
      await tap(p, "back");
      await tap(p, "leave");
      shared.pieces[2] = [8, 12, -1, -1];
      shared.die = 2;
      await fixture(shared);
      // Any part of this shared star should resolve to the local piece.
      const visitor = await p.locator('[data-token="0-0"]').boundingBox();
      await p.touchscreen.tap(
        visitor.x + visitor.width / 2,
        visitor.y + visitor.height / 2,
      );
      assert.deepEqual(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board.pieces[2],
        ),
        [10, 12, -1, -1],
      );
      await tap(p, "back");
      await tap(p, "leave");
      board.pieces[1][0] = 42;
      board.pieces[0][0] = 0;
      await fixture(board);
      await tap(p, "move:0");
      await p.waitForFunction(
        () =>
          document.querySelector('[data-token="1-0"]')?.getAnimations().length >
          0,
      );
      await p.waitForFunction(
        () =>
          !document.querySelector('[data-token="1-0"]')?.getAnimations().length,
      );
      await p.waitForSelector('.ld-table[aria-busy="true"]', {
        state: "detached",
      });
      await checkView(p, 0);
      assert.equal(
        await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("ludo:v1:guest")).board
              .pieces[1][0],
        ),
        -1,
      );
      await tap(p, "roll");
      await p.waitForFunction(
        () => document.querySelector(".ld-die").getAnimations().length > 0,
      );
      await tap(p, "back");
      await tap(p, "leave");
      board.pieces[0] = [53, 56, 56, 56];
      await fixture(board);
      await p.waitForSelector(".ld-results");
      await p.waitForSelector(".ld-confetti");
      await p.emulateMedia({ reducedMotion: "reduce" });
      await shot(p, "win");
      await tap(p, "leave");
      await tap(p, "style:teams");
      await tap(p, "local");
      assert.equal(await p.locator(".ld-player em").count(), 4);
      await tap(p, "back");
      await tap(p, "leave");
      const team = startLudo(4, "advanced", true);
      team.pieces[0] = [2, 11, 7, -1];
      team.pieces[2] = [30, -1, -1, -1];
      team.die = 2;
      await fixture(team);
      assert.equal(await button(p, "move:1").count(), 0);
      await tap(p, "move:0");
      await checkView(p, 1);
      assert.equal(await p.locator(".ld-protected").count(), 1);
      await shot(p, "team-live", [320, 390, 1366]);
      await tap(p, "back");
      await tap(p, "leave");
      team.pieces[0] = [56, 56, 56, 56];
      team.pieces[2] = [54, 56, 56, 56];
      team.turn = 2;
      await fixture(team);
      await p.waitForSelector(".ld-results");
      assert.equal(await p.locator(".ld-results .active").count(), 2);
      await shot(p, "team-win");
      await tap(p, "again");
      assert.equal(await p.locator(".ld-player em").count(), 4);
      await tap(p, "back");
      await tap(p, "leave");
      await tap(p, "size:3");
      assert.equal(await button(p, "style:teams").count(), 0);
      await tap(p, "bots");
      await tap(p, "replace");
      assert.equal(await p.locator(".ld-piece").count(), 12);
      await checkView(p, 0);
      await tap(p, "back");
      await tap(p, "leave");
      await tap(p, "join");
      await p.waitForSelector(".ld-radar");
      await shot(p, "queue");
      await tap(p, "leave");
      await tap(p, "size:4");
      await tap(p, "style:teams");
      await tap(p, "create");
      await p.waitForSelector(".ld-seats");
      await shot(p, "room");
      const link = await p.inputValue(".view-ludo input");
      const friend = await create(lang, link);
      await button(friend, "accept").waitFor();
      await shot(friend, "invite");
      await tap(friend, "accept");
      await friend.waitForSelector(".ld-seats");
      await tap(p, "fill");
      await Promise.all([p, friend].map((x) => x.waitForSelector(".ld-board")));
      await shot(friend, "live");
      await checkView(friend, 2);
      assert.equal(await friend.locator(".ld-player em").count(), 4);
      await tap(friend, "back");
      await tap(friend, "leave");
      await tap(p, "back");
      await tap(p, "leave");
      await button(p, "resume").waitFor();
      await p.waitForFunction(() => navigator.serviceWorker.controller);
      await p.context().setOffline(true);
      await p.reload();
      await tap(p, "resume");
      await tap(p, "roll");
      await p.waitForSelector(".ld-board");
      assert.equal(await p.getAttribute("html", "lang"), lang);
      await shot(p, "offline");
      await checkView(p, 0);
      await p.close();
      await friend.close();
    }
    const host = await telegram(87120);
    await host.tap("[data-action=play-ludo]");
    await tap(host, "size:2");
    await tap(host, "create");
    const link = await host.inputValue(".view-ludo input");
    const guest = await telegram(87121, new URL(link).hash.split("=")[1]);
    await tap(guest, "accept");
    await Promise.all([host, guest].map((p) => p.waitForSelector(".ld-board")));
    assert.equal(await host.locator(".ld-piece").count(), 8);
    await checkView(host, 0);
    await checkView(guest, 2);
    await host.reload();
    await host.tap(".room-notices [data-action=play-ludo]");
    await host.waitForSelector(".ld-board");
    await checkView(host, 0);
    for (const p of [host, guest]) {
      await p.evaluate(() => window.goBack());
      await tap(p, "leave");
      await button(p, "create").waitFor();
    }
    const group = await Promise.all(
      ["en", "fa", "en", "fa"].map((l) => create(l)),
    );
    for (const p of group) {
      await tap(p, "style:teams");
      await tap(p, "join");
    }
    for (const p of group) await p.waitForSelector(".ld-board");
    for (const [seat, p] of group.entries()) {
      await checkView(p, seat);
      assert.equal(await p.locator(".ld-player em").count(), 4);
    }
    const turn = await Promise.all(
      group.map((p) => button(p, "roll").isEnabled()),
    );
    assert.equal(turn.filter(Boolean).length, 1);
    await tap(group[turn.indexOf(true)], "roll");
    for (const p of group) await p.waitForSelector(".ld-status .sr-only");
    const dice = await Promise.all(
      group.map((p) => p.locator(".ld-die span:first-child i").count()),
    );
    assert.equal(new Set(dice).size, 1);
    for (const [seat, p] of group.entries()) await checkView(p, seat);
    for (const p of group) {
      await tap(p, "back");
      await tap(p, "leave");
      await button(p, "create").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      "Ludo bilingual touch, local saves, boost, results, private rooms and four-player queue passed",
    );
  } finally {
    for (const p of pages) if (!p.isClosed()) await p.close();
  }
}
