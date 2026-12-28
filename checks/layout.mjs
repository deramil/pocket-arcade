import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

// Run against the same disposable local server as checks/browser.mjs.
export async function checkLayout(browser, url, dir) {
  mkdirSync(dir, { recursive: true });
  const errors = [];
  for (const lang of ["en", "fa"]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    const action = (key, kind = "action") =>
      p
        .locator("[data-" + kind + '="' + key + '"]')
        .first()
        .click();
    async function shot(name, widths = [320, 390]) {
      for (const width of widths) {
        await p.setViewportSize({
          width,
          height: width === 320 ? 568 : width === 390 ? 844 : 850,
        });
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(70);
        const overflow = await p.evaluate(() => {
          const out = [];
          if (document.documentElement.scrollWidth > innerWidth + 1)
            out.push("page");
          const grid = document.querySelector(".game-list");
          if (grid) {
            const tiles = grid.querySelectorAll(".tile");
            const bounds = grid.getBoundingClientRect();
            for (const tile of tiles) {
              const rect = tile.getBoundingClientRect();
              if (
                Math.abs(tile.offsetWidth - tiles[0].offsetWidth) > 1 ||
                Math.abs(tile.offsetHeight - tiles[0].offsetHeight) > 1 ||
                rect.left < bounds.left - 1 ||
                rect.right > bounds.right + 1
              )
                out.push(tile.className + " outside the shared tile size");
            }
          }
          for (const el of document.querySelectorAll(
            "button:not(.bg-point,.shelf,.bed,.hint-home), .ml-controls, .bg-seat, .ch-seat, .cf-search",
          )) {
            if (
              el.clientWidth > 0 &&
              el.scrollWidth > el.clientWidth + 3 &&
              !el.classList.contains("tool")
            )
              out.push(el.className + " " + el.textContent.slice(0, 30));
          }
          return out;
        });
        if (overflow.length) errors.push([lang, name, width, overflow]);
        await p.screenshot({
          path: join(dir, name + "-" + lang + "-" + width + ".png"),
          fullPage: true,
          animations: "disabled",
        });
      }
    }
    try {
      await p.goto(url);
      await p.selectOption("select", lang);
      await p.waitForSelector('html[lang="' + lang + '"] .game-list');
      await shot("home", [320, 390, 920, 921, 985, 1366]);
      await action("play-backgammon");
      await shot("modes", [320, 390, 1366]);
      await action("online", "bg");
      await p.waitForSelector(".live-entry");
      await shot("online");
      await action("back", "live");
      await action("local", "bg");
      await shot("board");
      await action("back", "bg");
      await action("back", "bg");
      await action("play-chess");
      await p.waitForSelector('[data-chess="join"]:enabled');
      await shot("chess", [320, 390, 1366]);
      await action("back", "chess");
      await action("play-cats");
      await shot("room");
      for (const modal of ["settings", "album", "daily", "bank", "shop"]) {
        await action(modal);
        await shot(modal);
        await action("close");
      }
      await action("levels");
      await shot("levels");
      await action("level-1");
      await shot("game");
    } finally {
      await p.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log("Persian and English layout checks passed");
}
