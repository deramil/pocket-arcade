const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function evaluate(board) {
  let score = 0;
  for (const piece of board.board().flat()) {
    if (!piece) continue;
    const { square, type, color } = piece;
    const rank = Number(square[1]);
    const center =
      7 - Math.abs(square.charCodeAt(0) - 100.5) - Math.abs(rank - 4.5);
    const advance = color === "w" ? rank - 2 : 7 - rank;
    const bonus =
      type === "p"
        ? advance * 6 + center * 2
        : type === "n" || type === "b"
          ? center * 6
          : type === "k"
            ? -center * 3
            : center;
    score += (values[type] + bonus) * (color === board.turn() ? 1 : -1);
  }
  return score;
}
function priority(m) {
  return (
    (m.san.endsWith("#") ? 10000 : 0) +
    (values[m.promotion] || 0) +
    (m.captured ? values[m.captured] - values[m.piece] / 12 : 0) +
    (m.san.endsWith("+") ? 45 : 0)
  );
}

export function chooseMove(board, level, budget = 1350) {
  const moves = board.moves({ verbose: true });
  if (!moves.length) return null;
  if (level === 1) return moves[Math.floor(Math.random() * moves.length)];
  const mate = moves.find((m) => m.san.endsWith("#"));
  if (mate) return mate;
  const deadline = performance.now() + budget;
  const stop = Symbol();
  function search(depth, alpha, beta, ply) {
    if (performance.now() > deadline) throw stop;
    if (
      board.isInsufficientMaterial() ||
      board.isThreefoldRepetition() ||
      board.isDrawByFiftyMoves()
    )
      return 0;
    if (!depth) return evaluate(board);
    const replies = board
      .moves({ verbose: true })
      .sort((a, b) => priority(b) - priority(a));
    if (!replies.length) return board.isCheck() ? -100000 + ply : 0;
    let best = -Infinity;
    for (const m of replies) {
      const value = score(m, depth, alpha, beta, ply);
      best = Math.max(best, value);
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return best;
  }
  function score(m, depth, alpha, beta, ply) {
    if (m.san.endsWith("#")) return 100000 - ply;
    board.move(m);
    try {
      return -search(depth - 1, -beta, -alpha, ply + 1);
    } finally {
      board.undo();
    }
  }
  // Keep the best fully completed iteration if the worker reaches its budget.
  moves.sort((a, b) => priority(b) - priority(a));
  let best = moves[0];
  for (let depth = 1; depth <= (level === 2 ? 1 : 3); depth++) {
    let value = -Infinity,
      choice = best;
    try {
      for (const m of moves) {
        const v = score(m, depth, value, Infinity, 0);
        if (v > value) {
          value = v;
          choice = m;
        }
      }
    } catch (error) {
      if (error === stop) break;
      throw error;
    }
    best = choice;
    moves.splice(moves.indexOf(best), 1);
    moves.unshift(best);
  }
  return best;
}

if (typeof self !== "undefined" && typeof document === "undefined") {
  self.onmessage = async ({ data }) => {
    const { Chess } = await import("./chess.js");
    const board = new Chess();
    for (const move of data.moves) board.move(move);
    const { from, to, promotion } = chooseMove(board, data.level);
    self.postMessage({ from, to, promotion });
  };
}
