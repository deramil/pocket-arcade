import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { parseInfo, grade, terminalScore } from "./public/chess-analysis.js";

test("UCI scores and mate distances are normalized to White", () => {
  const cp =
    "info depth 13 seldepth 17 multipv 1 score cp -87 nodes 3125 pv h7h8q e8d7";
  assert.deepEqual(parseInfo(cp, 0), {
    depth: 13,
    cp: -87,
    mate: null,
    pv: ["h7h8q", "e8d7"],
  });
  assert.equal(parseInfo(cp, 1).cp, 87);
  assert.equal(parseInfo(cp.replace("-87", "-87 lowerbound"), 1), undefined);
  const mate = parseInfo("info depth 4 score mate 1 nodes 101 pv d8h4", 3);
  assert.equal(mate.mate, 1);
  assert.ok(mate.cp < 0);
});

test("grades respect mover perspective, best moves, missed mates and forced losses", () => {
  const neutral = { cp: 0, pv: ["e2e4"] };
  const bad = { cp: -300, pv: [] };
  const white = { color: "w", lan: "g2g4" };
  const black = { color: "b", lan: "g7g5" };
  assert.equal(grade(neutral, bad, white).label, "blunder");
  assert.equal(grade(neutral, bad, black).label, "good");
  assert.equal(grade(neutral, { cp: -70 }, white).label, "inaccuracy");
  assert.equal(grade(neutral, { cp: 150 }, black).label, "mistake");
  assert.equal(grade(neutral, bad, { color: "w", lan: "e2e4" }).accuracy, 100);
  const mate = { cp: 10000, mate: 2, pv: ["d1h5"] };
  assert.equal(grade(mate, neutral, white).missed, true);
  assert.equal(grade(neutral, mate, black).allows, true);
  assert.equal(grade(mate, mate, black).allows, false);
});

test("use exact terminal scores for mate and repetition, keep unfinished positions for engine evaluation", () => {
  const board = new Chess();
  assert.equal(terminalScore(board), undefined);
  for (const move of ["f3", "e5", "g4", "Qh4#"]) board.move(move);
  assert.deepEqual(terminalScore(board), { cp: -10000, mate: 0, pv: [] });
  board.reset();
  for (const move of ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"])
    board.move(move);
  assert.equal(terminalScore(board).cp, 0);
});
