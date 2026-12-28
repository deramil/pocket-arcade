import assert from "node:assert/strict";
export async function checkBackgammon(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const capture = async (name) => {
    if (process.env.UI_PREVIEW)
      await page.screenshot({
        path: process.env.UI_PREVIEW + "/" + name + ".png",
        fullPage: true,
        animations: "disabled",
      });
  };
  const bg = (id) => page.locator(`[data-bg="${id}"]`);
  const autoRoll = page.locator(".bg-auto-roll input");
  const click = (id) => bg(id).first().click();
  const center = async (locator) => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const mouseTo = async (locator) => {
    const { x, y } = await center(locator);
    await page.mouse.move(x, y, { steps: 4 });
  };
  const touchSession = await page.context().newCDPSession(page);
  const touch = async (type, locator) =>
    touchSession.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: locator ? [await center(locator)] : [],
    });
  const home = (id) => page.locator(`[data-action="${id}"]`).first().click();
  const saved = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("backgammon:v1:guest")),
    );
  try {
    await page.addInitScript(() => {
      window.boardSamples = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.boardSamples.push(this.buffer.duration);
        return start.apply(this, args);
      };
    });
    await page.goto(url);
    await home("favorite-backgammon");
    await page.reload();
    await home("filter-favorites");
    assert.equal(await page.locator(".tile").count(), 1);
    await home("favorite-backgammon");
    await page.waitForSelector(".empty-games");
    await capture("favorites");
    await home("filter-all");
    await page.selectOption("select", "fa");
    await home("play-backgammon");
    await capture("bg-menu");
    await click("local");
    const blackName = page.locator(".bg-seat .bg-stone.onyx + b");
    assert.equal(await blackName.textContent(), "مشکی");
    assert.equal(await autoRoll.isChecked(), false);
    assert.ok(await bg("roll").isEnabled());
    await capture("bg-opening");
    await click("help");
    await capture("bg-help");
    await click("back");
    await page.evaluate(() => {
      const rolls = [0.2, 0.1];
      const random = Math.random;
      Math.random = () => rolls.shift() ?? random();
    });
    await click("roll");
    const start = await saved();
    assert.deepEqual(start.dice, [2, 1]);
    assert.equal(await page.locator(".toss .bg-face").count(), 12);
    await page.waitForFunction(() => window.boardSamples.some((d) => d > 0.5));
    assert.ok(
      await page.evaluate(
        () =>
          document.body.scrollWidth <= 320 && document.body.scrollHeight <= 568,
      ),
    );
    const checker = (id) => bg(id).locator(".bg-stone").last();
    await mouseTo(checker(24));
    await page.mouse.down();
    assert.deepEqual(
      await page
        .locator(".bg-point.dest")
        .evaluateAll((buttons) =>
          buttons.map((b) => [b.dataset.bg, b.dataset.steps]),
        ),
      [
        ["21", "2"],
        ["22", "1"],
        ["23", "1"],
      ],
    );
    await mouseTo(bg(19));
    assert.equal(await page.locator(".bg-drop").count(), 0);
    await page.mouse.up();
    assert.deepEqual(await saved(), start);
    assert.equal(await page.locator(".bg-carried,.bg-point.picked").count(), 0);
    await mouseTo(checker(24));
    await page.mouse.down();
    await mouseTo(bg(21));
    await page.waitForSelector('[data-bg="21"].bg-drop');
    await capture("bg-drag-mouse");
    await page.mouse.up();
    assert.deepEqual((await saved()).moves, [
      { from: 24, to: 22, die: 2 },
      { from: 22, to: 21, die: 1 },
    ]);
    assert.equal(await page.locator(".bg-die.spent").count(), 2);
    await page.waitForFunction(() => window.boardSamples.some((d) => d < 0.3));
    await click("undo");
    const partial = await saved();
    assert.equal(partial.moves.length, 1);
    await page.reload();
    await home("play-backgammon");
    assert.deepEqual(await saved(), partial);
    await click("undo");
    assert.deepEqual(await saved(), start);
    await touch("touchStart", checker(24));
    await page.waitForSelector('[data-bg="21"].dest');
    await touch("touchMove", bg(21));
    await page.waitForSelector('[data-bg="21"].bg-drop');
    await capture("bg-drag-touch");
    await touch("touchCancel");
    await page.waitForSelector(".bg-carried", { state: "detached" });
    assert.deepEqual(await saved(), start);
    await touch("touchStart", checker(24));
    await touch("touchMove", bg(22));
    await touch("touchEnd");
    await page.waitForSelector(".bg-die.spent");
    assert.deepEqual(await saved(), partial);
    await click("undo");
    await bg(24).tap();
    await capture("bg-combined");
    await bg(21).tap();
    assert.equal((await saved()).moves.length, 2);
    await click("undo");
    await click("undo");
    // The white stack on 6 is both a destination from 8 and a new source.
    await click("8");
    await click("6");
    assert.deepEqual((await saved()).moves, [{ from: 8, to: 6, die: 2 }]);
    await click("undo");
    await click("8");
    await mouseTo(checker(6));
    await page.mouse.down();
    await mouseTo(bg(5));
    await page.mouse.up();
    assert.deepEqual((await saved()).moves, [{ from: 6, to: 5, die: 1 }]);
    await click("undo");
    await click("24");
    await click("23");
    await click("23");
    await click("21");
    await autoRoll.check();
    assert.equal(await bg("end").count(), 1);
    assert.equal(await bg("undo").count(), 1);
    await click("end");
    assert.equal((await saved()).turn, -start.turn);
    await page.waitForSelector(".bg-dice .bg-die");
    assert.ok((await saved()).dice.length);
    await page.reload();
    await home("play-backgammon");
    assert.equal(await autoRoll.isChecked(), true);
    await autoRoll.uncheck();
    await click("back");
    await click("bot");
    await capture("bg-confirm");
    await click("confirm");
    await page.evaluate(() => {
      const rolls = [0.1, 0.9];
      const random = Math.random;
      Math.random = () => rolls.shift() ?? random();
    });
    await click("roll");
    assert.equal((await saved()).turn, -1);
    await autoRoll.check();
    await page.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("backgammon:v1:guest"));
      return state.turn === 1 && state.dice.length > 0;
    });
    assert.equal((await saved()).turn, 1);
    await autoRoll.uncheck();
    await click("back");
    await click("back");
    await page.selectOption("select", "en");
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => {
      const board = Array(26).fill(0);
      board[25] = 1;
      board[8] = 14;
      board[23] = -1;
      board[9] = -14;
      localStorage.setItem(
        "backgammon:v1:guest",
        JSON.stringify({
          board,
          mode: "bot",
          turn: 1,
          dice: [2, 2, 2, 2],
          moves: [],
        }),
      );
    });
    await home("play-backgammon");
    await page.waitForSelector(".bg-die.spent");
    assert.deepEqual((await saved()).moves, [
      { from: 25, to: 23, die: 2, auto: true },
    ]);
    await click("undo");
    await mouseTo(checker(25));
    await page.mouse.down();
    assert.equal(await page.locator(".bg-point.dest").count(), 4);
    await mouseTo(bg(17));
    await capture("bg-drag-bar");
    await page.mouse.up();
    assert.equal((await saved()).moves.length, 4);
    assert.equal(await bg(0).locator(".bg-stone.onyx").count(), 1);
    await click("back");
    await click("back");
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => {
      const board = Array(26).fill(0);
      board[4] = 1;
      board[6] = 1;
      board[9] = -15;
      localStorage.setItem(
        "backgammon:v1:guest",
        JSON.stringify({
          board,
          mode: "local",
          turn: 1,
          dice: [4, 6],
          moves: [],
        }),
      );
    });
    await home("play-backgammon");
    await mouseTo(checker(4));
    await page.mouse.down();
    assert.equal(
      await page.locator('.bg-tray:enabled[data-tray="1"]').count(),
      1,
    );
    assert.equal(
      await page.locator('.bg-tray[data-tray="-1"] .bg-slot').count(),
      15,
    );
    await mouseTo(bg("off"));
    await page.mouse.up();
    assert.equal(await page.locator('[data-tray="1"] .bg-stone').count(), 14);
    await page.waitForSelector(".bg-winner");
    await capture("bg-win");
    assert.match(await page.locator(".bg-winner").innerText(), /Gammon/);
    assert.equal(await saved(), null);
    await click("back");
    assert.equal(await bg("resume").count(), 0);
    await click("bot");
    await click("roll");
    await click("back");
    await click("back");
    await page.waitForSelector(".view-home");
    // Black uses the upper tray. Respect mute even after a previous game loaded audio.
    await home("sound");
    await page.evaluate(() => {
      window.boardSamples = [];
      const board = Array(26).fill(0);
      board[21] = -1;
      board[19] = -2;
      board[9] = 15;
      localStorage.setItem(
        "backgammon:v1:guest",
        JSON.stringify({
          board,
          mode: "local",
          turn: -1,
          dice: [4, 6],
          moves: [],
        }),
      );
    });
    await home("play-backgammon");
    assert.equal(await blackName.textContent(), "Black");
    await checker(21).tap();
    await capture("bg-black-tray");
    assert.equal(
      await page.locator('.bg-tray:enabled[data-tray="-1"]').count(),
      1,
    );
    await bg("off").tap();
    await page.waitForSelector('[data-bg="end"]');
    assert.equal(await page.locator('[data-tray="-1"] .onyx').count(), 14);
    // A manually chosen bear-off followed by an automatic one stays editable.
    const mixed = await saved();
    assert.deepEqual(
      mixed.moves.map((m) => !!m.auto),
      [false, true],
    );
    assert.deepEqual(await page.evaluate(() => window.boardSamples), []);
    await page.reload();
    await home("play-backgammon");
    await click("undo");
    assert.equal((await saved()).moves.length, 1);
    await click("19");
    await click("off");
    await click("end");
    await click("back");
    await click("back");
    await page.evaluate(() => {
      const board = Array(26).fill(0);
      board[1] = 5;
      board[9] = -15;
      localStorage.setItem(
        "backgammon:v1:guest",
        JSON.stringify({
          board,
          mode: "local",
          turn: 1,
          dice: [6, 6, 6, 6],
          moves: [],
        }),
      );
    });
    await home("play-backgammon");
    await page.waitForSelector(".bg-die.spent");
    await page.reload();
    await home("play-backgammon");
    await bg("roll").waitFor();
    const passed = await saved();
    assert.equal(passed.turn, -1);
    assert.equal(passed.board[1], 1);
    assert.deepEqual(passed.dice, []);
    assert.deepEqual(passed.moves, []);
    await click("back");
    await click("back");
    await page.evaluate(() => {
      const board = Array(26).fill(0);
      board[25] = 1;
      board[8] = 14;
      board[24] = -7;
      board[23] = -8;
      localStorage.setItem(
        "backgammon:v1:guest",
        JSON.stringify({
          board,
          mode: "local",
          turn: 1,
          dice: [],
          moves: [],
        }),
      );
      const rolls = [0.1, 0.2];
      const random = Math.random;
      Math.random = () => rolls.shift() ?? random();
    });
    await home("play-backgammon");
    const before = await saved();
    await click("roll");
    assert.equal(await bg("end").count(), 0);
    assert.equal(
      await page
        .locator(".bg-cube")
        .first()
        .evaluate((el) => el.getAnimations().length),
      0,
    );
    await bg("roll").waitFor();
    assert.deepEqual(await page.evaluate(() => window.boardSamples), []);
    assert.deepEqual(await saved(), { ...before, opening: false, turn: -1 });
    // Cancel a pending automatic roll, then turn it on for the current turn.
    await autoRoll.tap();
    await autoRoll.tap();
    await page.waitForTimeout(800);
    assert.ok(await bg("roll").isEnabled());
    assert.deepEqual((await saved()).dice, []);
    await autoRoll.tap();
    await page.waitForSelector(".bg-dice .bg-die");
    assert.equal((await saved()).turn, -1);
    assert.deepEqual(errors, []);
    console.log(
      "Backgammon manual and automatic rolls, controls, bar, resume, undo, forced and blocked turns, bot and win passed",
    );
  } finally {
    await page.close();
  }
}
