// White (+1) runs from 24 to 1, black (-1) from 1 to 24.
// The two extra slots store hit checkers. A null destination bears off.
export const bar = (side) => (side === 1 ? 25 : 0);
const point = (side, distance) => (side === 1 ? distance : 25 - distance);

export function initialBoard() {
  const board = Array(26).fill(0);
  for (const [i, count] of [
    [24, 2],
    [13, 5],
    [8, 3],
    [6, 5],
  ]) {
    board[i] = count;
    board[25 - i] = -count;
  }
  return board;
}

export function borneOff(board, side) {
  return 15 - board.reduce((n, count) => n + Math.max(0, count * side), 0);
}

export function pipCount(board, side) {
  return board.reduce(
    (n, count, i) => n + Math.max(0, count * side) * point(side, i),
    0,
  );
}

// Singles, gammons and backgammons score 1, 2 and 3 respectively.
export function score(board, winner) {
  if (borneOff(board, -winner)) return 1;
  for (let d = 0; d <= 6; d++)
    if (board[point(winner, d)] * winner < 0) return 3;
  return 2;
}

export function rollDice(opening = false) {
  const die = () => Math.floor(Math.random() * 6) + 1;
  const a = die();
  let b = die();
  while (opening && b === a) b = die();
  return a === b ? [a, a, a, a] : [a, b];
}

function steps(board, side, die) {
  const choices = [];
  let farthest = 25;
  while (farthest && board[point(side, farthest)] * side <= 0) farthest--;
  for (let d = farthest; d > 0; d--) {
    const from = point(side, d);
    if (board[from] * side <= 0) continue;
    if (d > die) {
      const to = point(side, d - die);
      if (board[to] * side >= -1) choices.push({ from, to, die });
    } else if (farthest <= 6 && (d === die || d === farthest)) {
      choices.push({ from, to: null, die });
    }
    if (d === 25) break;
  }
  return choices;
}

export function advance(board, side, { from, to }) {
  const next = board.slice();
  next[from] -= side;
  if (to !== null) {
    if (next[to] === -side) {
      next[to] = 0;
      next[bar(-side)] -= side;
    }
    next[to] += side;
  }
  return next;
}

export function without(dice, die) {
  const rest = dice.slice();
  rest.splice(rest.indexOf(die), 1);
  return rest;
}

// Compare complete turns, since a legal single step may waste the other die.
export function turns(board, side, dice) {
  let best = 0;
  let lines = [];
  function visit(position, remaining, line) {
    let stuck = true;
    for (const die of new Set(remaining)) {
      for (const move of steps(position, side, die)) {
        stuck = false;
        visit(advance(position, side, move), without(remaining, die), [
          ...line,
          move,
        ]);
      }
    }
    if (!stuck || !line.length || line.length < best) return;
    if (line.length > best) {
      lines = [];
      best = line.length;
    }
    lines.push(line);
  }
  visit(board, dice, []);
  if (best === 1) {
    const higher = Math.max(...lines.map(([move]) => move.die));
    return lines.filter(([move]) => move.die === higher);
  }
  return lines;
}

// Compare maximal legal turns, not just the immediately open points.
export function forcedMove(lines) {
  const first = lines[0]?.[0];
  if (!first) return null;
  if (
    lines.every(
      ([m]) =>
        m.from === first.from && m.to === first.to && m.die === first.die,
    )
  )
    return first;
  // Different orders of removing exactly the same checkers are equivalent.
  if (lines.some((line) => line.some((m) => m.to !== null))) return null;
  const removed = (line) =>
    line
      .map((m) => m.from)
      .sort((a, b) => a - b)
      .join(",");
  const result = removed(lines[0]);
  return lines.every((line) => removed(line) === result) ? first : null;
}

// Only consecutive steps of the same checker can be played in one tap.
// Prefer direct bear-off, then the first legal order of the rolled dice.
export function checkerPaths(lines, from) {
  const paths = new Map();
  for (const line of lines) {
    let at = from;
    for (let i = 0; i < line.length && line[i].from === at; i++) {
      at = line[i].to;
      if (!paths.has(at) || paths.get(at).length > i + 1)
        paths.set(at, line.slice(0, i + 1));
    }
  }
  return paths;
}

function evaluate(board, side) {
  let value =
    pipCount(board, -side) -
    pipCount(board, side) +
    7 * borneOff(board, side) -
    9 * side * board[bar(-side)];
  let run = 0;
  for (let d = 1; d <= 24; d++) {
    const count = board[point(side, d)] * side;
    if (count === 1) value -= 4;
    if (count >= 2) {
      value += 3 + run + (d <= 6 ? 2 : 0);
      run++;
    } else run = 0;
  }
  return value;
}

export function botTurn(board, side, lines) {
  let best = -Infinity,
    choice = [];
  for (const line of lines) {
    const final = line.reduce((b, m) => advance(b, side, m), board);
    const value = borneOff(final, side) === 15 ? 10000 : evaluate(final, side);
    if (value > best) {
      best = value;
      choice = line;
    }
  }
  return choice;
}
