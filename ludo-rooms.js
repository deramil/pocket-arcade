import { randomBytes, randomInt } from "node:crypto";
import {
  startLudo,
  playLudo,
  botLudo,
  automaticLudo,
  validLudoSettings,
} from "./public/ludo.js";

const lease = 30000;
const roll = () => randomInt(1, 7);

export function createLudoRooms({
  db,
  player,
  room,
  notify,
  now,
  queue,
  invites,
  telegramLink,
}) {
  // A null token is a public queue. Private links work for every vacant seat
  // until the game starts, then the lobby record is removed.
  db.exec(`CREATE TABLE IF NOT EXISTS ludo_lobbies(
    room INTEGER PRIMARY KEY, pool TEXT, n INTEGER, mode TEXT, token TEXT UNIQUE
  )`);
  const busy = (p) => queue.get(p.id)?.kind || invites.outgoing(p.id)?.kind;
  function state(p, g) {
    const base = { id: p.id, kind: "ludo", now: now() };
    if (g?.kind !== "ludo") return { ...base, other: g?.kind || busy(p) };
    const { id, n, mode, version, phase, seats, deadline, search, board } = g;
    const game = {
      id,
      n,
      mode,
      teams: !!g.teams,
      version,
      phase,
      seats,
      deadline,
      search,
      board,
      seat: seats.indexOf(p.id),
    };
    if (g.finalSeats) game.seats = g.finalSeats;
    if (phase === "lobby" && !search && game.seat === 0) {
      game.token = db
        .prepare("SELECT token FROM ludo_lobbies WHERE room=?")
        .get(id).token;
      if (p.pool === "telegram") base.linkBase = telegramLink("ludo");
    }
    return { ...base, game };
  }
  function transaction(fn) {
    const changed = new Set();
    db.exec("BEGIN");
    let issue;
    try {
      issue = fn(changed);
      db.exec(issue ? "ROLLBACK" : "COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    if (!issue) for (const id of changed) if (id) notify(id);
    return issue;
  }
  function save(g, changed) {
    g.version++;
    db.prepare("UPDATE rooms SET data=?,deadline=? WHERE id=?").run(
      JSON.stringify(g),
      g.deadline,
      g.id,
    );
    for (const id of g.seats) changed.add(id);
  }
  function release(g, id, changed) {
    db.prepare("UPDATE room_players SET game=NULL WHERE id=? AND game=?").run(
      id,
      g.id,
    );
    g.seats[g.seats.indexOf(id)] = null;
    if (g.seen) delete g.seen[id];
    changed.add(id);
  }
  function close(g, changed) {
    for (const id of g.seats) if (id) release(g, id, changed);
    db.prepare("DELETE FROM ludo_lobbies WHERE room=?").run(g.id);
    db.prepare("DELETE FROM rooms WHERE id=?").run(g.id);
  }
  function schedule(g) {
    if (g.board.winner !== null) {
      g.phase = "finished";
      g.finalSeats = [...g.seats];
      g.deadline = now() + 600000;
    } else {
      const human = g.seats[g.board.turn];
      g.deadline =
        now() + (human ? (automaticLudo(g.board)?.delay ?? 30000) : 1150);
    }
  }
  function start(g) {
    db.prepare("DELETE FROM ludo_lobbies WHERE room=?").run(g.id);
    delete g.seen;
    g.search = false;
    g.phase = "playing";
    g.board = startLudo(g.n, g.mode, g.teams);
    g.board.turn = randomInt(g.n);
    g.misses = Array(g.n).fill(0);
    schedule(g);
  }
  function join(g, p, changed) {
    for (const i of invites.clear(p.id, p.id)) {
      changed.add(i.host);
      changed.add(i.target);
    }
    db.prepare("UPDATE room_players SET game=? WHERE id=?").run(g.id, p.id);
    // The host can invite their partner first, before sharing with opponents.
    const seat =
      g.teams && !g.search
        ? [0, 2, 1, 3].find((s) => g.seats[s] === null)
        : g.seats.indexOf(null);
    g.seats[seat] = p.id;
    if (g.search) g.seen[p.id] = now();
    if (g.seats.every(Boolean)) start(g);
    save(g, changed);
  }
  function lookup(p, token) {
    if (typeof token !== "string") return;
    const row = db
      .prepare("SELECT room FROM ludo_lobbies WHERE token=? AND pool=?")
      .get(token, p.pool);
    if (!row) return;
    const g = room(row.room);
    if (g.deadline > now() && g.seats.includes(null)) return g;
  }
  function enter(p, cmd, changed) {
    const { action, n, mode, teams = false } = cmd;
    if (action === "accept") {
      const g = lookup(p, cmd.token);
      if (!g) return "invalidLink";
      return join(g, p, changed);
    }
    if (
      !["join", "create"].includes(action) ||
      !validLudoSettings(n, mode, teams)
    )
      return "invalid";
    const search = action === "join";
    const lobbyMode = teams ? mode + "-teams" : mode;
    if (search) {
      const row = db
        .prepare(
          `SELECT room FROM ludo_lobbies JOIN rooms ON rooms.id=room
        WHERE token IS NULL AND pool=? AND n=? AND mode=? AND deadline>? ORDER BY room LIMIT 1`,
        )
        .get(p.pool, n, lobbyMode, now());
      if (row) return join(room(row.room), p, changed);
    }
    const id = db
      .prepare("INSERT INTO rooms(data) VALUES('{}')")
      .run().lastInsertRowid;
    db.prepare("INSERT INTO ludo_lobbies VALUES(?,?,?,?,?)").run(
      id,
      p.pool,
      n,
      lobbyMode,
      search ? null : randomBytes(24).toString("hex"),
    );
    join(
      {
        id,
        n,
        mode,
        teams,
        kind: "ludo",
        version: 0,
        seats: Array(n).fill(null),
        phase: "lobby",
        search,
        seen: {},
        deadline: now() + (search ? lease : 600000),
      },
      p,
      changed,
    );
  }
  function expire(g) {
    if (g.deadline > now()) return false;
    transaction((changed) => {
      if (g.phase === "lobby" && g.search) {
        for (const id of g.seats)
          if (id && g.seen[id] + lease <= now()) release(g, id, changed);
        g.deadline = Math.min(...Object.values(g.seen)) + lease;
      } else if (g.phase === "playing") {
        const b = g.board,
          seat = b.turn,
          id = g.seats[seat];
        const automatic = id && automaticLudo(b);
        if (id && !automatic && ++g.misses[seat] >= 2) release(g, id, changed);
        playLudo(b, seat, automatic?.move ?? botLudo(b), roll);
        // A missed roll gets an automatic move as well.
        if (id && b.die) playLudo(b, seat, botLudo(b), roll);
        schedule(g);
      } else return close(g, changed);
      if (!g.seats.some(Boolean)) return close(g, changed);
      save(g, changed);
    });
    return true;
  }
  function renew(id) {
    const row = db
      .prepare(
        `SELECT data FROM rooms r JOIN ludo_lobbies l ON r.id=l.room
      JOIN room_players p ON p.game=r.id WHERE p.id=? AND token IS NULL AND deadline>?`,
      )
      .get(id, now());
    if (!row) return;
    const g = JSON.parse(row.data);
    g.seen[id] = now();
    g.deadline = Math.min(...Object.values(g.seen)) + lease;
    db.prepare("UPDATE rooms SET data=?,deadline=? WHERE id=?").run(
      JSON.stringify(g),
      g.deadline,
      g.id,
    );
  }
  function act(p, g, cmd, changed) {
    if (!g) return enter(p, cmd, changed);
    const seat = g.seats.indexOf(p.id);
    if (seat < 0 || cmd.game !== g.id) return "invalid";
    if (cmd.action === "leave") {
      if (g.phase === "lobby" && !g.search && seat === 0)
        return close(g, changed);
      release(g, p.id, changed);
      if (!g.seats.some(Boolean)) return close(g, changed);
      if (g.phase === "playing" && g.board.turn === seat) schedule(g);
      if (g.search) g.deadline = Math.min(...Object.values(g.seen)) + lease;
    } else if (g.version !== cmd.version) return "stale";
    else if (g.phase === "playing" && playLudo(g.board, seat, cmd, roll)) {
      g.misses[seat] = 0;
      schedule(g);
    } else if (
      g.phase === "lobby" &&
      !g.search &&
      seat === 0 &&
      cmd.action === "bots"
    )
      start(g);
    else return "invalid";
    save(g, changed);
  }
  function command(p, g, cmd) {
    let issue, preview;
    if ((g && g.kind !== "ludo") || busy(p)) issue = "busy";
    else if (g && expire(g)) {
      // An automatic move can land between the leave tap and the next sweep.
      // A departure is independent of the board version, unlike a move.
      if (cmd.action === "leave" && g.seats.includes(p.id))
        issue = transaction((changed) => act(p, g, cmd, changed));
      else issue = "stale";
    } else if (cmd.action === "status") renew(p.id);
    else if (cmd.action === "openLink") {
      const target = !g && lookup(p, cmd.token);
      if (!target) issue = "invalidLink";
      else
        preview = {
          n: target.n,
          mode: target.mode,
          teams: !!target.teams,
          host: target.seats[0],
          token: cmd.token,
        };
    } else issue = transaction((changed) => act(p, g, cmd, changed));
    p = player(p.id);
    return { ...state(p, p.game ? room(p.game) : null), issue, preview };
  }
  return { state, command, expire, renew };
}
