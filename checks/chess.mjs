import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Chess } from "chess.js";

export async function checkChess(browser, url) {
  const errors = [];
  const pages = await Promise.all(
    [390, 320].map((width) =>
      browser.newPage({
        viewport: { width, height: width === 320 ? 568 : 844 },
      }),
    ),
  );
  const [a, b] = pages;
  const at = (p, id) => p.locator('[data-chess="' + id + '"]');
  const click = (p, id) => at(p, id).click();
  const shot = async (p, name) => {
    if (process.env.CHESS_PREVIEW)
      await p.screenshot({
        path: process.env.CHESS_PREVIEW + "/" + name + ".png",
        animations: "disabled",
      });
  };
  try {
    for (const p of pages) {
      p.setDefaultTimeout(5000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(url);
      if (p === a) await p.selectOption("select", "fa");
      await shot(p, "home-" + (p === a ? "fa" : "en"));
      await p.click('[data-action="play-chess"]');
      await p.waitForSelector('[data-chess="join"]:enabled');
      await shot(p, "chess-" + (p === a ? "fa" : "en"));
      await click(p, "stats-all");
      await p.waitForSelector(".pf-summary");
      assert.equal(await p.locator(".pf-plot input").count(), 0);
      await click(p, "back");
      await at(p, "practice").waitFor();
    }
    for (const level of [1, 2, 3]) {
      await click(a, "level" + level);
      await click(a, "practice");
      await click(a, "e2");
      await at(a, "e4").evaluate((el) => {
        if (!el.classList.contains("legal"))
          throw Error("missing legal marker");
      });
      await shot(a, "board-fa");
      await click(a, "e4");
      await a.waitForSelector(".ch-match > .turn:nth-child(3)");
      assert.match(await a.locator(".ch-history").innerText(), /1\. e4\s+\S+/);
      if (level === 2) {
        const moves = await a.locator(".ch-history").innerText();
        await click(a, "inspect");
        await a.waitForSelector('[data-chess="deeper"]:enabled', {
          timeout: 20000,
        });
        assert.equal(await a.locator(".rv-list button").count(), 2);
        await click(a, "back");
        assert.equal(await a.locator(".ch-history").innerText(), moves);
      }
      await click(a, "undo");
      assert.equal(await a.locator(".ch-history").innerText(), "");
      await click(a, "back");
      await click(a, "yes");
    }
    await click(a, "b");
    await click(a, "practice");
    await a.waitForSelector(".ch-match > .turn:nth-child(3)");
    assert.equal(
      await a.locator(".ch-grid button").first().getAttribute("data-chess"),
      "h1",
    );
    await click(a, "end");
    await click(a, "review");
    await a.waitForSelector('[data-chess="deeper"]:enabled', {
      timeout: 20000,
    });
    await click(a, "back");
    await a.waitForSelector('[data-chess="join"]:enabled');
    assert.equal(await a.locator(".ch-stats b").last().innerText(), "۰");
    await click(a, "stats-bot");
    await a.waitForSelector(".pf-summary");
    await click(a, "recent-0");
    await a.waitForSelector(".rv-list");
    await click(a, "back");
    await a.waitForSelector('.pf-summary [data-chess="stats-bot"].active');
    await click(a, "back");
    await at(a, "join").waitFor();
    await click(a, "join");
    await click(a, "cancel");
    await click(a, "join");
    await click(b, "join");
    for (const p of pages) await click(p, "ready");
    for (const p of pages) {
      await p.waitForSelector(".ch-grid");
      assert.equal(await at(p, "review").count(), 0);
      assert.equal(await at(p, "inspect").count(), 0);
    }
    const [w, k] = (await at(a, "a1").evaluate(
      (el) => el.parentNode.lastElementChild.dataset.chess === "h1",
    ))
      ? [a, b]
      : [b, a];
    await shot(b, "board-en");
    for (const [p, from, to] of [
      [w, "f2", "f3"],
      [k, "e7", "e5"],
      [w, "g2", "g4"],
      [k, "d8", "h4"],
    ]) {
      await p.waitForSelector(".ch-match > .turn:nth-child(3)");
      await click(p, from);
      await click(p, to);
      if (to === "h4") await p.waitForSelector(".final-position .last");
      else await p.waitForSelector('[data-chess="' + to + '"].last');
      if (to === "e5") {
        await w.reload();
        await w.click('[data-action="play-chess"]');
        await w.waitForSelector('[data-chess="e5"].last');
      }
    }
    for (const p of pages) {
      await p.waitForSelector(".finished");
      await shot(p, p === a ? "end-fa" : "end-en");
      await click(p, "review");
      await p.waitForSelector('[data-chess="deeper"]:enabled', {
        timeout: 20000,
      });
      await p.click(".rv-jump");
      await p.evaluate(() => window.scrollTo(0, 0));
      await shot(p, p === a ? "review-fa" : "review-en");
      await p.waitForSelector(".rv-mark .rv-blunder");
      assert.match(await p.locator(".rv-mark").innerText(), /M1/);
      assert.match(await at(p, "reply").innerText(), /Qh4#/);
      await click(p, "reply");
      await p.waitForSelector(".rv-board .check");
      await shot(p, p === a ? "reply-fa" : "reply-en");
      await click(p, "line");
      await click(p, "line");
      await p.waitForSelector(".rv-pv .active");
      await click(p, "line");
      await click(p, "last");
      await p.waitForSelector(".rv-mark .rv-best");
      assert.match(await p.locator(".rv-mark").innerText(), /Qh4#/);
      await click(p, "first");
      await click(p, "next");
      await click(p, "flip");
      const download = p.waitForEvent("download");
      await click(p, "pgn");
      const parsed = new Chess();
      parsed.loadPgn(await readFile(await (await download).path(), "utf8"));
      assert.equal(parsed.isCheckmate(), true);
      assert.equal(parsed.getHeaders().Result, "0-1");
      if (p === a) {
        await click(p, "deeper");
        await p.waitForSelector(".rv-list .rv-best", { timeout: 20000 });
      }
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await click(p, "back");
      await click(p, "lobby");
      await p.waitForSelector(".ch-stats");
      await click(p, "recent-0");
      await p.waitForSelector(".rv-list .rv-blunder");
      if (p === a) {
        await p.reload();
        await p.click('[data-action="play-chess"]');
        await click(p, "recent-0");
        await p.waitForSelector(".rv-list .rv-blunder", { timeout: 20000 });
      }
      await click(p, "back");
      assert.equal(
        await p.locator(".ch-stats b").first().innerText(),
        (p === w ? 1184 : 1216).toLocaleString(p === a ? "fa" : "en", {
          useGrouping: false,
        }),
      );
      assert.equal(await p.locator(".ch-line.me").count(), 1);
      await click(p, "stats-all");
      await p.waitForSelector(".pf-plot input");
      await shot(p, p === a ? "profile-fa" : "profile-en");
      const one = p === a ? "۱" : "1";
      assert.equal(
        await p
          .locator(
            p === w ? ".pf-counts .pf-losses b" : ".pf-counts .pf-wins b",
          )
          .innerText(),
        one,
      );
      const range = p.locator(".pf-plot input");
      await range.press("Home");
      assert.match(await p.locator(".pf-readout").innerText(), /1200|۱۲۰۰/);
      await range.press("End");
      assert.match(await p.locator(".pf-readout").innerText(), /16|۱۶/);
      await click(p, "stats-ranked");
      await p.waitForSelector('.pf-summary [data-chess="stats-ranked"].active');
      assert.equal(
        await p.locator('.rv-recent [data-chess^="recent-"]').count(),
        1,
      );
      await click(p, "back");
      await at(p, "join").waitFor();
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await click(p, "back");
      await p.waitForSelector('[data-action="play-cats"]');
    }
    // A previous release stored only the ten most recent games locally.
    await b.evaluate(() => {
      const key = "chess-reviews:guest:" + localStorage.chessKey.slice(0, 16);
      localStorage.setItem(
        key,
        JSON.stringify(
          Array.from({ length: 10 }, (_, i) => ({
            id: "practice-" + (100 + i),
            side: "w",
            level: 2,
            date: Date.now() - 86400000 * (i + 1),
            moves: ["e4", "e5"],
            result: null,
          })),
        ),
      );
    });
    await b.click('[data-action="play-chess"]');
    await click(b, "older");
    await at(b, "newer").waitFor();
    assert.equal(
      await b.locator('.rv-recent [data-chess^="recent-"]').count(),
      1,
    );
    await click(b, "newer");
    await at(b, "older").waitFor();
    assert.equal(
      await b.locator('.rv-recent [data-chess^="recent-"]').count(),
      10,
    );
    await b.locator(".rv-recent").evaluate((el) => el.scrollIntoView());
    await shot(b, "history-en");
    await b.route("**/api/chess", (route) =>
      route.request().postDataJSON().action === "savePractice"
        ? route.abort()
        : route.continue(),
    );
    await click(b, "practice");
    await click(b, "e2");
    await click(b, "e4");
    await b.waitForSelector(".ch-match > .turn:nth-child(3)");
    await b.unroute("**/api/chess");
    // Simulate closing the browser before ending a practice session.
    await b.reload();
    await b.click('[data-action="play-chess"]');
    await b.waitForSelector('[data-chess="older"]');
    await b.waitForSelector('[data-chess="syncHistory"]', {
      state: "detached",
    });
    await b.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("chess-reviews:")) localStorage.removeItem(key);
    });
    await b.reload();
    await b.click('[data-action="play-chess"]');
    await at(b, "older").waitFor();
    assert.match(await at(b, "recent-0").innerText(), /2 moves/);
    await click(b, "older");
    await at(b, "newer").waitFor();
    assert.equal(
      await b.locator('.rv-recent [data-chess^="recent-"]').count(),
      2,
    );
    await click(b, "recent-1");
    await b.waitForSelector(".rv-list");
    assert.equal(await b.locator(".rv-list button").count(), 2);
    console.log(
      "History migration, pagination, offline practice recovery and server storage passed",
    );
    for (const p of pages) {
      await p.goto(url);
      await p.click('[data-action="play-chess"]');
      await at(p, "makeLink").waitFor();
    }
    const userB = await b.locator(".cf small bdi").innerText();
    const target = Number(userB.slice(1));
    await click(a, "visit-" + target);
    await at(a, "challenge-" + target).waitFor();
    assert.equal(await a.locator(".rv-recent").count(), 0);
    assert.equal(await a.locator(".pf-summary nav").count(), 0);
    await shot(a, "public-profile");
    await click(a, "challenge-" + target);
    await at(a, "cancelInvite").waitFor();
    await b.waitForSelector('[data-chess^="declineInvite-"]', {
      timeout: 10000,
    });
    await shot(b, "challenge-en");
    await b.click('[data-chess^="declineInvite-"]');
    await at(a, "makeLink").waitFor();
    await a.fill(".cf-search input", target.toLocaleString("fa"));
    await click(a, "find");
    await click(a, "challenge-" + target);
    await b.waitForSelector('[data-chess^="acceptInvite-"]', {
      timeout: 10000,
    });
    await b.click('[data-chess^="acceptInvite-"]');
    for (const p of pages) await click(p, "ready");
    for (const p of pages) await p.waitForSelector(".ch-grid");
    await click(a, "end");
    await click(a, "yes");
    for (const p of pages) {
      await p.waitForSelector(".finished");
      assert.doesNotMatch(await p.locator(".finished").innerText(), /Elo|NaN/);
      await click(p, "lobby");
      await at(p, "makeLink").waitFor();
    }
    await click(a, "makeLink");
    const link = await a.locator(".cf input[readonly]").inputValue();
    assert.match(link, /#chessInvite=[a-f0-9]{48}$/);
    await shot(a, "link-fa");
    await b.goto(link);
    await b.waitForSelector('[data-chess^="acceptInvite-"]');
    assert.equal(await b.locator(".ch-grid").count(), 0);
    await b.click('[data-chess^="acceptInvite-"]');
    for (const p of pages) await click(p, "ready");
    for (const p of pages) await p.waitForSelector(".ch-grid");
    const first = (await a.locator(".ch-match > .turn:nth-child(3)").count())
      ? a
      : b;
    await click(first, "e2");
    await click(first, "e4");
    for (const p of pages) await p.waitForSelector('[data-chess="e4"].last');
    await click(b, "end");
    await click(b, "yes");
    for (const p of pages) {
      await click(p, "lobby");
      await at(p, "makeLink").waitFor();
      assert.equal(
        await p.locator(".ch-stats b").last().innerText(),
        p === a ? "۱" : "1",
      );
    }
    assert.match(await at(b, "recent-0").innerText(), /Friendly/);
    await b.goto("about:blank");
    await b.goto(link);
    await b.waitForSelector(".ch-note:has-text('unavailable')");
    assert.equal(await b.locator('[data-chess^="acceptInvite-"]').count(), 0);
    console.log(
      "Public player lookup, invitation decline and acceptance, single-use friend link and unrated play passed",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Chess practice, queue, two players, reload, mate, ratings and RTL passed",
    );
  } finally {
    for (const p of pages) await p.close();
  }
}
