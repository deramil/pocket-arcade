import { stages } from "./cat-levels.js";

export const total = stages.length,
  capacity = 6,
  maxShelves = 12,
  sortUses = 2;
export const SORT = -1,
  EXTRA = -2;
export const isBed = (i) => i >= maxShelves;
export function group(a) {
  let n = 0;
  while (n < a.length && a.at(-1 - n) === a.at(-1)) n++;
  return n;
}
export const asleep = (a) => a?.length === capacity && group(a) === capacity;
export const won = (b) => b.every((a) => !a?.length);

// Stable slot numbers keep taps, saved games, and undo independent of reflow.
// 0..11 alternate left/right. A null slot is absent. 12 and 13 are beds.
export function makeBoard(shelves, queue) {
  const board = Array(maxShelves).fill(null);

  shelves.split("/").forEach((row, i) => {
    if (row.startsWith("*")) {
      board.parcel = i;
      row = row.slice(1);
    }
    board[i] = Array.from(row, Number);
  });
  board.queue = queue
    ? Array.from(queue, Number)
    : [...new Set(board.flat().filter(Number.isInteger))].sort((a, b) => a - b);
  board.push([], []);
  return board;
}
export function level(l) {
  if (!Number.isInteger(l) || l < 1 || l > total) throw Error("level");
  const [shelves, route, queue] = stages[l - 1];
  const board = makeBoard(shelves, queue);
  return {
    board,
    perches: shelves.split("/").length,
    colors: board.queue.length,
    solution: route
      .split(" ")
      .map((pair) => Array.from(pair, (c) => parseInt(c, 14))),
  };
}

// The queue starts with the two current houses. Each entry accepts six cats.
// A completed row may be waiting when the next house becomes available.
function copy(board) {
  const next = board.slice();
  if (board.queue) next.queue = board.queue;
  if (board.parcel != null) next.parcel = board.parcel;
  return next;
}
export function houses(board) {
  if (board.queue) return board.queue.slice(0, 2);
  const colors = new Set();
  for (const row of board) if (row) for (const color of row) colors.add(color);
  return [...colors].sort((a, b) => a - b).slice(0, 2);
}
export function moveSize(board, i, j) {
  const a = board[i],
    b = board[j];
  if (
    board.parcel === i ||
    board.parcel === j ||
    !a?.length ||
    !b ||
    i === j ||
    asleep(a) ||
    (b.length && a.at(-1) !== b.at(-1))
  )
    return 0;
  return Math.min(group(a), (isBed(j) ? 1 : capacity) - b.length);
}
export function move(board, i, j, cleared) {
  const count = moveSize(board, i, j);
  if (!count) return;
  const next = copy(board);
  next[i] = board[i].slice(0, -count);
  next[j] = board[j].concat(board[i].slice(-count));
  if (asleep(next[j])) {
    let index = j;
    while (index >= 0 && houses(next).includes(next[index][0])) {
      cleared?.push(index);
      if (next.queue) {
        next.queue = next.queue.slice();
        next.queue.splice(next.queue.indexOf(next[index][0]), 1);
      }
      next[index] = null;
      delete next.parcel;
      const active = houses(next);
      index = next.findIndex((row) => asleep(row) && active.includes(row[0]));
    }
  }
  return next;
}
export function organize(board, index) {
  const shelf = board[index];
  if (!shelf?.length || board.parcel === index) return;
  const kinds = [...new Set(shelf)];
  if (kinds.length < 2) return;
  const groups = kinds.map((c) => shelf.filter((v) => v === c));
  groups.sort((a, b) => a.length - b.length);
  if (groups.flat().every((v, k) => v === shelf[k])) {
    [groups[0], groups[1]] = [groups[1], groups[0]];
  }
  const next = copy(board);
  next[index] = groups.flat();
  return next;
}
export function addShelf(board, initial) {
  if (initial >= maxShelves || board[initial] !== null) return;
  const next = copy(board);
  next[initial] = [];
  return next;
}
export function replay(l, moves, history) {
  if (!Array.isArray(moves) || moves.length > 1500) return false;
  const { board, perches } = level(l);
  let b = board,
    sorts = sortUses,
    extra = false;
  for (const pair of moves) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every(Number.isInteger) ||
      won(b)
    )
      return false;
    const cleared = [];
    history?.push({ board: b, pair, cleared });
    const [source, target] = pair;
    if (source === SORT && sorts > 0) {
      sorts--;
      b = organize(b, target);
    } else if (source === EXTRA && !extra && target === 0) {
      extra = true;
      b = addShelf(b, perches);
    } else b = move(b, source, target, cleared);
    if (!b) return false;
  }
  return b;
}
export function valid(l, moves) {
  const b = replay(l, moves);
  return Boolean(b && won(b));
}

function* choices(board) {
  const empty = board.findIndex((a, i) => !isBed(i) && a?.length === 0);
  const bed = board.findIndex((a, i) => isBed(i) && a?.length === 0);
  for (const [i, a] of board.entries()) {
    if (!a?.length || asleep(a) || i === board.parcel) continue;
    const run = group(a);
    for (const [j, b] of board.entries()) {
      if (!b) continue;
      if (!b.length) {
        if (isBed(j)) {
          if (j !== bed || isBed(i) || a.length === 1) continue;
        } else if (j !== empty || (!isBed(i) && run === a.length)) continue;
      }
      const next = move(board, i, j);
      if (!next) continue;
      let score = 0;
      if (!next[j] || asleep(next[j])) score = 12;
      else if (isBed(j)) score = -4;
      else if (!b.length) score = isBed(i) ? -2 : 0;
      else if (run > capacity - b.length) score = -1;
      else score = next[i].length ? 4 : 6;
      yield { pair: [i, j], next, score };
    }
  }
}
export function stuck(board) {
  return !won(board) && choices(board).next().done;
}

export function solve(board, budget = 3000) {
  const seen = new Set(),
    path = [];
  function search(rows) {
    if (won(rows)) return true;
    if (path.length >= 85 || seen.size >= budget) return false;
    const key =
      (rows.queue?.join("") ?? "") +
      ":" +
      rows
        .slice(0, maxShelves)
        .filter(Boolean)
        .map((r) => r.join(""))
        .sort()
        .join("/") +
      "|" +
      rows
        .slice(maxShelves)
        .map((r) => r.join(""))
        .sort()
        .join("/");
    if (seen.has(key)) return false;
    seen.add(key);
    for (const { pair, next } of [...choices(rows)].sort(
      (a, b) => b.score - a.score,
    )) {
      path.push(pair);
      if (search(next)) return true;
      path.pop();
    }
    return false;
  }
  return search(board) ? path : null;
}
export function hint(board) {
  return solve(board)?.[0] ?? false;
}
