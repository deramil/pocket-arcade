import { randomInt, createHash } from "node:crypto";
import { createInvites } from "./room-invites.js";
import { createHokmRooms } from "./hokm-rooms.js";
import { createLudoRooms } from "./ludo-rooms.js";
import { chessAdapter } from "./chess-online.js";
import { backgammonAdapter } from "./backgammon-online.js";
import {
  deadline,
  prepare,
  lobbyAction,
  startHand,
  spend,
} from "./match-clock.js";
import { settingsFor } from "./public/match-settings.js";

const lease = 25000;

function migrate(db) {
  db.exec("BEGIN");
  try {
    const exists = (name) =>
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
        .get(name);
    if (exists("chess_players"))
      db.exec("ALTER TABLE chess_players RENAME TO room_players");
    if (exists("chess_games"))
      db.exec("ALTER TABLE chess_games RENAME TO rooms");
    if (exists("chess_invites"))
      db.exec(`
      ALTER TABLE chess_invites RENAME TO room_invites;
      ALTER TABLE room_invites ADD COLUMN kind TEXT NOT NULL DEFAULT 'chess';
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS room_players(
        id INTEGER PRIMARY KEY, account TEXT UNIQUE NOT NULL, pool TEXT NOT NULL,
        elo INTEGER DEFAULT 1200, played INTEGER DEFAULT 0, game INTEGER
      );
      CREATE INDEX IF NOT EXISTS chess_ranks ON room_players(pool,elo DESC);
      CREATE TABLE IF NOT EXISTS rooms(
        id INTEGER PRIMARY KEY, deadline INTEGER, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS room_deadline ON rooms(deadline);
      COMMIT;
    `);
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function createRooms(
  db,
  identity,
  now = Date.now,
  telegramLink = () => null,
) {
  migrate(db);
  const games = new Map([
    ["chess", chessAdapter(db)],
    ["backgammon", backgammonAdapter],
  ]);
  const queue = new Map(),
    listeners = new Set();
  const notify = (id) => {
    for (const listener of listeners) listener(id);
  };
  const player = (id) =>
    db.prepare("SELECT * FROM room_players WHERE id=?").get(id);
  const invites = createInvites(db, player, queue, notify, now);
  const decode = (data) => {
    const g = { kind: "chess", ...JSON.parse(data) };
    // Games already in progress before lobbies existed keep their original clocks.
    if (!g.phase) {
      g.phase = g.result ? "finished" : "playing";
      g.settings = { seconds: 300, target: 1, increment: 0 };
      if (g.kind === "backgammon") {
        g.scores = { w: 0, b: 0 };
        g.hands = [];
        if (g.result?.reason === "off") {
          g.scores[g.result.winner] = g.result.points;
          g.hands.push({ ...g.result, at: g.endedAt ?? g.at });
        }
      }
    }
    return g;
  };
  const room = (id) =>
    decode(db.prepare("SELECT data FROM rooms WHERE id=?").get(id).data);
  const context = {
    db,
    player,
    room,
    notify,
    now,
    queue,
    invites,
    telegramLink,
  };
  const hokm = createHokmRooms(context);
  const multiplayer = new Map([
    ["hokm", hokm],
    ["ludo", createLudoRooms(context)],
  ]);
  function login({ auth, guest }) {
    let pool, account;
    if (auth) {
      const id = identity(auth);
      if (!Number.isSafeInteger(id)) return;
      pool = "telegram";
      account = "tg:" + id;
    } else if (typeof guest === "string" && /^[a-f0-9]{64}$/.test(guest)) {
      pool = "guest";
      account = createHash("sha256").update(guest).digest("hex");
    } else return;
    db.prepare(
      "INSERT OR IGNORE INTO room_players(account,pool) VALUES(?,?)",
    ).run(account, pool);
    return db
      .prepare("SELECT id FROM room_players WHERE account=?")
      .get(account).id;
  }
  function save(g, result) {
    const affected = new Set([g.w.id, g.b.id]);
    db.exec("BEGIN");
    try {
      if (!g.id) {
        for (const { host, target } of invites.clear(g.w.id, g.b.id)) {
          affected.add(host);
          if (target) affected.add(target);
        }
        g.id = db
          .prepare("INSERT INTO rooms(data) VALUES('{}')")
          .run().lastInsertRowid;
        db.prepare("UPDATE room_players SET game=? WHERE id IN (?,?)").run(
          g.id,
          g.w.id,
          g.b.id,
        );
      }
      if (result) {
        g.phase = "finished";
        g.result = result;
        g.endedAt = now();
        games.get(g.kind).finish?.(g);
      }
      g.version++;
      db.prepare("UPDATE rooms SET data=?,deadline=? WHERE id=?").run(
        JSON.stringify(g),
        deadline(g),
        g.id,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    queue.delete(g.w.id);
    queue.delete(g.b.id);
    for (const id of affected) notify(id);
  }
  function match(a, b, time, friendly, kind, previousSettings) {
    const adapter = games.get(kind);
    const seat = (p) => ({ id: p.id, ...adapter.seat?.(p) });
    const [w, black] = previousSettings || randomInt(2) ? [a, b] : [b, a];
    const game = {
      kind,
      friendly,
      w: seat(w),
      b: seat(black),
      createdAt: time,
      version: 0,
      ...adapter.initial?.(),
    };
    prepare(game, previousSettings);
    save(game);
  }
  function join(p, kind, time) {
    let rival,
      best = Infinity;
    for (const q of queue.values()) {
      if (q.seen + lease <= time) {
        queue.delete(q.id);
        notify(q.id);
        continue;
      }
      if (q.id === p.id || q.pool !== p.pool || q.kind !== kind) continue;
      const distance = games.get(kind).distance?.(p, q) ?? 0;
      if (distance < best) {
        best = distance;
        rival = q;
      }
    }
    if (rival) return match(p, rival, time, false, kind);
    queue.set(p.id, { ...p, kind, seen: time });
    notify(p.id);
  }
  function expire(g, time) {
    if (multiplayer.has(g.kind)) return multiplayer.get(g.kind).expire(g);
    if (deadline(g) === null || time < deadline(g)) return false;
    if (g.phase === "interval") {
      startHand(g, games.get(g.kind), g.nextAt);
      if (time < deadline(g)) {
        save(g);
        return true;
      }
    }
    g[g.turn].ms = 0;
    g.at = time;
    save(g, {
      reason: "timeout",
      winner: g.turn === "w" ? "b" : "w",
    });
    return true;
  }
  function sweep() {
    invites.sweep();
    const time = now();
    for (const [id, q] of queue)
      if (q.seen + lease <= time) {
        queue.delete(id);
        notify(id);
      }
    for (const row of db
      .prepare("SELECT data FROM rooms WHERE deadline<=?")
      .all(time))
      expire(decode(row.data), time);
  }
  function renew(id, kind) {
    if (multiplayer.has(kind)) return multiplayer.get(kind).renew(id);
    const q = queue.get(id);
    if (q && q.kind === kind && q.seen + lease > now()) q.seen = now();
  }
  function disconnected(id, roomId) {
    if (!roomId || player(id)?.game !== roomId) return;
    const g = room(roomId);
    if (g.phase !== "lobby" || multiplayer.has(g.kind)) return;
    const side = g.w.id === id ? "w" : "b";
    if (!g.ready[side]) return;
    g.ready[side] = false;
    save(g);
  }
  // Lobby cancellation releases both seats. After a result each player can
  // leave independently, even if the other has already joined a new game.
  function leave(g, side) {
    const leaving = side ? [g[side].id] : [g.w.id, g.b.id];
    if (side) {
      delete g.rematch;
      g.left = true;
    } else g.phase = "cancelled";
    g.version++;
    db.exec("BEGIN");
    try {
      const clear = db.prepare(
        "UPDATE room_players SET game=NULL WHERE id=? AND game=?",
      );
      for (const id of leaving) clear.run(id, g.id);
      db.prepare("UPDATE rooms SET data=? WHERE id=?").run(
        JSON.stringify(g),
        g.id,
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    for (const id of [g.w.id, g.b.id]) {
      if (leaving.includes(id) || player(id).game === g.id) notify(id);
    }
    return true;
  }
  function afterGame(g, side, body, time) {
    const other = side === "w" ? "b" : "w";
    const rival = player(g[other].id);
    if (body.action === "dismiss") return leave(g, side);
    if (g.left || rival.game !== g.id || body.version !== g.version)
      return false;
    if (body.action === "rematch" && !g.rematch) {
      g.rematch = side;
      delete g.declined;
    } else if (body.action === "cancelRematch" && g.rematch === side)
      delete g.rematch;
    else if (body.action === "declineRematch" && g.rematch === other) {
      delete g.rematch;
      g.declined = side;
    } else if (body.action === "acceptRematch" && g.rematch === other) {
      match(
        player(g.b.id),
        player(g.w.id),
        time,
        g.friendly,
        g.kind,
        settingsFor(g.kind, g.settings.seconds, g.settings.target),
      );
      return true;
    } else return false;
    save(g);
    return true;
  }
  function play(g, id, body, time) {
    if (g.id !== body.game) return false;
    const side = g.w.id === id ? "w" : "b";
    const adapter = games.get(g.kind);
    if (g.result) return afterGame(g, side, body, time);
    if (g.phase === "lobby") {
      if (body.action === "leaveLobby") return leave(g);
      if (!lobbyAction(g, side, body, time, adapter)) return false;
      save(g);
      return true;
    }
    if (g.version !== body.version || g.phase !== "playing") return false;
    // expire() has already rejected a move at or past the deadline.
    const turn = g.turn;
    spend(g, turn, time);
    const result =
      body.action === "resign"
        ? { reason: "resign", winner: side === "w" ? "b" : "w" }
        : adapter.act(g, side, body);
    if (result === false) return false;
    g[turn].ms += adapter.bonus?.(g, body, result) ?? 0;
    if (result && adapter.continueMatch?.(g, result, time)) save(g);
    else save(g, result);
    return true;
  }
  function summary(id) {
    const p = player(id);
    const g = p.game ? room(p.game) : null;
    return {
      active: g?.kind || queue.get(id)?.kind || invites.outgoing(id)?.kind,
      room: g && !g.result ? g.id : null,
      invitations: [
        ...new Set(invites.inbox(id).map((i) => i.kind)),
        ...(hokm.inbox(id).length ? ["hokm"] : []),
      ],
    };
  }
  function state(id, kind, body = {}) {
    const p = player(id);
    if (multiplayer.has(kind)) return multiplayer.get(kind).state(p, p.game ? room(p.game) : null);
    const { pool } = p;
    const base = { id, now: now(), kind, ...games.get(kind).stats?.(p) };
    const game = p.game ? room(p.game) : null;
    const q = queue.get(id);
    const outgoing = invites.outgoing(id);
    if (game?.kind === kind)
      return {
        ...base,
        key: game.id + "-" + game.version,
        side: game.w.id === id ? "w" : "b",
        game,
      };
    if (q?.kind === kind) return { ...base, key: "queue" };
    if (outgoing?.kind === kind)
      return {
        ...base,
        key: "invite",
        outgoing,
        linkBase: pool === "telegram" ? telegramLink(kind) : null,
      };
    const mode =
      body.action === "profile"
        ? ["ranked", "bot"].includes(body.mode)
          ? body.mode
          : "all"
        : undefined;
    return {
      ...base,
      key: "lobby",
      other: game?.kind || q?.kind || outgoing?.kind,
      incoming: invites.inbox(id).filter((i) => i.kind === kind),
      ...games.get(kind).lobby?.(p, body.cursor, mode),
    };
  }
  function command(id, kind, body) {
    if (multiplayer.has(kind)) {
      const p = player(id);
      return multiplayer.get(kind).command(p, p.game ? room(p.game) : null, body);
    }
    const adapter = games.get(kind);
    if (!adapter) throw Error("Unknown game");
    const { action, target } = body;
    const p = player(id);
    const time = now();
    let issue,
      preview,
      visitor,
      rejected = false;
    const g = p.game ? room(p.game) : null;
    const other = g?.kind || queue.get(id)?.kind || invites.outgoing(id)?.kind;
    if (action === "inbox")
      return {
        incoming: invites.inbox(id).filter((i) => i.kind === kind),
        changed: !!other,
      };
    if (action === "savePractice")
      return { saved: !!adapter.practice?.(id, body.record) };
    if (
      other &&
      other !== kind &&
      !["status", "visit", "profile", "history"].includes(action)
    )
      issue = "unavailable";
    else if (g && g.kind === kind) {
      if (!expire(g, time) && !["status", "cancel", "join"].includes(action))
        rejected = !play(g, id, body, time);
    } else if (action === "challenge" || action === "makeLink") {
      invites.sweep();
      issue =
        action === "challenge" && !Number.isSafeInteger(target)
          ? "notFound"
          : invites.create(p, action === "challenge" ? target : null, kind);
    } else if (
      ["acceptInvite", "declineInvite", "cancelInvite"].includes(action)
    ) {
      issue = invites.respond(p, body, match, kind);
    } else if (action === "openLink") {
      const found = invites.lookup(p, body.token, kind);
      if (found && found.entry.target === null) preview = found.entry;
      else issue = "invalidLink";
    } else if (action === "visit") {
      const rival = Number.isSafeInteger(target) && player(target);
      if (!rival || rival.id === p.id || rival.pool !== p.pool)
        issue = "notFound";
      else visitor = adapter.visit?.(rival) ?? { id: rival.id };
    } else if (action === "join") {
      if (invites.outgoing(id)) issue = "unavailable";
      else join(p, kind, time);
    } else if (action === "cancel") {
      queue.delete(id);
      notify(id);
    } else if (action === "status") renew(id, kind);
    else if (!["profile", "history"].includes(action)) rejected = true;
    return { ...state(id, kind, body), rejected, issue, visitor, preview };
  }
  // HTTP compatibility for existing chess clients and offline practice uploads.
  function handle(body, res) {
    const id = login(body);
    if (!id) return res.writeHead(401).end();
    const data = command(id, "chess", body);
    res
      .writeHead(data.saved === false ? 422 : 200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(data));
  }
  return {
    login,
    command,
    summary,
    state,
    renew,
    disconnected,
    sweep,
    handle,
    supports: (kind) => multiplayer.has(kind) || games.has(kind),
    subscribe: (fn) => listeners.add(fn),
  };
}
