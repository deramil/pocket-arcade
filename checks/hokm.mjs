import assert from "node:assert/strict";
import { join } from "node:path";
import { startHokm, moveHokm, botHokm, viewHokm } from "../public/hokm.js";
export async function checkHokm(browser, url) {
  const pages = [],
    errors = [];
  const field = (p, k) => p.locator(`[data-hk="${k}"]`).first();
  const tap = (p, k) => field(p, k).tap();
  const settled = (p) =>
    p.waitForSelector(".hk-dealing", { state: "detached", timeout: 15500 });
  async function dragToTable(p, cancel = false) {
    const pick = p.locator(".hk-pick:enabled").first();
    const id = (await pick.getAttribute("data-hk")).split(":")[1];
    const r = await pick.locator("svg > text").boundingBox();
    const zone = await p.locator(".hk-felt").boundingBox();
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x, y - 32, { steps: 3 });
    await p.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2, {
      steps: 7,
    });
    const floating = p.locator(".hk-floating");
    assert.equal(await floating.getAttribute("data-hk-source"), "card:" + id);
    assert.equal(await p.locator(".hk-ready").count(), 1);
    const box = await floating.boundingBox();
    assert.ok(Math.abs(box.x + box.width / 2 - zone.x - zone.width / 2) < 2);
    if (cancel) await p.mouse.move(x, y, { steps: 5 });
    await p.mouse.up();
    await floating.waitFor({ state: "detached" });
    if (cancel) {
      assert.equal(await p.locator(".hk-played,.hk-lifted,.hk-aim").count(), 0);
      assert.equal(await pick.getAttribute("data-hk"), "card:" + id);
    } else await p.waitForSelector(`.hk-played[data-card="${id}"]`);
  }
  const shot = async (p, k) => {
    await settled(p);
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() =>
      Promise.allSettled(
        [...document.querySelectorAll(".hk-played,.hk-pick .hk-card")].flatMap(
          (el) => el.getAnimations().map((anim) => anim.finished),
        ),
      ),
    );
    const layout = await p.evaluate(() => {
      const bad = [];
      for (const card of document.querySelectorAll(".hk-played .hk-card")) {
        const r = card.getBoundingClientRect();
        if (r.width < 30 || r.height < 40) bad.push("unreadable card");
      }
      if (document.documentElement.scrollWidth > innerWidth) bad.push("page");
      for (const corner of document.querySelectorAll(
        ".hk-pick svg > text, .hk-played svg > text",
      )) {
        const r = corner.getBoundingClientRect();
        const hit = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + r.height / 2,
        );
        if (hit?.closest(".hk-card") !== corner.closest(".hk-card"))
          bad.push("covered " + corner.textContent);
      }
      for (const el of document.querySelectorAll(
        ".view-hokm button:not(.hk-pick)",
      )) {
        if (el.scrollWidth > el.clientWidth + 3) bad.push(el.textContent);
      }
      if (
        document.querySelector(".hk-table") &&
        document.documentElement.scrollHeight > innerHeight + 3
      )
        bad.push("height " + document.documentElement.scrollHeight);
      return bad;
    });
    if (layout.length) errors.push([k, layout]);
    if (process.env.UI_PREVIEW)
      await p.screenshot({
        path: join(process.env.UI_PREVIEW, "hk-" + k + ".png"),
        fullPage: true,
        animations: "disabled",
      });
  };
  try {
    for (let i = 0; i < 4; i++) {
      const width = [390, 320, 390, 320][i];
      const p = await browser.newPage({
        viewport: { width, height: width === 320 ? 568 : 844 },
        hasTouch: true,
        reducedMotion: i < 2 ? "reduce" : "no-preference",
      });
      pages.push(p);
      p.setDefaultTimeout(6000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        window.cardAudio = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.cardAudio.push(this.buffer.duration);
          return start.apply(this, args);
        };
      });
      await p.goto(url);
      const lang = i === 0 || i === 3 ? "fa" : "en";
      await p.selectOption("select", lang);
      await p.waitForSelector(`html[lang="${lang}"] .game-list`);
      const suffix = lang + width;
      await shot(p, "home" + suffix);
      await p.tap("[data-action=play-hokm]");
      await p.waitForSelector("[data-hk=create]:enabled");
      await shot(p, "menu" + suffix);
      await field(p, "create")
        .locator("span")
        .evaluate((el) => (el.textContent += " · " + el.textContent));
      await shot(p, "long" + suffix);
      await tap(p, "size:2");
      await tap(p, "help");
      await shot(p, "rules" + suffix);
      await tap(p, "back");
      if (i < 2) continue;
      // Staged practice saves exercise the same renderer and input path as normal play.
      const resume = async (b) => {
        await tap(p, "back");
        await p.waitForSelector(".game-list");
        await p.evaluate(
          (g) => localStorage.setItem("hokm:v1:guest", JSON.stringify(g)),
          b,
        );
        await p.tap("[data-action=play-hokm]");
        await tap(p, "resume");
      };
      const first = (n) => {
        let b;
        do b = startHokm(n);
        while (b.hakem !== 0 || b.reveals.length > 5);
        return b;
      };
      const b = first(2);
      await resume(b);
      assert.equal(await p.locator(".hk-ace-card").count(), b.reveals.length);
      assert.equal(
        await p.locator(".hk-ace-spot.hk-s .hk-first-ace").count(),
        1,
      );
      assert.equal(await p.locator(".hk-trump:visible").count(), 0);
      assert.equal(await p.locator(".hk-dealer .hk-flight").count(), 10);
      const crown = p.locator('.hk-hakem.hk-s[data-seat="0"] .hk-flying-crown');
      assert.equal(await crown.count(), 1);
      assert.equal(
        await crown.evaluate((el) => getComputedStyle(el).opacity),
        "0",
      );
      await p.waitForFunction(() =>
        document
          .querySelector(".hk-flying-crown")
          ?.getAnimations()
          .some((a) => a.playState === "finished"),
      );
      const landed = await crown.boundingBox();
      assert.equal(
        await crown.evaluate((el) => getComputedStyle(el).opacity),
        "1",
      );
      await p.waitForFunction(
        () =>
          document.querySelector(".hk-riffle") &&
          document.querySelector(".hk-stock").style.visibility === "hidden",
        null,
        { timeout: 13000 },
      );
      assert.ok(
        await p.evaluate(() =>
          window.cardAudio.some((d) => Math.abs(d - 1.94) < 0.04),
        ),
      );
      await shot(p, "trump" + suffix);
      assert.deepEqual(await crown.boundingBox(), landed);
      assert.equal(await p.locator(".hk-riffle").count(), 0);
      assert.equal(await p.locator(".hk-ace-draw").count(), 0);
      assert.equal(
        await p.evaluate(
          () => JSON.parse(localStorage.getItem("hokm:v1:guest")).reveals,
        ),
        undefined,
      );
      await tap(p, "trump:1");
      const selected = await p.locator(".hk-pick").first().elementHandle();
      await selected.tap();
      assert.ok(
        await selected.evaluate(
          (btn) =>
            btn.isConnected &&
            btn.getAttribute("aria-pressed") === "true" &&
            btn
              .querySelector(".hk-card")
              .getAnimations()
              .some((a) => a.transitionProperty === "transform"),
        ),
      );
      for (let j = 1; j < 3; j++) await p.locator(".hk-pick").nth(j).tap();
      await shot(p, "discard" + suffix);
      await tap(p, "discard");
      await field(p, "keep").waitFor();
      await shot(p, "draw" + suffix);
      assert.deepEqual(await crown.boundingBox(), landed);
      await tap(p, "burn");
      await field(p, "keep").waitFor();
      await tap(p, "keep");
      await tap(p, "back");
      await shot(p, "confirm" + suffix);
      await tap(p, "leave");
      for (const n of [2, 3, 4]) {
        const game = first(n);
        while (n === 2 && game.phase !== "play")
          moveHokm(game, game.turn, botHokm(viewHokm(game, game.turn)));
        await resume(game);
        if (n > 2) {
          assert.equal(
            await p.locator(".hk-dealer .hk-flight").count(),
            n === 3 ? 15 : 5,
          );
          await settled(p);
          await tap(p, "trump:1");
          assert.equal(await p.locator(".hk-own").count(), n === 3 ? 17 : 13);
          assert.equal(
            await p.locator(".hk-flight.hk-back").count(),
            n === 3 ? 24 : 39,
          );
          await settled(p);
          assert.equal(
            await p.locator(".hk-pick:enabled").count(),
            n === 3 ? 17 : 13,
          );
        }
        await shot(p, "table" + n + suffix);
        const pick = p.locator(".hk-pick:enabled").first();
        if (n === 4) {
          const touch = await p.context().newCDPSession(p);
          const point = await pick.locator("svg > text").boundingBox();
          const x = point.x + point.width / 2,
            y = point.y + point.height / 2;
          const finger = (type, x, y) =>
            touch.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: type === "touchEnd" ? [] : [{ x, y }],
            });
          await finger("touchStart", x, y);
          await finger("touchMove", x + 60, y);
          await p.waitForSelector(".hk-peek");
          await shot(p, "hover" + suffix);
          const ratio = await p
            .locator(".hk-peek .hk-card")
            .evaluate(
              (el) =>
                -new DOMMatrix(getComputedStyle(el).transform).m42 /
                el.offsetHeight,
            );
          assert.ok(ratio > 0.03 && ratio < 0.08);
          assert.notEqual(
            await p.locator(".hk-peek").getAttribute("data-hk"),
            await pick.getAttribute("data-hk"),
          );
          await finger("touchEnd");
          assert.equal(await p.locator(".hk-pick").count(), 13);
          await finger("touchStart", x, y);
          if (lang === "fa") await finger("touchMove", x, y - 65);
          else {
            const z = await p.locator(".hk-felt").boundingBox();
            await finger("touchMove", z.x + z.width / 2, z.y + z.height / 2);
            await p.waitForSelector(".hk-ready");
            await p.waitForTimeout(260);
          }
          await finger("touchEnd");
          await touch.detach();
        } else if (n === 3) {
          await dragToTable(p, true);
          await dragToTable(p);
        } else {
          await pick.tap();
          await p.waitForSelector(".hk-hand[inert]");
        }
        await p.waitForSelector("[data-phase=collect]");
        // Read the winner before taking screenshots. The next trick can
        // already be in progress by the time a slow device finishes.
        const winner = await p.locator(".hk-winner").getAttribute("data-seat");
        await shot(p, "collect" + n + suffix);
        await p.waitForSelector(
          `.hk-stack[data-seat="${winner}"][data-count="1"] .hk-layers:visible`,
        );
        await p.waitForSelector('[data-phase="play"]');
        await shot(p, "taken" + n + suffix);
        await tap(p, "back");
        await tap(p, "leave");
      }
      const shared = first(4);
      Object.assign(shared, {
        phase: "play",
        turn: 0,
        trump: 3,
        tricks: [1, 1],
        captured: [0, 1, 1, 0],
        trick: [
          { seat: 1, card: 1 },
          { seat: 2, card: 2 },
          { seat: 3, card: 3 },
        ],
        hands: [
          [12, 16, 19],
          [15, 17],
          [18, 20],
          [14, 21],
        ],
      });
      await resume(shared);
      await tap(p, "card:12");
      await p.waitForSelector(".hk-winner.hk-s");
      await p.waitForSelector(
        ".hk-stack.hk-n[data-count='2']:not(.hk-arriving)",
      );
      await p.waitForSelector('[data-phase="play"] .hk-pick:enabled');
      assert.equal(await p.locator(".hk-stack").count(), 2);
      assert.equal(await p.locator(".hk-stack.hk-s").count(), 0);
      await shot(p, "shared" + suffix);
      await p.setViewportSize({ width: 1366, height: 850 });
      await shot(p, "desktop" + lang);
      await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      assert.ok(
        await p.evaluate(() =>
          window.cardAudio.some((d) => Math.abs(d - 2) < 0.02),
        ),
      );
      await tap(p, "back");
      await tap(p, "leave");
      const ending = first(4);
      Object.assign(ending, {
        phase: "collect",
        hakem: 3,
        turn: 0,
        tricks: [7, 2],
        captured: [0, 2, 7, 0],
        trump: 1,
        hands: [
          [0, 1, 2, 3],
          [4, 5, 6, 7],
          [8, 9, 10, 11],
          [13, 14, 15, 16],
        ],
        trick: [
          { seat: 1, card: 17 },
          { seat: 2, card: 18 },
          { seat: 3, card: 19 },
          { seat: 0, card: 25 },
        ],
      });
      await resume(ending);
      await p.waitForSelector(".hk-return");
      assert.equal(await p.locator(".hk-return .hk-own").count(), 4);
      assert.equal(await p.locator(".hk-return .hk-back").count(), 12 + 4 + 2);
      assert.equal(await p.locator(".hk-stack").count(), 2);
      assert.equal(
        await p.locator(".hk-round-summary").getAttribute("data-hakem"),
        "0",
      );
      await p.waitForSelector(".hk-return .hk-riffle");
      assert.deepEqual(
        await p
          .locator(".hk-crown-seat")
          .evaluateAll((nodes) => nodes.map((el) => el.dataset.seat)),
        ["3", "0"],
      );
      await p.waitForFunction(
        () => {
          const crown = document.querySelector(".hk-flying-crown");
          return crown?.getAnimations().some((a) => a.playState === "finished");
        },
        null,
        { timeout: 8000 },
      );
      assert.ok(
        await p.evaluate(() => {
          const crown = document
            .querySelector(".hk-flying-crown")
            .getBoundingClientRect();
          const seat = document
            .querySelector(".hk-crown-seat:last-child")
            .getBoundingClientRect();
          return (
            Math.abs(crown.x + crown.width / 2 - seat.x - seat.width / 2) < 2 &&
            Math.abs(crown.bottom - seat.top) < 8 &&
            !document.querySelector(".hk-dealing")
          );
        }),
      );
      await p.waitForSelector('[data-phase="trump"] .hk-trump:visible', {
        timeout: 10000,
      });
      assert.equal(await p.locator(".hk-pick").count(), 5);
      assert.equal(
        await p.locator(".hk-return,.hk-ace-draw,.hk-stack").count(),
        0,
      );
      await tap(p, "back");
      await tap(p, "leave");
      const result = first(4);
      result.phase = "finished";
      result.outcome = { winner: 0, points: 2 };
      result.scores = [7, 4];
      result.tricks = [7, 0];
      await resume(result);
      await shot(p, "result" + suffix);
      assert.ok(
        (await p.evaluate(() => window.cardAudio)).some((d) => d >= 0.149),
      );
      await tap(p, "sound");
      const audio = await p.evaluate(() => window.cardAudio.length);
      await tap(p, "again");
      assert.equal(await p.evaluate(() => window.cardAudio.length), audio);
      await tap(p, "back");
      await tap(p, "leave");
      await tap(p, "size:4");
    }
    const [a, b, c, d] = pages;
    await tap(a, "size:4");
    await tap(a, "create");
    await field(a, "invite").waitFor();
    await shot(a, "room");
    const clockNode = await a.locator("time").elementHandle();
    await a.waitForTimeout(1200);
    assert.ok(
      await clockNode.evaluate((el) => el.isConnected),
      "Room clock must not remount the game",
    );
    const id = (await b.locator(".hk-menu small bdi").innerText()).slice(1);
    await a.locator("input").fill(id);
    await tap(a, "invite");
    await b.locator('[data-hk^="accept:"]').first().tap();
    await field(a, "search").waitFor();
    await shot(a, "friends");
    await tap(a, "search");
    await shot(c, "prejoin");
    await tap(c, "join");
    await field(a, "leave").waitFor();
    await shot(a, "search");
    await tap(d, "join");
    for (const p of pages) {
      await p.waitForSelector(".hk-table");
      assert.equal(await p.locator(".room-tools,.room-dialog").count(), 0);
    }
    const hakem =
      pages[
        (
          await Promise.all(pages.map((p) => field(p, "trump:0").count()))
        ).findIndex(Boolean)
      ];
    // The local perspective rotates around the same public draw on all clients.
    const draws = await Promise.all(
      pages.map((p) =>
        p
          .locator(".hk-ace-spot")
          .evaluateAll((spots) =>
            spots.map((spot) => [
              spot.dataset.seat,
              ...Array.from(
                spot.querySelectorAll(".hk-ace-card"),
                (c) => c.dataset.card,
              ),
            ]),
          ),
      ),
    );
    assert.equal(draws[0].length, 4);
    for (const draw of draws) assert.deepEqual(draw, draws[0]);
    assert.equal(
      await hakem.locator(".hk-ace-spot.hk-s .hk-first-ace").count(),
      1,
    );
    assert.equal(await a.locator(".hk-still .hk-first-ace:visible").count(), 1);
    const winnerSeat = await hakem
      .locator(".hk-ace-spot.hk-s")
      .getAttribute("data-seat");
    const checkCrown = async (p) => {
      assert.equal(
        await p.locator(".hk-hakem").getAttribute("data-seat"),
        winnerSeat,
      );
      assert.equal(
        await p
          .locator(".hk-hakem svg")
          .evaluate((el) => getComputedStyle(el).opacity),
        "1",
      );
    };
    await Promise.all(pages.map(settled));
    await Promise.all(pages.map(checkCrown));
    await tap(hakem, "trump:0");
    await a.waitForSelector(".hk-player");
    await Promise.all(
      pages.map((p) => p.waitForSelector(".hk-table[data-phase=play]")),
    );
    await Promise.all(pages.map(settled));
    assert.match(await a.locator(".hk-n .hk-player").innerText(), /یار/);
    await Promise.all(pages.map(checkCrown));
    await dragToTable(hakem);
    await a.waitForSelector(".hk-played");
    await shot(a, "online");
    await a.reload();
    await a.locator(".room-notices button").first().tap();
    await a.waitForSelector(".hk-played");
    await checkCrown(a);
    for (let played = 1; played < 4; played++) {
      const current = await Promise.any(
        pages.map(async (p) => {
          await p.waitForSelector(
            `.hk-felt:has(.hk-played:nth-child(${played}):last-child) ~ .hk-hand .hk-pick:enabled`,
          );
          return p;
        }),
      );
      await current.locator(".hk-pick:enabled").first().tap();
    }
    await Promise.all(pages.map((p) => p.waitForSelector(".hk-winner")));
    const seats = await Promise.all(
      pages.map((p) => p.locator(".hk-winner").getAttribute("data-seat")),
    );
    assert.equal(new Set(seats).size, 1);
    await Promise.all(
      pages.map((p) =>
        p.waitForSelector(
          `.hk-stack[data-seat="${seats[0]}"] .hk-layers:visible`,
        ),
      ),
    );
    assert.equal(
      (
        await Promise.all(pages.map((p) => p.locator(".hk-stack.hk-s").count()))
      ).reduce((n, m) => n + m),
      1,
    );
    for (const p of pages) {
      await tap(p, "back");
      await tap(p, "leave");
      await field(p, "create").waitFor();
    }
    await tap(b, "size:2");
    await tap(b, "create");
    await tap(b, "link");
    const link = await b.locator("input[readonly]").inputValue();
    await a.goto(link);
    await a.locator('[data-hk^="accept:"]').first().tap();
    await b.waitForSelector(".hk-table");
    for (const p of [a, b]) {
      await tap(p, "back");
      await tap(p, "leave");
      await field(p, "create").waitFor();
    }
    await tap(a, "create");
    await tap(a, "friend:" + id);
    assert.equal(await a.locator("input").inputValue(), id);
    await tap(a, "back");
    await tap(a, "leave");
    await field(a, "create").waitFor();
    for (const p of [a, b, c]) {
      await tap(p, "size:3");
      await tap(p, "join");
    }
    for (const p of [a, b, c]) await p.waitForSelector(".hk-table");
    for (const p of [a, b, c]) {
      await tap(p, "back");
      await tap(p, "leave");
      await field(p, "create").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log("Hokm browser checks passed");
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
}
