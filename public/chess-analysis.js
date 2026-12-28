export function parseInfo(line, ply) {
  const match = /^info depth (\d+).*? score (cp|mate) (-?\d+).*? pv (.+)/.exec(
    line,
  );
  if (!match || /upperbound|lowerbound/.test(line)) return;
  const [, depth, type, value, lineMoves] = match;
  const signed = Number(value) * (ply % 2 ? -1 : 1);
  const pv = lineMoves.trim().split(/\s+/).slice(0, 8);
  if (!pv.every((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return;
  const cp = type === "cp" ? signed : Math.sign(signed) * 10000;
  return {
    depth: Number(depth),
    cp,
    mate: type === "mate" ? Math.abs(signed) : null,
    pv,
  };
}

export const whiteShare = (cp) => 1 / (1 + Math.exp(-cp / 260));

export function grade(before, after, move) {
  if (!before || !after) return;
  const best = move.lan === before.pv[0];
  const sign = move.color === "w" ? 1 : -1;
  const loss = best
    ? 0
    : Math.max(0, sign * (whiteShare(before.cp) - whiteShare(after.cp)));
  const missed =
    before.mate != null &&
    sign * before.cp > 0 &&
    !(after.mate != null && sign * after.cp > 0) &&
    !best;
  const allows =
    after.mate != null && sign * after.cp < 0 && before.mate == null && !best;
  const label = best
    ? "best"
    : allows || loss >= 0.2
      ? "blunder"
      : loss >= 0.1
        ? "mistake"
        : loss >= 0.05
          ? "inaccuracy"
          : "good";
  return { label, missed, allows, loss, accuracy: 100 * Math.exp(-4 * loss) };
}

export function terminalScore(board) {
  if (board.isCheckmate())
    return { cp: board.turn() === "w" ? -10000 : 10000, mate: 0, pv: [] };
  if (board.isDraw()) return { cp: 0, mate: null, pv: [] };
}

// Run one search at a time. Supplying the full history preserves repetition context.
export function analyze(moves, scores, terminal, deep, update, onError) {
  let worker,
    timer,
    latest,
    closed = false;
  const stop = () => {
    closed = true;
    clearTimeout(timer);
    worker?.terminate();
  };
  const fail = () => {
    if (closed) return;
    stop();
    onError();
  };
  const watchdog = () => {
    clearTimeout(timer);
    timer = setTimeout(fail, 45000);
  };
  function next() {
    if (scores.length === moves.length && terminal) scores.push(terminal);
    if (scores.length > moves.length) {
      stop();
      update();
      return;
    }
    update();
    latest = null;
    watchdog();
    const history = moves
      .slice(0, scores.length)
      .map((m) => m.lan)
      .join(" ");
    worker.postMessage(
      "position startpos" + (history ? " moves " + history : ""),
    );
    worker.postMessage(
      deep ? "go depth 16 nodes 180000" : "go depth 12 nodes 30000",
    );
  }
  try {
    worker = new Worker("/stockfish-17.1-lite-single-03e3232.js");
    watchdog();
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (closed) return;
      if (data === "uciok") {
        worker.postMessage("setoption name Hash value 16");
        worker.postMessage("ucinewgame");
        worker.postMessage("isready");
      } else if (data === "readyok") next();
      else if (data.startsWith("info depth")) {
        latest = parseInfo(data, scores.length) || latest;
      } else if (data.startsWith("bestmove ")) {
        if (!latest) return fail();
        scores.push(latest);
        next();
      }
    };
    worker.postMessage("uci");
  } catch {
    fail();
  }
  return stop;
}
