import { respond } from "./bot.js";
import { createRooms } from "./room-service.js";
import { attachRoomSocket } from "./room-socket.js";
import { wallet, update } from "./public/rewards.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHmac, timingSafeEqual } from "node:crypto";
import { valid, total } from "./public/game.js";
import { languages } from "./public/lang.js";
const {
  BOT_TOKEN: token,
  APP_URL: url,
  PORT = 3000,
  HOST = "127.0.0.1",
} = process.env;
const db = new DatabaseSync("arcade.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY, lang TEXT DEFAULT 'en', completed INTEGER DEFAULT 0)",
);
db.exec(
  "CREATE TABLE IF NOT EXISTS wallets(id INTEGER PRIMARY KEY, data TEXT NOT NULL)",
);
function profile(id, lang) {
  db.prepare("INSERT OR IGNORE INTO players(id) VALUES(?)").run(id);
  if (typeof lang === "string" && Object.hasOwn(languages, lang))
    db.prepare("UPDATE players SET lang=? WHERE id=?").run(lang, id);
  return db.prepare("SELECT lang,completed FROM players WHERE id=?").get(id);
}
function identity(raw) {
  if (!token) return;
  let p = new URLSearchParams(raw),
    hash = Buffer.from(p.get("hash") || "", "hex");
  p.delete("hash");
  let secret = createHmac("sha256", "WebAppData").update(token).digest();
  let expected = createHmac("sha256", secret)
    .update(
      [...p]
        .map(([k, v]) => k + "=" + v)
        .sort()
        .join("\n"),
    )
    .digest();
  if (
    hash.length !== 32 ||
    !timingSafeEqual(expected, hash) ||
    !(Math.abs(Date.now() / 1000 - Number(p.get("auth_date"))) < 86400)
  )
    return;
  return JSON.parse(p.get("user")).id;
}
let telegramInviteBase;
const rooms = createRooms(db, identity, Date.now, (kind) =>
  telegramInviteBase ? telegramInviteBase + kind + "_" : null,
);
setInterval(rooms.sweep, 500).unref();
const contentTypes = {
  mp3: "audio/mpeg",
  woff2: "font/woff2",
  txt: "text/plain; charset=utf-8",
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
  mp4: "video/mp4",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  html: "text/html; charset=utf-8",
};
const assets = new Map(
  [
    "index.html",
    "ui.js",
    "lobby.js",
    "lobby.css",
    "ludo.js",
    "ludo-ui.js",
    "ludo-board.js",
    "ludo.css",
    "ludo.webp",
    "ludo-sw.js",
    "ludo-offline.html",
    "ludo-offline.js",
    "hokm.js",
    "hokm-ui.js",
    "hokm-views.js",
    "hokm-sound.js",
    "hokm-riffle.mp3",
    "hokm-toss.mp3",
    "hokm-shuffle.js",
    "hokm.css",
    "hokm.webp",
    "hokm-court.webp",
    "hokm-back.webp",
    "hokm-cards.js",
    "hokm-motion.js",
    "hokm-deal.js",
    "arcade.webp",
    "prizes.webp",
    "board-covers.webp",
    "arena-art.js",
    "arena.css",
    "cafe.css",
    "outfit.woff2",
    "outfit-license.txt",
    "vazirmatn.woff2",
    "vazirmatn-license.txt",
    "backgammon.js",
    "backgammon-sound.js",
    "bg-throw-a.mp3",
    "bg-throw-b.mp3",
    "bg-place-a.mp3",
    "bg-place-b.mp3",
    "bg-hit.mp3",
    "bg-tray.mp3",
    "backgammon-ui.js",
    "backgammon-live.js",
    "backgammon.css",
    "chess-ui.js",
    "chess-review.js",
    "chess-history.js",
    "chess-profile.js",
    "chess-profile.css",
    "room-friends.js",
    "room-friends.css",
    "room-client.js",
    "match-lobby.js",
    "match-lobby.css",
    "match-settings.js",
    "room-chat.js",
    "room-audio.js",
    "room-online.css",
    "chess-analysis.js",
    "chess-review.css",
    "chess-rules.js",
    "chess-bot.js",
    "chess-art.js",
    "chess.css",
    "game.js",
    "cat-levels.js",
    "lang.js",
    "art.js",
    "style.css",
    "room.js",
    "room.css",
    "cats.css",
    "cats.js",
    "rewards.js",
    "kittens.webp",
    "leap.webp",
    "parcel.webp",
    "knit.webp",
    "perch.webp",
    "hut.webp",
    "thread.webp",
    "basket.webp",
    "arrow.webp",
    "shuffle.webp",
    "spool.webp",
    "trophy.webp",
    "cat-box.webp",
    "cat-walk.webp",
    "garden.webp",
    "room.mp4",
    "room.jpg",
  ].map((f) => [
    "/" + f,
    readFileSync(new URL("./public/" + f, import.meta.url)),
  ]),
);
assets.set(
  "/nobat-client.js",
  readFileSync(new URL(import.meta.resolve("@deramil/nobat/client"))),
);
assets.set(
  "/chess.js",
  readFileSync(
    new URL("./node_modules/chess.js/dist/esm/chess.js", import.meta.url),
  ),
);
const engine = "stockfish-17.1-lite-single-03e3232";
const engineFiles = new Map([
  ["/" + engine + ".js", ["src/" + engine + ".js", "text/javascript"]],
  ["/" + engine + ".wasm", ["src/" + engine + ".wasm", "application/wasm"]],
  ["/stockfish-license.txt", ["Copying.txt", "text/plain"]],
]);
const server = createServer(async (req, res) => {
  try {
    let path = req.url.split("?")[0];
    if (engineFiles.has(path)) {
      const [file, type] = engineFiles.get(path);
      if (!assets.has(path))
        assets.set(
          path,
          readFileSync(
            new URL("./node_modules/stockfish/" + file, import.meta.url),
          ),
        );
      return res
        .writeHead(200, {
          "Content-Type": type,
          "Cache-Control": "public, max-age=31536000, immutable",
        })
        .end(assets.get(path));
    }
    if ((path === "/api" || path === "/api/chess") && req.method === "POST") {
      let raw = "";
      req.setEncoding("utf8");
      for await (let chunk of req) {
        raw += chunk;
        if (raw.length > 50000) throw Error();
      }
      const body = JSON.parse(raw);
      if (path === "/api/chess") return rooms.handle(body, res);
      let { auth, lang, stage, moves, action, item } = body,
        id = identity(auth);
      if (!Number.isSafeInteger(id)) return res.writeHead(401).end();
      let player = profile(id);
      const w = wallet(
        JSON.parse(
          db.prepare("SELECT data FROM wallets WHERE id=?").get(id)?.data ||
            "{}",
        ),
        player.completed,
      );
      if (!["claim", "bank", "equip"].includes(action)) action = null;
      if (stage !== undefined) {
        if (
          !Number.isInteger(stage) ||
          stage < 1 ||
          stage > Math.min(total, player.completed + 1) ||
          !valid(stage, moves)
        )
          return res.writeHead(422).end();
        action = stage > player.completed ? "win" : null;
      }
      db.exec("BEGIN");
      try {
        if (lang !== undefined) profile(id, lang);
        if (stage !== undefined)
          db.prepare(
            "UPDATE players SET completed=max(completed,?) WHERE id=?",
          ).run(stage, id);
        const state = update(w, action, item);
        db.prepare("INSERT OR REPLACE INTO wallets VALUES(?,?)").run(
          id,
          JSON.stringify(w),
        );
        db.exec("COMMIT");
        return res
          .writeHead(200, {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          })
          .end(JSON.stringify({ ...profile(id), ...state }));
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw e;
      }
    }
    if (path === "/") path = "/index.html";
    res.setHeader("Cache-Control", "no-cache");
    if (!assets.has(path)) return res.writeHead(404).end();
    if (path === "/room.mp4") {
      const bytes = assets.get(path);
      res.setHeader("Accept-Ranges", "bytes");
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (range) {
        const start = Number(range[1]),
          end = Math.min(
            bytes.length - 1,
            Number(range[2] || bytes.length - 1),
          );
        if (start > end) return res.writeHead(416).end();
        return res
          .writeHead(206, {
            "Content-Type": "video/mp4",
            "Content-Length": end - start + 1,
            "Content-Range": "bytes " + start + "-" + end + "/" + bytes.length,
          })
          .end(bytes.subarray(start, end + 1));
      }
    }
    res
      .writeHead(200, {
        "Content-Type": contentTypes[path.split(".").at(-1)],
      })
      .end(assets.get(path));
  } catch {
    res.writeHead(400).end();
  }
});
attachRoomSocket(server, rooms);
server.listen(Number(PORT), HOST, function () {
  console.log("Pocket Arcade http://" + HOST + ":" + this.address().port);
});
async function api(method, data) {
  let response = await fetch(
    "https://api.telegram.org/bot" + token + "/" + method,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(40000),
    },
  );
  let body = await response.json();
  if (!body.ok) throw Error(method);
  return body.result;
}
async function poll() {
  let offset = 0,
    ready = false;
  while (true)
    try {
      if (!ready) {
        const me = await api("getMe", {});
        telegramInviteBase =
          "https://t.me/" +
          me.username +
          "?" +
          (me.has_main_web_app ? "startapp" : "start") +
          "=";
        await api("setChatMenuButton", {
          menu_button: { type: "web_app", text: "Play", web_app: { url } },
        });
        for (let [lang, t] of Object.entries(languages))
          await api("setMyCommands", {
            language_code: lang === "en" ? "" : lang,
            commands: [
              { command: "start", description: t.open },
              { command: "stats", description: t.stats },
              { command: "language", description: t.language },
            ],
          });
        ready = true;
      }
      for (let u of await api("getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"],
      })) {
        offset = u.update_id + 1;
        await respond(u, { api, profile, url });
      }
    } catch {
      console.warn(
        "Telegram request failed. Check token, URL, network and polling configuration.",
      );
      await new Promise((r) => setTimeout(r, 4000));
    }
}
if (token && url?.startsWith("https://")) poll();
else console.log("Bot offline. Configure BOT_TOKEN and HTTPS APP_URL.");
