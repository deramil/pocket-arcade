// Distances are relative to the player's start. -1 = yard, 0..50 = shared
// track, 51..55 = private lane, 56 = home. Two players sit opposite.
export const HOME = 56;
export const colorOf = (n, seat) => (n === 2 ? seat * 2 : seat);
export const square = (n, seat, distance) =>
  distance < 0 || distance > 50
    ? null
    : (13 * colorOf(n, seat) + distance) % 52;
export const safe = (index) => index != null && index % 13 === 8;
export const partner = (seat) => (seat + 2) % 4;

export function validLudoSettings(n, mode, teams) {
  return (
    [2, 3, 4].includes(n) &&
    ["classic", "advanced"].includes(mode) &&
    (teams === false || (n === 4 && teams === true))
  );
}

export function startLudo(n, mode = "classic", teams = false) {
  if (!validLudoSettings(n, mode, teams)) throw Error("Invalid Ludo settings");
  return {
    n,
    mode,
    teams,
    turn: 0,
    die: 0,
    winner: null,
    last: null,
    pieces: Array.from({ length: n }, () => [-1, -1, -1, -1]),
    boost: Array(n).fill(mode === "advanced"),
  };
}

export function ludoMoves(b) {
  if (!b.die || b.winner !== null) return [];
  const own = b.pieces[b.turn],
    moves = [];
  for (const [piece, from] of own.entries()) {
    if (from === HOME || (from === -1 && b.die !== 6)) continue;
    for (const boost of [false, true]) {
      if (boost && (!b.boost[b.turn] || from === -1)) continue;
      const to = from === -1 ? 0 : from + b.die + (boost ? 2 : 0);
      if (to > HOME || (to > 0 && to !== HOME && own.includes(to))) continue;
      const index = square(b.n, b.turn, to);
      // Only a six from the yard can land on a coloured start.
      if (index !== null && index % 13 === 0 && to !== 0) continue;
      let capture = null;
      let paired = false;
      if (index !== null && to !== 0) {
        const rivals = [];
        for (const [seat, row] of b.pieces.entries()) {
          if (seat === b.turn) continue;
          const i = row.findIndex((d) => square(b.n, seat, d) === index);
          if (i < 0) continue;
          if (b.teams && seat === partner(b.turn)) paired = true;
          else rivals.push({ seat, pieces: [i], from: row[i] });
        }
        if (b.teams && rivals.length === 2) continue;
        if (!(b.mode === "advanced" && safe(index)))
          capture = rivals[0] ?? null;
      }
      moves.push({ action: "move", piece, boost, from, to, capture, paired });
    }
  }
  return moves;
}

// Pawns in the yard or on the same start square are interchangeable.
// Never spend a boost without an explicit decision from the player.
export function automaticLudo(b) {
  const moves = ludoMoves(b);
  // An older save can have a pending roll whose only move was to a start.
  if (b.die && b.winner === null && !moves.length)
    return { move: { action: "pass" }, delay: 700 };
  const move = moves.find((m) => !m.boost);
  if (!move || moves.some((m) => m.from !== move.from)) return;
  const boosted = moves.find((m) => m.boost);
  return { move, boosted, delay: boosted ? 2200 : 700 };
}

const finished = (b, seat) => b.pieces[seat].every((d) => d === HOME);
function nextTurn(b) {
  do {
    b.turn = (b.turn + 1) % b.n;
  } while (b.teams && finished(b, b.turn));
}

function pass(b) {
  b.last ??= { action: "roll", seat: b.turn, die: b.die };
  b.last.pass = true;
  b.die = 0;
  nextTurn(b);
}

// Only the caller supplies randomness. Commands cannot specify the die or destination.
export function playLudo(
  b,
  seat,
  cmd,
  roll = () => 1 + Math.floor(Math.random() * 6),
) {
  if (b.winner !== null || b.turn !== seat) return false;
  if (!b.die) {
    if (cmd.action !== "roll") return false;
    b.die = roll();
    b.last = { action: "roll", seat, die: b.die };
    if (!ludoMoves(b).length) pass(b);
    return true;
  }
  const moves = ludoMoves(b);
  if (cmd.action === "pass" && moves.every((m) => m.boost)) {
    pass(b);
    return true;
  }
  if (cmd.action !== "move") return false;
  const move = moves.find(
    (m) => m.piece === cmd.piece && m.boost === (cmd.boost ?? false),
  );
  if (!move) return false;
  b.last = { ...move, seat, die: b.die };
  if (move.boost) b.boost[seat] = false;
  if (move.capture)
    for (const i of move.capture.pieces) b.pieces[move.capture.seat][i] = -1;
  b.pieces[seat][move.piece] = move.to;
  const done = finished(b, seat);
  if (done && (!b.teams || finished(b, partner(seat)))) b.winner = seat;
  else if (done || (b.die !== 6 && !(move.capture && b.mode === "advanced")))
    nextTurn(b);
  b.die = 0;
  return true;
}

export function botLudo(b) {
  if (!b.die) return { action: "roll" };
  function score(m) {
    const index = square(b.n, b.turn, m.to);
    return (
      (m.to === HOME ? 150 : 0) +
      (m.capture ? 80 + m.capture.from : 0) +
      (m.from === -1 ? 35 : 0) +
      (m.paired ? 25 : 0) +
      (m.from <= 50 && m.to > 50 ? 30 : 0) +
      (b.mode === "advanced" && safe(index) ? 12 : 0) +
      m.to / 6 -
      (m.boost ? 18 : 0)
    );
  }
  return (
    ludoMoves(b).sort((a, c) => score(c) - score(a))[0] ?? { action: "pass" }
  );
}
