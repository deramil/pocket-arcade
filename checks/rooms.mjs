import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

// Only the isolated browser suite supplies its temporary database.
function stageTurn(fixturePath, scenario) {
  const db = new DatabaseSync(fixturePath);
  try {
    const g = JSON.parse(
      db.prepare("SELECT data FROM rooms WHERE deadline IS NOT NULL").get()
        .data,
    );
    assert.equal(g.kind, "backgammon");
    assert.equal(g.settings.target, 3);
    const white = g.turn === "w";
    const p = g.position;
    p.board = Array(26).fill(0);
    const side = white ? 1 : -1;
    if (scenario === "blocked") {
      p.board[white ? 25 : 0] = side;
      p.board[10] = 14 * side;
      p.board[white ? 24 : 1] = -7 * side;
      p.board[white ? 23 : 2] = -8 * side;
      p.dice = [1, 2];
    } else if (scenario === "mixed") {
      p.board[white ? 4 : 21] = side;
      p.board[white ? 6 : 19] = 2 * side;
      p.board[9] = -15 * side;
      p.dice = [4, 6];
    } else {
      p.board[white ? 1 : 24] = side * (scenario === "forced" ? 5 : 4);
      p.board[9] = -15 * side;
      p.dice = [6, 6, 6, 6];
    }
    p.moves = [];
    g[white ? "b" : "w"].ms = 90000;
    g.version++;
    db.prepare("UPDATE rooms SET data=? WHERE id=?").run(
      JSON.stringify(g),
      g.id,
    );
    return white ? 4 : 21;
  } finally {
    db.close();
  }
}

// The caller launches Chrome with synthetic media devices. Never request real audio here.
export async function checkRooms(browser, url, fixturePath) {
  const pages = await Promise.all(
    [390, 320].map((width) =>
      browser.newPage({
        viewport: { width, height: width === 320 ? 568 : 844 },
      }),
    ),
  );
  const [a, b] = pages;
  const errors = [],
    received = new Set();
  const shot = async (p, name) => {
    if (process.env.ROOM_PREVIEW)
      await p.screenshot({
        path: process.env.ROOM_PREVIEW + "/" + name + ".png",
        animations: "disabled",
        fullPage: true,
      });
  };
  const button = (p, id) => p.locator('[data-live="' + id + '"]').first();
  const click = (p, id) => button(p, id).click();
  const open = async (p) => {
    await p.click('[data-action="play-backgammon"]');
    await p.click('[data-bg="online"]');
    await button(p, "join").waitFor();
  };
  const chat = async (from, to) => {
    const text = from === a ? "<b>سلام</b> & hello" : "سلام، آماده‌ای؟";
    await from.click('[data-room="chat"]');
    await from.fill(".room-dialog input", text);
    await from.press(".room-dialog input", "Enter");
    await to.waitForSelector('[data-room="chat"] b:not([hidden])');
    await to.click('[data-room="chat"]');
    assert.equal(
      await to.locator(".room-dialog .theirs").last().innerText(),
      text,
    );
    assert.equal(await to.locator(".room-dialog .theirs b").count(), 0);
    if (to === a) {
      await to.fill(".room-dialog input", "آره، شروع کنیم!");
      await to.press(".room-dialog input", "Enter");
      await to.waitForSelector(".room-dialog .mine");
      await shot(to, "chat");
    }
    for (const p of pages) await p.click(".room-dialog header button");
  };
  try {
    for (const p of pages) {
      p.setDefaultTimeout(6000);
      await p.addInitScript(() => {
        window.roomSockets = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (
            this.buffer?.sampleRate === 16000 &&
            this.buffer
              .getChannelData(0)
              .some((sample) => Math.abs(sample) > 0.001)
          )
            window.playedVoice = true;
          return start.apply(this, args);
        };
        window.WebSocket = class extends WebSocket {
          constructor(...args) {
            super(...args);
            window.roomSockets.push(this);
          }
        };
        const get = navigator.mediaDevices.getUserMedia.bind(
          navigator.mediaDevices,
        );
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          const stream = await get(constraints);
          window.testMic = stream.getAudioTracks()[0];
          return stream;
        };
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("websocket", (socket) =>
        socket.on("framereceived", ({ payload }) => {
          if (Buffer.isBuffer(payload) && payload.length === 1284)
            received.add(p);
        }),
      );
      await p.goto(url);
      if (p === a) await p.selectOption("select", "fa");
      await open(p);
    }
    await shot(a, "lobby");
    await click(a, "join");
    await button(a, "cancel").waitFor();
    await shot(a, "waiting");
    await click(a, "cancel");
    await click(a, "join");
    await click(b, "join");
    for (const p of pages) await p.waitForSelector(".match-lobby");
    await chat(a, b);
    await click(a, "ready");
    await button(a, "unready").waitFor();
    await b.waitForSelector(".ml-seat.is-ready");
    await click(b, "target-3");
    await button(a, "ready").waitFor();
    await click(a, "seconds-60");
    for (const p of pages)
      await p.waitForFunction(
        () =>
          document.querySelector(".ml-total strong")?.textContent ===
          "1:00 × 3 = 3:00",
      );
    await click(b, "ready");
    await a.waitForSelector(".ml-seat.is-ready");
    await shot(a, "pregame");
    await shot(b, "pregame-small");
    await click(a, "ready");
    for (const p of pages) await p.waitForSelector(".bg-field");
    await shot(a, "backgammon");
    await shot(b, "small");

    for (const p of pages) {
      await p.click('[data-room="voice"]');
      await p.waitForSelector('[data-room="voice"].live');
    }
    await Promise.all(
      pages.map((p) =>
        p.waitForFunction(() =>
          document
            .querySelector(".room-tools small")
            .textContent.match(/تماس|voice/),
        ),
      ),
    );
    for (const p of pages) await p.waitForFunction(() => window.playedVoice);
    await shot(a, "voice");
    assert.equal(received.size, 2, "voice frames delivered both ways");
    await a.click('[data-room="voice"]');
    await a.waitForSelector('[data-room="voice"]:not(.live)');
    assert.equal(await a.evaluate(() => window.testMic.enabled), false);
    await a.click('[data-room="hangup"]');
    assert.equal(await a.evaluate(() => window.testMic.readyState), "ended");
    await b.evaluate(() => window.roomSockets[0].close());
    await b.waitForFunction(() => window.testMic.readyState === "ended");
    await b.waitForSelector(".room-tools small.here");
    assert.equal(await b.evaluate(() => window.roomSockets.length), 2);
    const [active, other] = (await a.locator(".bg-point.source").count())
      ? [a, b]
      : [b, a];
    // Both sides can play any opening pair from their midpoint.
    const point = await active
      .locator('.source[data-bg="13"], .source[data-bg="12"]')
      .boundingBox();
    await active.mouse.move(
      point.x + point.width / 2,
      point.y + point.height / 2,
    );
    await active.mouse.down();
    const dest = await active
      .locator('.bg-point.dest[data-steps="2"]')
      .boundingBox();
    await active.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, {
      steps: 5,
    });
    await active.mouse.up();
    await other.waitForSelector(".bg-die.spent + .bg-die.spent");
    await active.click('[data-bg="undo"]');
    await other.waitForSelector(".bg-die.spent + .bg-die.spent", {
      state: "detached",
    });
    assert.equal(await other.locator(".bg-die.spent").count(), 1);
    await active.click('[data-bg="undo"]');
    await other.waitForSelector(".bg-die.spent", { state: "detached" });
    for (let i = 0; i < 2; i++) {
      await active.locator(".bg-point.source").first().click();
      await active.locator('.bg-point.dest[data-steps="1"]').first().click();
      await active.waitForSelector(".bg-point.picked", { state: "detached" });
    }
    const autoRoll = ".bg-auto-roll input";
    assert.equal(await other.isChecked(autoRoll), false);
    await other.check(autoRoll);
    assert.equal(await active.isChecked(autoRoll), false);
    await active.click('[data-bg="end"]');
    await other.waitForSelector(".bg-point.source");
    assert.equal(await other.isChecked(autoRoll), true);
    await other.uncheck(autoRoll);
    await active.waitForSelector(".bg-dice .bg-die");
    await active.reload();
    await active.click(".room-notices button");
    await active.waitForSelector(".bg-field");
    await active.click('[data-room="chat"]');
    assert.equal(
      await active.locator(".room-dialog [role=log] div").count(),
      1,
    );
    await active.click(".room-dialog header button");
    if (fixturePath) {
      async function stage(scenario) {
        const from = stageTurn(fixturePath, scenario);
        await Promise.all(
          pages.map(async (p) => {
            await p.reload();
            await p.click(".room-notices button");
            await p.waitForSelector(".bg-field");
          }),
        );
        return from;
      }
      const from = await stage("mixed");
      await other.click(`[data-bg="${from}"]`);
      await other.click('[data-bg="off"]');
      await other.waitForSelector('[data-bg="end"]');
      await other.reload();
      await other.click(".room-notices button");
      await other.waitForSelector('[data-bg="end"]');
      await other.click('[data-bg="undo"]');
      await other.waitForSelector(".bg-point.source");
      await stage("blocked");
      await active.waitForSelector('[data-bg="roll"]:enabled');
      await stage("forced");
      await other.waitForSelector('[data-bg="roll"]:enabled');
      for (const p of pages)
        assert.equal(await p.locator(".bg-tray .bg-stone").count(), 14);
      await stage("gammon");
      // The active client should bear off all four without a click.
      await other.waitForSelector(".bg-die.spent");
      for (const p of pages) {
        await p.waitForSelector(".ml-interval");
        assert.match(await p.locator(".ml-banks").innerText(), /1:30/);
      }
      assert.match(await b.locator(".ml-interval h2").innerText(), /Gammon/);
      await shot(a, "interval");
      for (const p of pages)
        await p.waitForSelector(".bg-field", { timeout: 10000 });
      assert.match(await b.locator(".ml-score").innerText(), /Hand 2/);
    }
    await a.click('[data-room="voice"]');
    await a.waitForSelector('[data-room="voice"].live');
    await click(a, "resign");
    await click(a, "yes");
    for (const p of pages) {
      await p.waitForSelector(".bg-winner");
      assert.equal(await p.locator(".room-tools").count(), 0);
      if (p === a)
        assert.equal(
          await p.evaluate(() => window.testMic.readyState),
          "ended",
        );
    }
    await click(b, "rematch");
    await button(a, "acceptRematch").waitFor();
    await shot(a, "rematch");
    await click(a, "acceptRematch");
    for (const p of pages) {
      await p.waitForSelector(".match-lobby");
      assert.equal(
        await p.locator(".ml-total strong").innerText(),
        "1:00 × 3 = 3:00",
      );
      assert.equal(await p.locator(".ml-seat.is-ready").count(), 0);
    }
    await click(a, "leaveLobby");
    for (const p of pages) await button(p, "join").waitFor();
    const target = (await b.locator(".cf small bdi").innerText()).slice(1);
    await a.fill(".cf-search input", Number(target).toLocaleString("fa"));
    await click(a, "find");
    await b.click('[data-live^="declineInvite-"]');
    await button(a, "join").waitFor();
    await click(a, "makeLink");
    const link = await a.locator(".cf input[readonly]").inputValue();
    assert.match(link, /#backgammonInvite=[a-f0-9]{48}$/);
    await b.goto(link);
    await b.click('[data-live^="acceptInvite-"]');
    for (const p of pages) await click(p, "ready");
    for (const p of pages) await p.waitForSelector(".bg-field");
    await click(b, "resign");
    await click(b, "yes");
    for (const p of pages) {
      await p.waitForSelector(".bg-winner");
      await click(p, "back");
      await button(p, "join").waitFor();
      await click(p, "back");
      await p.click('[data-bg="back"]');
      await p.click('[data-action="play-chess"]');
      await p.click('[data-chess="join"]');
    }
    await a.click(".ml-custom summary");
    await a.fill("[data-minutes]", "0");
    await a.click('[data-chess="applyTime"]');
    await a.waitForSelector(".ml-custom [role=alert]");
    await a.fill("[data-minutes]", "1");
    await a.fill("[data-seconds]", "30");
    await a.click('[data-chess="applyTime"]');
    for (const p of pages)
      await p.waitForFunction(
        () =>
          document.querySelector(".ml-total strong")?.textContent === "1:30",
      );
    await shot(a, "chess-pregame");
    for (const p of pages) await p.click('[data-chess="ready"]');
    for (const p of pages) await p.waitForSelector(".ch-grid");
    for (const p of pages)
      assert.equal(
        await p.evaluate(
          () => window.roomSockets.filter((s) => s.readyState === 1).length,
        ),
        1,
      );
    await shot(a, "chess");
    await chat(b, a);
    await a.click('[data-chess="end"]');
    await a.click('[data-chess="yes"]');
    await b.click('[data-chess="rematch"]');
    await a.waitForSelector('[data-chess="acceptRematch"]');
    await shot(a, "chess-rematch");
    await a.click('[data-chess="declineRematch"]');
    await b.waitForSelector('[data-chess="rematch"]');
    await a.click('[data-chess="rematch"]');
    await b.click('[data-chess="acceptRematch"]');
    for (const p of pages) {
      await p.waitForSelector(".match-lobby");
      assert.equal(await p.locator(".ml-total strong").innerText(), "1:30");
      assert.equal(await p.locator(".ch-grid").count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log(
      "Shared WebSocket, room chat, voice frames, online backgammon, resume, invites and chess passed",
    );
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
}
