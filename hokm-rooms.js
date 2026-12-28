import { randomBytes, randomInt } from "node:crypto";
import {
  startHokm,
  viewHokm,
  moveHokm,
  botHokm,
  advanceHokm,
  pauseMs,
  dealPlan,
} from "./public/hokm.js";

const lifetime = 600000,
  lease = 30000;
const seated = (g) => g.seats.filter(Boolean);

// Shares the existing account lock, room sequence and deadline sweep. No chat channel.
export function createHokmRooms({
  db,
  player,
  room,
  notify,
  now,
  invites,
  queue,
  telegramLink,
}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hokm_invites(
      room INTEGER PRIMARY KEY, token TEXT UNIQUE, host INTEGER, target INTEGER,
      seat INTEGER, n INTEGER, expires INTEGER
    );
    CREATE INDEX IF NOT EXISTS hokm_target ON hokm_invites(target);
    CREATE TABLE IF NOT EXISTS hokm_queue(
      room INTEGER PRIMARY KEY, pool TEXT, n INTEGER, since INTEGER
    );
  `);
  const inbox = (id) =>
    db
      .prepare(
        "SELECT host,n,token,seat FROM hokm_invites WHERE target=? AND expires>?",
      )
      .all(id, now());
  const invitation = (g) =>
    db.prepare("SELECT * FROM hokm_invites WHERE room=?").get(g.id);
  function lookup(p, token) {
    if (typeof token !== "string") return;
    const i = db
      .prepare("SELECT * FROM hokm_invites WHERE token=? AND expires>?")
      .get(token, now());
    if (
      i &&
      (!i.target || i.target === p.id) &&
      i.host !== p.id &&
      player(i.host).pool === p.pool
    )
      return i;
  }

  function state(p, g) {
    const base = { id: p.id, kind: "hokm", now: now() };
    if (!g || g.kind !== "hokm")
      return {
        ...base,
        other: g?.kind || queue.get(p.id)?.kind || invites.outgoing(p.id)?.kind,
        incoming: inbox(p.id),
      };
    const { id, version, phase, seats, deadline, n, search } = g;
    const seat = seats.indexOf(p.id);
    const game = { id, version, phase, seats, seat, deadline, n, search };
    if (g.dealUntil > now()) game.dealUntil = g.dealUntil;
    if (g.board) game.board = viewHokm(g.board, seat);
    if (phase === "lobby" && seat === 0) {
      game.invite = invitation(g);
      if (p.pool === "telegram") base.linkBase = telegramLink("hokm");
    }
    return { ...base, game };
  }

  // Commit releases and new seat assignments together, then publish private views.
  function transaction(fn) {
    const changed = new Set();
    db.exec("BEGIN");
    let issue;
    try {
      issue = fn(changed);
      db.exec(issue ? "ROLLBACK" : "COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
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
    for (const id of seated(g)) changed.add(id);
  }
  function release(g, id, changed) {
    db.prepare("UPDATE room_players SET game=NULL WHERE id=? AND game=?").run(
      id,
      g.id,
    );
    changed.add(id);
    g.seats[g.seats.indexOf(id)] = null;
  }
  function seatPlayer(g, id, seat, changed) {
    for (const i of invites.clear(id, id)) {
      changed.add(i.host);
      changed.add(i.target);
    }
    for (const i of db
      .prepare("DELETE FROM hokm_invites WHERE target=? RETURNING host")
      .all(id))
      changed.add(i.host);
    db.prepare("UPDATE room_players SET game=? WHERE id=?").run(g.id, id);
    g.seats[seat] = id;
    changed.add(id);
  }
  function cancelInvite(g, changed) {
    const i = db
      .prepare("DELETE FROM hokm_invites WHERE room=? RETURNING target")
      .get(g.id);
    if (i) changed.add(i.target);
  }
  function unqueue(g) {
    db.prepare("DELETE FROM hokm_queue WHERE room=?").run(g.id);
    delete g.search;
    delete g.seen;
  }
  function close(g, changed) {
    unqueue(g);
    cancelInvite(g, changed);
    for (const id of seated(g)) release(g, id, changed);
    db.prepare("DELETE FROM rooms WHERE id=?").run(g.id);
  }

  function schedule(g, replacing = false) {
    const { phase, turn } = g.board;
    if (phase === "finished") {
      g.phase = "finished";
      g.deadline = null;
      return;
    }
    const bot = !g.seats[turn];
    g.dealUntil = replacing
      ? Math.max(now(), g.dealUntil ?? 0)
      : now() + (dealPlan(g.board)?.duration ?? 0);
    g.deadline =
      g.dealUntil +
      (pauseMs(g.board) ?? (bot ? (phase === "draw" ? 650 : 900) : 35000));
  }
  function start(g, changed) {
    unqueue(g);
    cancelInvite(g, changed);
    g.board = startHokm(g.n);
    g.phase = "playing";
    g.misses = Array(g.n).fill(0);
    schedule(g);
    save(g, changed);
  }

  // Find an exact fit before merging parties. Rotation preserves every declared partnership.
  function search(g, changed) {
    g.search = true;
    g.seen = Object.fromEntries(seated(g).map((id) => [id, now()]));
    g.deadline = now() + lease;
    const candidates = db
      .prepare(
        `SELECT data FROM hokm_queue q JOIN rooms r ON r.id=q.room
      WHERE pool=? AND n=? AND deadline>? ORDER BY since,room`,
      )
      .all(g.pool, g.n, now());
    const need = g.n - seated(g).length;
    const fits = new Map([[0, []]]);
    for (const row of candidates) {
      const other = JSON.parse(row.data);
      const size = seated(other).length;
      for (const [count, list] of [...fits]) {
        if (count + size <= need && !fits.has(count + size))
          fits.set(count + size, [...list, other]);
      }
      if (fits.has(need)) break;
    }
    if (!fits.has(need)) {
      db.prepare("INSERT INTO hokm_queue VALUES(?,?,?,?)").run(
        g.id,
        g.pool,
        g.n,
        now(),
      );
      return save(g, changed);
    }
    // A group of two always occupies opposite seats in public four-seat games.
    const groups = [g, ...fits.get(need)]
      .map(seated)
      .sort((a, b) => b.length - a.length);
    const order = g.n === 4 ? [0, 2, 1, 3] : [...g.seats.keys()];
    if (g.n === 4 && groups[0].length === 3) {
      const party = [g, ...fits.get(need)].find((x) => seated(x).length === 3);
      g.seats = party.seats.map((id) => id || groups[1][0]);
    } else {
      const ids = groups.flat();
      if (groups[0].length === 1) {
        for (let i = ids.length - 1; i > 0; i--) {
          const j = randomInt(i + 1);
          [ids[i], ids[j]] = [ids[j], ids[i]];
        }
      }
      const offset = randomInt(g.n);
      ids.forEach((id, i) => (g.seats[(order[i] + offset) % g.n] = id));
    }
    for (const other of fits.get(need)) close(other, changed);
    for (const id of seated(g))
      db.prepare("UPDATE room_players SET game=? WHERE id=?").run(g.id, id);
    start(g, changed);
  }

  function expire(g) {
    if (g.deadline === null || g.deadline > now()) return false;
    transaction((changed) => {
      if (g.phase === "lobby") return close(g, changed);
      const b = g.board;
      if (!advanceHokm(b)) {
        const seat = b.turn,
          id = g.seats[seat];
        moveHokm(b, seat, botHokm(viewHokm(b, seat)));
        if (id && ++g.misses[seat] >= 2) release(g, id, changed);
      }
      if (!seated(g).length) return close(g, changed);
      schedule(g);
      save(g, changed);
    });
    return true;
  }
  function renew(id) {
    const row = db
      .prepare(
        "SELECT data FROM rooms r JOIN hokm_queue q ON q.room=r.id JOIN room_players p ON p.game=r.id WHERE p.id=? AND deadline>?",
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
    const { action, n, target, token } = cmd;
    if (!g) {
      if (action === "create" || action === "join") {
        if (![2, 3, 4].includes(n)) return "invalid";
        const id = db
          .prepare("INSERT INTO rooms(data) VALUES('{}')")
          .run().lastInsertRowid;
        g = {
          id,
          n,
          pool: p.pool,
          kind: "hokm",
          version: 0,
          seats: Array(n).fill(null),
          phase: "lobby",
          deadline: now() + lifetime,
        };
        seatPlayer(g, p.id, 0, changed);
        if (action === "join") return search(g, changed);
        return save(g, changed);
      }
      const i = lookup(p, token);
      if (!i) return "invalidLink";
      g = room(i.room);
      if (
        g.deadline <= now() ||
        g.phase !== "lobby" ||
        g.search ||
        g.seats[i.seat]
      )
        return "invalidLink";
      cancelInvite(g, changed);
      if (action === "accept") {
        seatPlayer(g, p.id, i.seat, changed);
        if (seated(g).length === g.n) return start(g, changed);
      } else if (action !== "decline" || !i.target) return "invalid";
      return save(g, changed);
    }
    const seat = g.seats.indexOf(p.id);
    if (seat < 0 || g.id !== cmd.game) return "invalid";
    if (action === "leave") {
      if (g.phase === "lobby" && (seat === 0 || g.search))
        return close(g, changed);
      release(g, p.id, changed);
      if (!seated(g).length) return close(g, changed);
      if (g.phase === "playing" && g.board.turn === seat && !pauseMs(g.board))
        schedule(g, true);
      return save(g, changed);
    }
    if (g.version !== cmd.version) return "stale";
    if (g.phase === "playing") {
      if (!moveHokm(g.board, seat, cmd)) return "invalid";
      g.misses[seat] = 0;
      schedule(g);
      return save(g, changed);
    }
    if (g.phase !== "lobby" || seat !== 0 || g.search) return "invalid";
    if (action === "cancelInvite") cancelInvite(g, changed);
    else if (invitation(g)) return "pending";
    else if (action === "search") {
      if (g.n === 4 && seated(g).length === 2 && !g.seats[2]) return "partner";
      return search(g, changed);
    } else if (action === "bots") return start(g, changed);
    else if (action === "invite" || action === "link") {
      const slot = cmd.seat;
      if (!Number.isInteger(slot) || slot < 1 || slot >= g.n || g.seats[slot])
        return "invalid";
      if (action === "invite") {
        const friend = Number.isSafeInteger(target) && player(target);
        if (!friend || friend.pool !== p.pool || friend.id === p.id)
          return "notFound";
        if (
          friend.game ||
          queue.has(target) ||
          invites.outgoing(target) ||
          inbox(target).length >= 12
        )
          return "unavailable";
        changed.add(target);
      }
      db.prepare("INSERT INTO hokm_invites VALUES(?,?,?,?,?,?,?)").run(
        g.id,
        randomBytes(24).toString("hex"),
        p.id,
        action === "invite" ? target : null,
        slot,
        g.n,
        g.deadline,
      );
    } else return "invalid";
    save(g, changed);
  }
  function command(p, g, cmd) {
    const other =
      g?.kind || queue.get(p.id)?.kind || invites.outgoing(p.id)?.kind;
    let issue, preview;
    if (other && other !== "hokm") issue = "busy";
    else if (g && expire(g)) {
      // Leaving the same room is still valid when the trick timer advances
      // between the confirmation tap and the next server sweep.
      if (
        cmd.action === "leave" &&
        g.phase !== "lobby" &&
        g.seats.includes(p.id)
      )
        issue = transaction((changed) => act(p, g, cmd, changed));
      else issue = "stale";
    } else if (cmd.action === "status") renew(p.id);
    else if (cmd.action === "openLink") {
      const i = lookup(p, cmd.token);
      if (i && !i.target && !g) preview = i;
      else issue = "invalidLink";
    } else issue = transaction((changed) => act(p, g, cmd, changed));
    p = player(p.id);
    return { ...state(p, p.game ? room(p.game) : null), issue, preview };
  }
  return { state, command, expire, renew, inbox };
}
