import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createRooms } from "./room-service.js";
import { turns, botTurn } from "./public/backgammon.js";

const bg = "backgammon";
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let time = 1000000,
    rooms;
  const restart = () =>
    (rooms = createRooms(
      db,
      Number,
      () => time,
      (kind) => "https://example.invalid/?start=" + kind + "_",
    ));
  restart();
  const ids = ["a", "b", "c", "d"].map((s) =>
    rooms.login({ guest: s.repeat(64) }),
  );
  const send = (id, action = "status", args = {}, kind = bg) =>
    rooms.command(id, kind, { action, ...args });
  const act = (id, action, body = {}) => {
    const { game } = send(id);
    return send(id, action, { game: game.id, version: game.version, ...body });
  };
  return {
    ids,
    send,
    act,
    restart,
    db,
    login: rooms.login,
    advance(ms) {
      time += ms;
      rooms.sweep();
    },
  };
}

test("single seat across games, queues split by game and identity pool, lease and expiry", (t) => {
  const {
    ids: [a, b, c, d],
    act,
    login,
    send,
    advance,
  } = fixture(t);
  const tg = login({ auth: "12" });
  assert.equal(send(a, "join").key, "queue");
  assert.equal(send(a, "join", {}, "chess").issue, "unavailable");
  assert.equal(send(tg, "join").key, "queue");
  assert.equal(send(b, "join", {}, "chess").key, "queue");
  send(c, "join");
  act(a, "ready");
  const board = act(c, "ready").game;
  assert.equal(board.kind, bg);
  assert.equal(send(a).game.id, board.id);
  const chess = send(d, "join", {}, "chess").game;
  assert.equal(chess.kind, "chess");
  assert.notEqual(chess.id, board.id);
  assert.equal(send(b).other, "chess");
  assert.equal(send(a, "status", {}, "chess").game, undefined);
  advance(26000);
  assert.equal(send(tg).key, "lobby");
  advance(280000);
  assert.equal(send(a).game.result.reason, "timeout");
  assert.notEqual(send(a).game.result.winner, board.turn);
});

test("invitations bind a game and recipient and keep the same account number", (t) => {
  const {
    ids: [a, b, c],
    send,
    restart,
    login,
  } = fixture(t);
  const { token } = send(a, "challenge", { target: b }).outgoing;
  assert.equal(send(b, "status", {}, "chess").id, b);
  assert.equal(send(b, "status", {}, "chess").incoming.length, 0);
  assert.equal(send(c, "acceptInvite", { token }).issue, "invalidLink");
  assert.equal(
    send(b, "acceptInvite", { token }, "chess").issue,
    "invalidLink",
  );
  restart();
  assert.equal(send(b).incoming[0].host, a);
  assert.equal(send(b, "acceptInvite", { token }).game.friendly, true);
  assert.equal(send(c, "acceptInvite", { token }).issue, "invalidLink");
  const tg = login({ auth: "13" });
  assert.match(send(tg, "makeLink").linkBase, /backgammon_$/);
});

test("server controls dice, checks both seats and versions, and recovers a partial turn", (t) => {
  const {
    ids: [a, b, c],
    send,
    act,
    restart,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "ready");
  const g = act(b, "ready").game;
  const p = g.position;
  assert.notEqual(...p.dice);
  const me = g[g.turn].id,
    other = me === a ? b : a;
  const move = turns(p.board, p.turn, p.dice)[0][0];
  assert.ok(act(other, "move", move).rejected);
  assert.ok(act(me, "move", { ...move, die: 19 }).rejected);
  assert.ok(act(me, "move", { ...move, auto: true }).rejected);
  assert.ok(act(me, "roll", { dice: [6, 6] }).rejected);
  assert.ok(act(me, "end").rejected);
  assert.ok(
    send(c, "move", { game: g.id, version: g.version, ...move }).rejected,
  );
  const step = act(me, "move", move).game;
  assert.ok(act(me, "undo", { version: g.version }).rejected);
  restart();
  assert.deepEqual(send(other).game, step);
  assert.deepEqual(act(me, "undo").game.position, p);
  act(me, "resign");
  act(me, "dismiss");
  const chess = send(me, "status", {}, "chess");
  assert.equal(chess.elo, 1200);
  assert.equal(chess.history.games.length, 0);
});

test("online combined moves are validated and saved atomically, with one turn bonus", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    db,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "ready");
  const g = act(b, "ready").game;
  const side = g.turn,
    player = g[side].id;
  const other = player === a ? b : a;
  const from = side === "w" ? 24 : 1;
  const to = from - 3 * g.position.turn;
  g.position.dice = [2, 1];
  db.prepare("UPDATE rooms SET data=? WHERE id=?").run(JSON.stringify(g), g.id);
  assert.ok(act(other, "movePath", { from, to }).rejected);
  assert.ok(act(player, "movePath", { from, to: 14 }).rejected);
  assert.deepEqual(send(player).game.position.moves, []);
  const played = act(player, "movePath", { from, to }).game;
  assert.equal(played.version, g.version + 1);
  assert.deepEqual(
    played.position.moves.map((m) => m.die),
    [2, 1],
  );
  assert.deepEqual(send(other).game, played);
  assert.equal(played[side].ms, g[side].ms);
  assert.equal(act(player, "undo").game.position.moves.length, 1);
  assert.deepEqual(act(player, "undo").game.position, g.position);
  act(player, "movePath", { from, to });
  assert.equal(act(player, "end").game[side].ms, g[side].ms + 10000);
});

test("online backgammon plays through bear off and cannot be changed after the win", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    db,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "ready");
  let g = act(b, "ready").game;
  for (let i = 0; i < 500 && !g.result; i++) {
    const player = g[g.turn].id;
    if (!g.position.dice.length) g = act(player, "roll").game;
    const { board, turn, dice } = g.position;
    const line = botTurn(board, turn, turns(board, turn, dice));
    for (const move of line) {
      const response = act(player, "move", move);
      assert.equal(response.rejected, false);
      g = response.game;
      if (g.result) break;
    }
    if (!g.result) g = act(player, "end").game;
  }
  assert.equal(g.result.reason, "off");
  assert.ok([1, 2, 3].includes(g.result.points));
  assert.equal(act(a, "undo").rejected, true);
  assert.equal(db.prepare("SELECT count(*) n FROM chess_history").get().n, 0);
});

test("doubles and forced passes each earn exactly one increment", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    db,
    advance,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "ready");
  let g = act(b, "ready").game;
  const save = () =>
    db
      .prepare("UPDATE rooms SET data=? WHERE id=?")
      .run(JSON.stringify(g), g.id);
  const first = g.turn;
  const player = g[first].id;
  g.position.opening = false;
  g.position.dice = [2, 2, 2, 2];
  save();
  const line = turns(g.position.board, g.position.turn, g.position.dice)[0];
  assert.equal(line.length, 4);
  for (const move of line) {
    advance(1000);
    g = act(player, "move", move).game;
  }
  assert.equal(g[first].ms, 176000);
  g = act(player, "end").game;
  assert.equal(g[first].ms, 186000);
  const blocked = g.turn;
  const sign = g.position.turn;
  const board = Array(26).fill(0);
  board[sign === 1 ? 25 : 0] = sign;
  board[10] = 14 * sign;
  board[sign === 1 ? 24 : 1] = -7 * sign;
  board[sign === 1 ? 23 : 2] = -8 * sign;
  g.position.board = board;
  g.position.dice = [1, 2];
  save();
  advance(500);
  g = act(g[blocked].id, "end").game;
  assert.equal(g[blocked].ms, 189500);
  assert.equal(g.turn, first);
});

test("legacy chess seats, positions and pending invitations migrate in place", (t) => {
  const {
    ids: [a, b, c],
    send,
    db,
    restart,
  } = fixture(t);
  send(a, "join", {}, "chess");
  const lobby = send(b, "join", {}, "chess").game;
  const ready = { game: lobby.id, version: lobby.version };
  send(a, "ready", ready, "chess");
  const game = send(b, "ready", ready, "chess").game;
  const link = send(c, "makeLink", {}, "chess").outgoing;
  db.exec(`
    ALTER TABLE room_players RENAME TO chess_players;
    ALTER TABLE rooms RENAME TO chess_games;
    ALTER TABLE room_invites RENAME TO chess_invites;
    ALTER TABLE chess_invites DROP COLUMN kind;
    UPDATE chess_games SET data=json_remove(data,'$.kind');
  `);
  restart();
  restart();
  assert.deepEqual(send(a, "status", {}, "chess").game, game);
  assert.deepEqual(send(c, "status", {}, "chess").outgoing, link);
});

test("lobby waits indefinitely, validates proposals and requires both consents on the latest settings", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    advance,
    restart,
  } = fixture(t);
  send(a, "join");
  const { game: g, side } = send(b, "join");
  assert.equal(g.phase, "lobby");
  assert.equal(g.position, undefined);
  assert.ok(act(a, "roll").rejected);
  for (const args of [
    { seconds: 59, target: 1 },
    { seconds: 60, target: 2 },
    { seconds: 86401, target: 1 },
    { seconds: 60, target: 3, increment: 60 },
    { seconds: 61.5, target: 3 },
  ]) {
    assert.ok(act(b, "settings", args).rejected);
  }
  assert.equal(act(b, "ready").game.ready[side], true);
  assert.equal(act(b, "unready").game.ready[side], false);
  const old = act(b, "ready").game;
  const proposal = act(a, "settings", { seconds: 125, target: 7 }).game;
  assert.deepEqual(proposal.ready, { w: false, b: false });
  assert.ok(act(b, "ready", { version: old.version }).rejected);
  advance(1e8);
  restart();
  assert.deepEqual(send(b).game, proposal);
  act(a, "ready");
  const live = act(b, "ready", { version: proposal.version }).game;
  assert.equal(live.phase, "playing");
  assert.equal(live.w.ms, 875000);
  assert.ok(act(a, "settings", { seconds: 60, target: 1 }).rejected);
  assert.ok(act(b, "leaveLobby").rejected);
});

// Put the final checker one pip from home to exercise settlement via the real
// move validator, with no dependency on the random opening roll.
function bearOff(db, g, act, winner, points) {
  const p = g.position;
  const sign = winner === "w" ? 1 : -1;
  g.turn = winner;
  p.turn = sign;
  p.moves = [];
  p.dice = [1, 6];
  p.board = Array(26).fill(0);
  p.board[sign === 1 ? 1 : 24] = sign;
  p.board[9] = -sign * (points === 2 ? 15 : 14);
  if (points === 3) p.board[sign === 1 ? 0 : 25] = -sign;
  db.prepare("UPDATE rooms SET data=?,deadline=? WHERE id=?").run(
    JSON.stringify(g),
    g.at + g[winner].ms,
    g.id,
  );
  return act(g[winner].id, "move", turns(p.board, p.turn, p.dice)[0][0]).game;
}

test("3 x 1 minute bank, one bonus per completed turn, carry through interval, single + gammon wins", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    advance,
    restart,
    db,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "settings", { seconds: 60, target: 3 });
  act(b, "ready");
  let g = act(a, "ready").game;
  const side = g.turn;
  const rival = side === "w" ? "b" : "w";
  const me = g[side].id;
  const them = g[rival].id;
  assert.equal(g.w.ms, 180000);
  assert.equal(g.b.ms, 180000);
  const p = g.position,
    line = turns(p.board, p.turn, p.dice)[0];
  advance(100000);
  assert.equal(act(me, "move", line[0]).game[side].ms, 80000);
  assert.equal(act(me, "undo").game[side].ms, 80000);
  for (const step of line)
    assert.equal(act(me, "move", step).game[side].ms, 80000);
  g = act(me, "end").game;
  assert.equal(g[side].ms, 90000);
  assert.equal(act(me, "end").rejected, true);
  advance(3000);
  g = act(them, "roll").game;
  assert.equal(g[rival].ms, 177000);
  g = bearOff(db, g, act, rival, 1);
  assert.equal(g[rival].ms, 187000);
  assert.equal(g.scores[rival], 1);
  assert.equal(g.phase, "interval");
  assert.ok(act(them, "roll").rejected);
  restart();
  advance(5999);
  assert.deepEqual(send(a).game, g);
  advance(1);
  g = send(a).game;
  assert.equal(g.phase, "playing");
  assert.equal(g.position.opening, true);
  assert.equal(g[side].ms, 90000);
  assert.equal(g[rival].ms, 187000);
  assert.equal(g.scores[rival], 1);
  g = bearOff(db, g, act, rival, 2);
  assert.equal(g.scores[rival], 3);
  assert.equal(g.phase, "finished");
  assert.equal(g.result.winner, rival);
  assert.deepEqual(
    g.hands.map((h) => h.points),
    [1, 2],
  );
});

test("backgammon adds three points and can overshoot the target, timeout ends the whole match", (t) => {
  const {
    ids: [a, b],
    send,
    act,
    advance,
    db,
  } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "settings", { seconds: 60, target: 5 });
  act(a, "ready");
  let g = act(b, "ready").game;
  for (const winner of ["w", "b", "w"]) {
    g = bearOff(db, g, act, winner, 3);
    advance(6000);
    g = send(a).game;
  }
  assert.deepEqual(g.scores, { w: 6, b: 3 });
  assert.equal(g.result.winner, "w");
  act(a, "rematch");
  const lobby = act(b, "acceptRematch").game;
  assert.deepEqual(lobby.scores, { w: 0, b: 0 });
  assert.deepEqual(lobby.hands, []);
  act(a, "ready");
  g = act(b, "ready").game;
  advance(300000);
  assert.equal(send(a).game.result.reason, "timeout");
  assert.notEqual(send(a).game.result.winner, g.turn);
});
