import { Chess } from "chess.js";
import { outcome } from "./public/chess-rules.js";

const pageSize = 10;

export function createHistory(db) {
  const firstRun = !db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='chess_history'",
    )
    .get();
  db.exec("BEGIN");
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS chess_history(
        id INTEGER PRIMARY KEY, owner INTEGER NOT NULL, ref TEXT NOT NULL,
        played_at INTEGER NOT NULL, match_id INTEGER, practice TEXT,
        revision INTEGER DEFAULT 0, UNIQUE(owner,ref)
      );
      CREATE INDEX IF NOT EXISTS chess_timeline ON chess_history(owner,played_at DESC,id DESC);
    `);
    if (firstRun) {
      for (const row of db
        .prepare("SELECT data FROM rooms WHERE deadline IS NULL")
        .iterate()) {
        const g = JSON.parse(row.data);
        if (g.result && (!g.kind || g.kind==="chess")) archive(g);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  // Live moves already belong to rooms. Index the same result for both seats.
  function archive(g) {
    const insert = db.prepare(
      "INSERT OR IGNORE INTO chess_history(owner,ref,played_at,match_id) VALUES(?,?,?,?)",
    );
    for (const c of ["w", "b"])
      insert.run(g[c].id, "match-" + g.id, g.endedAt ?? g.at, g.id);
  }

  // Keep the prepared statement alive for as long as its SQLite iterators.
  const profileRows = db.prepare(`
    SELECT h.played_at, h.match_id, coalesce(g.data,h.practice) AS data
    FROM chess_history h LEFT JOIN rooms g ON g.id=h.match_id
    WHERE h.owner=? ORDER BY h.match_id
  `);

  function profile(owner, mode) {
    const counts = () => ({ wins: 0, losses: 0, draws: 0, unfinished: 0 });
    const ranked = counts(),
      bot = counts(),
      ratings = [];
    // Use the saved pre-game rating and the signed delta for this seat.
    // Match IDs preserve playing order even if the server clock was adjusted.
    const rows = profileRows.iterate(owner);
    for (const row of rows) {
      const game = JSON.parse(row.data);
      const live = row.match_id !== null;
      const stats = live ? ranked : bot;
      const side = live ? (game.w.id === owner ? "w" : "b") : game.side;
      if (!game.result) {
        stats.unfinished++;
        continue;
      }
      if (!game.result.winner) stats.draws++;
      else if (game.result.winner === side) stats.wins++;
      else stats.losses++;
      if (live && !game.friendly) {
        const delta = game.result.delta * (side === "w" ? 1 : -1);
        if (!ratings.length) ratings.push({ elo: game[side].elo, delta: 0 });
        ratings.push({
          elo: game[side].elo + delta,
          delta,
          date: row.played_at,
        });
      }
    }
    return { ranked, bot, ratings, mode };
  }

  function page(owner, cursor, mode) {
    const before =
      Array.isArray(cursor) &&
      cursor.length === 2 &&
      cursor.every(Number.isSafeInteger)
        ? cursor
        : [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
    const filter =
      mode === "bot"
        ? "AND h.match_id IS NULL"
        : mode === "ranked"
          ? "AND h.match_id IS NOT NULL"
          : "";
    const rows = db
      .prepare(
        `
      SELECT h.id,h.ref,h.played_at,h.practice,g.data FROM chess_history h
      LEFT JOIN rooms g ON g.id=h.match_id
      WHERE h.owner=? ${filter} AND (h.played_at,h.id)<(?,?)
      ORDER BY h.played_at DESC,h.id DESC LIMIT ?
    `,
      )
      .all(owner, ...before, pageSize + 1);
    const more = rows.length > pageSize;
    if (more) rows.pop();
    const games = rows.map((row) => {
      if (row.practice) return JSON.parse(row.practice);
      const g = JSON.parse(row.data);
      const side = g.w.id === owner ? "w" : "b";
      return {
        id: row.ref,
        date: row.played_at,
        side,
        level: 0,
        friendly:!!g.friendly,
        result: g.result,
        opponent: g[side === "w" ? "b" : "w"].id,
        moves: g.moves.map((m) => m.san),
      };
    });
    const last = rows.at(-1);
    return { games, next: more ? [last.played_at, last.id] : null };
  }

  function practice(owner, record) {
    if (!record || typeof record !== "object") return false;
    const { id, side, level, moves, date, revision } = record;
    if (
      typeof id !== "string" ||
      !/^practice-[a-z0-9-]{1,80}$/.test(id) ||
      !Number.isSafeInteger(date) ||
      date < 0 ||
      date > 8640000000000000 ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      !["w", "b"].includes(side) ||
      ![1, 2, 3].includes(level) ||
      !Array.isArray(moves) ||
      moves.some((m) => typeof m !== "string" || m.length > 12)
    )
      return false;
    // A retry or late response must never undo a more recent practice snapshot.
    const current = db
      .prepare("SELECT revision FROM chess_history WHERE owner=? AND ref=?")
      .get(owner, id);
    if (current?.revision >= revision) return true;
    const board = new Chess();
    try {
      for (const san of moves) {
        if (board.isGameOver() || board.move(san, { strict: true }).san !== san)
          return false;
      }
    } catch {
      return false;
    }
    const data = { id, side, level, date, moves, result: outcome(board) };
    db.prepare(
      `
      INSERT INTO chess_history(owner,ref,played_at,practice,revision) VALUES(?,?,?,?,?)
      ON CONFLICT(owner,ref) DO UPDATE SET
        played_at=excluded.played_at,practice=excluded.practice,revision=excluded.revision
      WHERE excluded.revision > chess_history.revision
    `,
    ).run(owner, id, date, JSON.stringify(data), revision);
    return true;
  }
  return { archive, page, practice, profile };
}
