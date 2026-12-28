import test from "node:test";
import assert from "node:assert/strict";
import {
  hint,
  replay,
  SORT,
  EXTRA,
  organize,
  addShelf,
  level,
  total,
  valid,
  move,
  moveSize,
  solve,
  stuck,
  maxShelves,
  capacity,
  makeBoard,
  asleep,
  houses,
} from "./public/game.js";
import { homeSlots } from "./public/cats.js";

test("all campaigns have complete routes, without tools, and balanced groups", () => {
  assert.equal(total, 40);
  for (let n = 1; n <= total; n++) {
    const { board, solution, perches } = level(n);
    assert.ok(perches <= maxShelves);
    const cats = board.flat().filter(Number.isInteger);
    assert.equal(cats.length, board.queue.length * capacity);
    for (const c of new Set(cats)) {
      assert.equal(
        cats.filter((x) => x === c).length,
        board.queue.filter((x) => x === c).length * capacity,
      );
    }
    const history = [];
    const result = replay(n, solution, history);
    assert.deepEqual(result.queue, [], String(n));
    assert.deepEqual(homeSlots(history, board.queue), [null, null]);
    assert.ok(valid(n, solution));
    assert.ok(!valid(n, []));
    for (const { board: before, pair } of history) {
      assert.ok(pair[0] >= 0);
      assert.equal(stuck(before), false);
      assert.ok(moveSize(before, ...pair) > 0);
      assert.ok(
        before.every(
          (r, j) => !r || r.length <= (j >= maxShelves ? 1 : capacity),
        ),
      );
    }
    if (n >= 22) {
      const runs = board.reduce(
        (sum, row) =>
          sum + (row?.filter((v, k) => v !== row[k - 1]).length ?? 0),
        0,
      );
      assert.ok(runs - board.queue.length >= 40, String(n));
    }
  }
});

test("Android tutorial starts with two uneven columns and removes the destination", () => {
  const { board } = level(1);
  assert.deepEqual(board.slice(0, 5), [
    [2, 1, 1],
    [1, 2, 1, 1, 1],
    [0, 0, 0],
    [2, 2, 2, 2],
    [0, 0, 0],
  ]);
  const next = move(board, 2, 4);
  assert.equal(next[4], null);
  assert.deepEqual(next[2], []);
  assert.equal(move(next, 0, 4), undefined);
  assert.deepEqual(houses(next), [1, 2]);
  assert.deepEqual(board.queue, [0, 1, 2]);
});

test("a sleeping row stays until its house opens, then clears in the same move", () => {
  const board = makeBoard("000/000/111/2222/22/111", "012");
  const sleeping = move(board, 3, 4);
  assert.ok(asleep(sleeping[4]));
  assert.equal(move(sleeping, 4, 3), undefined);
  const clear = [];
  const next = move(sleeping, 0, 1, clear);
  assert.deepEqual(clear, [1, 4]);
  assert.equal(next[4], null);
  assert.deepEqual(next.queue, [1]);
});

test("one bed takes just one exposed cat and lets it return", () => {
  const b = level(1).board;
  const next = move(b, 2, 12);
  assert.deepEqual(next[2], [0, 0]);
  assert.deepEqual(next[12], [0]);
  assert.equal(move(next, 2, 12), undefined);
  assert.deepEqual(move(next, 12, 2), b);
  const mixed = [[0, 2, 2, 2], [1, 0, 1, 2], [], [0, 1, 1, 1, 1, 2]];
  assert.equal(moveSize(mixed, 0, 1), 2);
  assert.equal(moveSize(mixed, 0, 2), 3);
  assert.equal(moveSize(mixed, 0, 3), 0);
  assert.equal(move(mixed, 0, 3), undefined);
  assert.equal(move([[1], [0]], 0, 1), undefined);
});
test("the sealed box opens only after a clearance and undo restores it", () => {
  const { board, solution } = level(3);
  assert.equal(board.parcel, 6);
  assert.equal(move(board, 6, 1), undefined);
  assert.equal(organize(board, 6), undefined);
  const history = [];
  replay(3, solution, history);
  const first = history.findIndex((h) => h.cleared.length);
  assert.equal(history[first].board.parcel, 6);
  assert.equal(history[first + 1].board.parcel, undefined);
  assert.deepEqual(history[first + 1].board[6], board[6]);
});
test("tools, off-route hints, replay and exhausted actions", () => {
  const history = [];
  const moves = [
    [EXTRA, 0],
    [SORT, 1],
  ];
  const b = replay(1, moves, history);
  assert.deepEqual(b[5], []);
  assert.deepEqual(b[1], [2, 1, 1, 1, 1]);
  assert.equal(history.length, 2);
  assert.ok(move(b, ...hint(b)));
  assert.ok(valid(1, [...moves, ...solve(b)]));
  assert.equal(replay(1, [...moves, [EXTRA, 0]]), false);
  assert.equal(
    replay(1, [
      [SORT, 1],
      [SORT, 1],
      [SORT, 1],
    ]),
    false,
  );
  assert.equal(addShelf(level(40).board, maxShelves), undefined);
  assert.ok(!valid(1, [...level(1).solution, [EXTRA, 0]]));
  const locked = makeBoard("010101/101010");
  locked[12] = [2];
  locked[13] = [3];
  assert.ok(stuck(locked));
  assert.equal(hint(locked), false);
});
