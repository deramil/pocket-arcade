import { randomInt } from "node:crypto";
import {
  initialBoard,
  turns,
  forcedMove,
  checkerPaths,
  advance,
  without,
  borneOff,
  score,
} from "./public/backgammon.js";

function roll(opening = false) {
  const a = randomInt(1, 7);
  let b = randomInt(1, 7);
  while (opening && a === b) b = randomInt(1, 7);
  return a === b ? [a, a, a, a] : [a, b];
}

export const backgammonAdapter = {
  initial: () => ({ scores: { w: 0, b: 0 }, hands: [] }),
  bonus(g, body, result) {
    // Bearing off the final checker completes a turn without an "end" command.
    return body.action === "end" || result?.reason === "off"
      ? g.settings.increment * 1000
      : 0;
  },
  continueMatch(g, result, now) {
    if (result.reason !== "off") return false;
    g.scores[result.winner] += result.points;
    g.hands.push({ ...result, at: now });
    if (g.scores[result.winner] >= g.settings.target) return false;
    g.phase = "interval";
    g.nextAt = now + 6000;
    return true;
  },
  start() {
    const dice = roll(true);
    const white = dice[0] > dice[1];
    return {
      turn: white ? "w" : "b",
      position: {
        mode: "online",
        board: initialBoard(),
        turn: white ? 1 : -1,
        dice,
        opening: true,
        moves: [],
      },
    };
  },
  act(g, side, body) {
    if (g.turn !== side) return false;
    const p = g.position;
    if (body.action === "roll" && !p.dice.length) {
      p.dice = roll();
      return;
    }
    if (!p.dice.length) return false;
    if (body.action === "undo" && p.moves.length) {
      p.moves.pop();
      return;
    }
    if (!["move", "movePath", "end"].includes(body.action)) return false;
    const board = p.moves.reduce((b, m) => advance(b, p.turn, m), p.board);
    const left = p.moves.reduce((d, m) => without(d, m.die), p.dice);
    const choices = turns(board, p.turn, left);
    if (body.action === "end") {
      if (choices.length) return false;
      p.board = board;
      p.turn *= -1;
      p.opening = false;
      p.dice = [];
      p.moves = [];
      g.turn = side === "w" ? "b" : "w";
      return;
    }
    let path;
    if (body.action === "movePath") {
      path = checkerPaths(choices, body.from).get(body.to);
      if (!path || path.length < 2) return false;
    } else {
      const step = choices.find(
        ([m]) => m.from === body.from && m.to === body.to && m.die === body.die,
      )?.[0];
      if (!step) return false;
      if (body.auto === true) {
        if (forcedMove(choices) !== step) return false;
        path = [{ ...step, auto: true }];
      } else path = [step];
    }
    p.moves.push(...path);
    const after = path.reduce((b, m) => advance(b, p.turn, m), board);
    if (borneOff(after, p.turn) === 15)
      return { winner: side, reason: "off", points: score(after, p.turn) };
  },
};
