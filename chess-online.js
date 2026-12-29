import { Chess } from "chess.js";
import { opposite, outcome } from "./public/chess-rules.js";
import { createHistory } from "./chess-history.js";

export function eloDelta(white, black, winner) {
  const expected = 1 / (1 + 10 ** ((black - white) / 400));
  return Math.round(
    32 * ((winner === "w" ? 1 : winner === "b" ? 0 : 0.5) - expected),
  );
}

export function chessAdapter(db) {
  const history = createHistory(db);
  const positions = new Map();
  function finish(g) {
    positions.delete(g.id);
    history.archive(g);
    if (!g.friendly) {
      const delta = eloDelta(g.w.elo, g.b.elo, g.result.winner);
      g.result.delta = delta;
      const rate = db.prepare(
        "UPDATE room_players SET elo=elo+?, played=played+1 WHERE id=?",
      );
      rate.run(delta, g.w.id);
      rate.run(-delta, g.b.id);
    }
  }
  function act(g, side, body) {
    if (body.action === "draw" && !g.offer && g.turn === side) {
      g.offer = side;
    } else if (body.action === "accept" && g.offer === opposite(side)) {
      return { reason: "agreed" };
    } else if (body.action === "move" && g.turn === side) {
      const { from, to, promotion } = body;
      if (
        ![from, to].every(
          (s) => typeof s === "string" && /^[a-h][1-8]$/.test(s),
        ) ||
        (promotion !== undefined && !["q", "r", "b", "n"].includes(promotion))
      )
        return false;
      // Rebuild repetition history once after a restart, then reuse it.
      let board = positions.get(g.id);
      if (!board || board.fen() !== g.fen) {
        board = new Chess();
        for (const move of g.moves) board.move(move);
        positions.set(g.id, board);
      }
      let move;
      try {
        move = board.move({ from, to, promotion });
      } catch {
        return false;
      }
      g.moves.push({ from, to, promotion: move.promotion, san: move.san });
      g.fen = board.fen();
      g.turn = board.turn();

      if (g.offer !== side) delete g.offer;
      return outcome(board);
    } else return false;
  }
  function rankOf({ played, pool, elo }) {
    return played
      ? 1 +
          db
            .prepare(
              "SELECT count(*) n FROM room_players WHERE pool=? AND played>0 AND elo>?",
            )
            .get(pool, elo).n
      : null;
  }

  function visit(other) {
    const { ranked, ratings } = history.profile(other.id, "ranked");
    for (const point of ratings)
      if (point.date) point.date = Math.floor(point.date / 86400000) * 86400000;
    return {
      id: other.id,
      elo: other.elo,
      rank: rankOf(other),
      profile: { mode: "ranked", ranked, ratings },
    };
  }

  function lobby({ id, elo, played, pool }, { action, cursor, mode }) {
    mode =
      action === "profile"
        ? ["ranked", "bot"].includes(mode)
          ? mode
          : "all"
        : undefined;
    const top = db
      .prepare(
        "SELECT id,elo FROM room_players WHERE pool=? AND played>0 ORDER BY elo DESC,id LIMIT 10",
      )
      .all(pool);
    for (const [i, row] of top.entries())
      row.rank = i && row.elo === top[i - 1].elo ? top[i - 1].rank : i + 1;
    const rank = rankOf({ played, pool, elo });
    return {
      key: "lobby",
      top,
      rank,

      profile: mode ? history.profile(id, mode) : undefined,
      history: history.page(id, cursor, mode),
    };
  }

  return {
    act,
    finish,
    lobby,
    visit,
    queries: ["profile", "history"],
    extra: (id, body) =>
      body.action === "savePractice"
        ? { saved: !!history.practice(id, body.record) }
        : undefined,
    stats: ({ elo, played }) => ({ elo, played }),
    distance: (p, q) => Math.abs(p.elo - q.elo),
    seat: (p) => ({ elo: p.elo }),
    start: () => ({ moves: [], fen: new Chess().fen(), turn: "w" }),
  };
}
