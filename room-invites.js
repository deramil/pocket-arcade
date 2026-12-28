import { randomBytes } from "node:crypto";

const lifetime = 10 * 60 * 1000;

export function createInvites(db, player, queue, notify, now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS room_invites(
      host INTEGER PRIMARY KEY, target INTEGER, token TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, kind TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS room_inbox ON room_invites(target);
    CREATE INDEX IF NOT EXISTS room_expiry ON room_invites(expires);
  `);
  const outgoing = (id) =>
    db
      .prepare(
        "SELECT kind,token,target,expires FROM room_invites WHERE host=? AND expires>?",
      )
      .get(id, now());
  const inbox = (id) =>
    db
      .prepare(
        "SELECT kind,host,token,expires FROM room_invites WHERE target=? AND expires>? ORDER BY expires DESC",
      )
      .all(id, now());
  const remove = (token) =>
    db.prepare("DELETE FROM room_invites WHERE token=?").run(token);
  const busy = (p) => p.game || queue.has(p.id) || outgoing(p.id);
  function sweep() {
    for (const entry of db
      .prepare(
        "DELETE FROM room_invites WHERE expires<=? RETURNING host,target",
      )
      .all(now())) {
      notify(entry.host);
      if (entry.target) notify(entry.target);
    }
  }
  function create(p, target, kind) {
    if (busy(p)) return "unavailable";
    if (target !== null) {
      const other = Number.isSafeInteger(target) && player(target);
      if (!other || other.id === p.id || p.pool !== other.pool)
        return "notFound";
      if (busy(other) || inbox(target).length >= 12) return "unavailable";
    }
    const token = randomBytes(24).toString("hex");
    db.prepare(
      "INSERT INTO room_invites(host,target,token,expires,kind) VALUES(?,?,?,?,?)",
    ).run(p.id, target, token, now() + lifetime, kind);
    if (target) notify(target);
    notify(p.id);
  }
  function lookup(p, token, kind) {
    if (typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token)) return;
    const entry = db
      .prepare("SELECT * FROM room_invites WHERE token=? AND expires>?")
      .get(token, now());
    if (
      !entry ||
      entry.kind !== kind ||
      entry.host === p.id ||
      (entry.target !== null && entry.target !== p.id)
    )
      return;
    const host = player(entry.host);
    if (!host || host.pool !== p.pool || host.game || queue.has(host.id))
      return;
    return { entry, host };
  }
  function respond(p, body, match, kind) {
    const { action, token } = body;
    if (action === "cancelInvite") {
      const current = outgoing(p.id);
      if (
        typeof token !== "string" ||
        current?.token !== token ||
        current.kind !== kind
      )
        return "invalidLink";
      remove(token);
      if (current.target) notify(current.target);
      notify(p.id);
      return;
    }
    const found = lookup(p, token, kind);
    if (!found) return "invalidLink";
    const { entry, host } = found;
    if (action === "declineInvite") {
      if (entry.target !== p.id) return "invalidLink";
      remove(token);
      notify(host.id);
      notify(p.id);
      return;
    }
    if (busy(p)) return "unavailable";
    match(p, host, now(), true, kind);
  }
  // Match creation consumes every outstanding invitation for either seat.
  function clear(a, b) {
    return db
      .prepare(
        "DELETE FROM room_invites WHERE host IN (?,?) OR target IN (?,?) RETURNING host,target",
      )
      .all(a, b, a, b);
  }
  return { create, respond, lookup, outgoing, inbox, sweep, clear };
}
