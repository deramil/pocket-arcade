import test from "node:test";
import assert from "node:assert/strict";
import {
  initialBoard,
  advance,
  turns,
  checkerPaths,
  forcedMove,
  botTurn,
  rollDice,
  bar,
  borneOff,
  pipCount,
  score,
} from "./public/backgammon.js";

const position = (points) => Object.assign(Array(26).fill(0), points);
const mirror = (board) =>
  board
    .slice()
    .reverse()
    .map((v) => -v);

test("opening setup, direction, pip counts and dice", () => {
  const board = initialBoard();
  for (const side of [1, -1]) {
    assert.equal(pipCount(board, side), 167);
    assert.equal(borneOff(board, side), 0);
    for (const line of turns(board, side, [6, 1])) {
      assert.equal(line.length, 2);
      const next = line.reduce((p, m) => advance(p, side, m), board);
      assert.equal(pipCount(next, side), 160);
    }
  }
  for (let i = 0; i < 80; i++) {
    const [a, b] = rollDice(true);
    assert.notEqual(a, b);
    const dice = rollDice();
    assert.ok(dice.every((n) => n > 0 && n <= 6));
    assert.equal(dice.length, dice[0] === dice[1] ? 4 : 2);
  }
});

test("bar takes priority, a blot is hit, a made point blocks", () => {
  const board = position({ 25: 1, 24: -2, 22: -1, 6: 4 });
  for (const side of [1, -1]) {
    const start = side === 1 ? board : mirror(board);
    const lines = turns(start, side, [1, 3]);
    assert.ok(lines.length);
    for (const [first] of lines) {
      assert.equal(first.from, bar(side));
      assert.equal(first.die, 3);
      const next = advance(start, side, first);
      assert.equal(next[first.to], side);
      assert.equal(next[bar(-side)], -side);
      assert.equal(next[bar(side)], 0);
      assert.equal(start[bar(side)], side);
    }
  }
  board[22] = -2;
  assert.deepEqual(turns(board, 1, [1, 3]), []);
});

test("reject a first move that strands the next die, prefer the larger forced die", () => {
  const board = position({ 8: 1, 6: -2 });
  // 8 -> 7 -> 5 is the only way to play both.
  assert.deepEqual(
    turns(board, 1, [2, 1]).map((line) => line.map((m) => m.to)),
    [[7, 5]],
  );
  // Playing 4 first would bear off immediately and waste the 2.
  assert.deepEqual(
    turns(position({ 4: 1 }), 1, [4, 2]).map((line) => line.map((m) => m.die)),
    [[2, 4]],
  );
  const forced = position({ 8: 1, 5: -2 });
  assert.deepEqual(turns(forced, 1, [1, 2]), [[{ from: 8, to: 6, die: 2 }]]);
  assert.deepEqual(turns(position({ 1: 1 }), 1, [1, 6]), [
    [{ from: 1, to: null, die: 6 }],
  ]);
});

test("auto-play enters on the only open point and stops when the second die has options", () => {
  const white = position({
    25: 1,
    24: -3,
    22: -3,
    21: -3,
    20: -3,
    19: -3,
    10: 14,
  });
  for (const side of [1, -1]) {
    const board = side === 1 ? white : mirror(white);
    const move = forcedMove(turns(board, side, [5, 2]));
    assert.deepEqual(move, {
      from: bar(side),
      to: side === 1 ? 23 : 2,
      die: 2,
    });
    const next = turns(advance(board, side, move), side, [5]);
    assert.equal(next.length, 2);
    assert.equal(forcedMove(next), null);
  }
  assert.equal(forcedMove([]), null);
});

test("forced bearing off handles high doubles and never chooses between distinct plays", () => {
  let board = position({ 1: 2, 3: 1, 5: 1 });
  for (let count = 4; count; count--) {
    const move = forcedMove(turns(board, 1, Array(count).fill(6)));
    assert.equal(move.to, null);
    board = advance(board, 1, move);
  }
  assert.equal(borneOff(board, 1), 15);
  assert.equal(forcedMove(turns(position({ 4: 1, 6: 1 }), 1, [4, 6])), null);
  assert.equal(forcedMove(turns(position({ 1: 2 }), 1, [5, 6])).to, null);
  assert.equal(forcedMove(turns(initialBoard(), 1, [2, 1])), null);
});

test("checker destinations include single dice and their legal sum in both directions", () => {
  for (const side of [1, -1]) {
    const from = side === 1 ? 24 : 1;
    const paths = checkerPaths(turns(initialBoard(), side, [2, 1]), from);
    assert.equal(paths.size, 3);
    assert.equal(paths.get(from - side).length, 1);
    assert.equal(paths.get(from - 2 * side).length, 1);
    assert.deepEqual(
      paths.get(from - 3 * side).map((m) => m.die),
      [2, 1],
    );
  }
});

test("a combination must follow one checker through legal intermediate points", () => {
  const board = position({ 8: 1, 6: -2, 7: -1, 5: -1, 13: 1 });
  const paths = () => checkerPaths(turns(board, 1, [2, 1]), 8);
  const route = paths().get(5);
  assert.deepEqual(
    route.map((m) => m.to),
    [7, 5],
  );
  const after = route.reduce((b, m) => advance(b, 1, m), board);
  assert.equal(after[bar(-1)], -2);
  assert.equal(after[5], 1);
  board[7] = -2;
  assert.equal(paths().size, 0);
  board[6] = 0;
  board[5] = -2;
  assert.equal(paths().has(5), false);
  const enter = (count) =>
    checkerPaths(turns(position({ 25: count }), 1, [2, 1]), 25);
  assert.equal(enter(1).has(22), true);
  assert.equal(enter(2).has(22), false);
});

test("doubles allow every legal prefix and direct bear-off takes priority", () => {
  const paths = checkerPaths(turns(position({ 8: 1 }), 1, [2, 2, 2, 2]), 8);
  assert.deepEqual([...paths.keys()], [6, 4, 2, null]);
  assert.equal(paths.get(null).length, 4);
  const direct = checkerPaths(turns(position({ 3: 1, 1: 1 }), 1, [1, 3]), 3);
  assert.deepEqual(direct.get(null), [{ from: 3, to: null, die: 3 }]);
});

test("doubles play up to four times, including the first legal bear off", () => {
  const lines = turns(position({ 8: 1 }), 1, [2, 2, 2, 2]);
  assert.deepEqual(
    lines[0].map((m) => m.to),
    [6, 4, 2, null],
  );
  assert.equal(turns(position({ 8: 1, 2: -2 }), 1, [2, 2, 2, 2])[0].length, 2);
});

test("bearing off requires all checkers home, oversized die only removes farthest", () => {
  for (const side of [1, -1]) {
    const check = (points, die) =>
      turns(side === 1 ? position(points) : mirror(position(points)), side, [
        die,
      ]).map(([m]) => m);
    assert.ok(check({ 7: 1, 3: 1 }, 3).every((m) => m.to !== null));
    const [move] = check({ 2: 1, 4: 2 }, 6);
    assert.equal(move.from, side === 1 ? 4 : 21);
    assert.equal(move.to, null);
    assert.equal(check({ 2: 1, 4: 2 }, 6).length, 1);
    assert.ok(check({ 2: 1, 4: 2 }, 2).some((m) => m.to === null));
  }
});

test("single, gammon, backgammon including the bar", () => {
  assert.equal(score(position({ 2: -14 }), 1), 1);
  assert.equal(score(position({ 7: -15 }), 1), 2);
  assert.equal(score(position({ 6: -1, 9: -14 }), 1), 3);
  assert.equal(score(position({ 0: -1, 9: -14 }), 1), 3);
  assert.equal(score(position({ 25: 2, 18: 13 }), -1), 3);
});

test("bots can finish a complete game using legal turns", () => {
  let board = initialBoard(),
    seed = 39;
  const die = () => 1 + ((seed = (seed * 16807) % 2147483647) % 6);
  for (let i = 0; i < 400; i++) {
    const side = i % 2 ? -1 : 1;
    const a = die(),
      b = die(),
      dice = a === b ? [a, a, a, a] : [a, b];
    const lines = turns(board, side, dice);
    const chosen = botTurn(board, side, lines);
    if (!lines.length) continue;
    assert.ok(lines.includes(chosen));
    for (const move of chosen) {
      assert.equal(board[move.from] * side > 0, true);
      const before = borneOff(board, side);
      board = advance(board, side, move);
      assert.equal(borneOff(board, side), before + (move.to === null ? 1 : 0));
    }
    if (borneOff(board, side) === 15) return;
  }
  assert.fail("Game did not finish");
});
