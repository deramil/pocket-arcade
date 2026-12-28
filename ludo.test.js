import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createRooms } from "./room-service.js";
import {
  startLudo,
  playLudo,
  ludoMoves,
  automaticLudo,
  botLudo,
  square,
  HOME,
} from "./public/ludo.js";

const roll = (b, d) => playLudo(b, b.turn, { action: "roll" }, () => d);
const move = (b, piece, boost = false) =>
  playLudo(b, b.turn, { action: "move", piece, boost });

test("Ludo yard, six bonus, start stacking, forced pass and exact finish", () => {
  assert.throws(() => startLudo(5));
  const b = startLudo(2);
  assert.equal(square(2, 1, 0), 26);
  assert.equal(square(3, 1, 0), 13);
  assert.equal(square(4, 3, 13), 0);
  assert.equal(square(4, 0, 51), null);
  assert.equal(playLudo(b, 1, { action: "roll" }), false);
  roll(b, 3);
  assert.equal(b.turn, 1);
  assert.ok(b.last.pass);
  roll(b, 6);
  assert.equal(roll(b, 2), false);
  assert.equal(move(b, 8), false);
  assert.ok(move(b, 0));
  assert.equal(b.pieces[1][0], 0);
  assert.equal(b.turn, 1);
  roll(b, 6);
  assert.equal(move(b, 0, true), false);
  assert.ok(move(b, 1));
  assert.deepEqual(b.pieces[1], [0, 0, -1, -1]);
  b.pieces[1] = [55, 56, 56, 56];
  roll(b, 2);
  assert.equal(b.turn, 0);
  roll(b, 2);
  roll(b, 1);
  assert.ok(move(b, 0));
  assert.equal(b.winner, 1);
  assert.equal(roll(b, 1), false);
});
test("Four sixes can enter four pieces without stacking elsewhere", () => {
  for (const n of [2, 3, 4])
    for (const mode of ["classic", "advanced"]) {
      const b = startLudo(n, mode);
      for (let i = 0; i < 4; i++) {
        roll(b, 6);
        assert.equal(!!automaticLudo(b), i === 0);
        if (i) assert.ok(ludoMoves(b).some((m) => m.from === 0 && m.to === 6));
        assert.ok(move(b, i));
        assert.equal(b.turn, 0);
      }
      assert.deepEqual(b.pieces[0], [0, 0, 0, 0]);
      roll(b, 6);
      assert.equal(automaticLudo(b).move.to, 6);
      assert.ok(move(b, 2));
      roll(b, 6);
      assert.equal(move(b, 0), false);
      assert.ok(move(b, 2));
      assert.deepEqual(b.pieces[0], [0, 0, 12, 0]);
    }
});
test("Only the owner can land on a start, even when empty, via +2 or in teams", () => {
  for (const n of [2, 3, 4])
    for (const teams of n === 4 ? [true, false] : [false])
      for (const mode of ["classic", "advanced"])
        for (let seat = 0; seat < n; seat++)
          for (const target of [13, 26, 39]) {
            const b = startLudo(n, mode, teams);
            b.turn = seat;
            b.die = 3;
            b.pieces[seat] = [target - 3, target - 5, target - 2, -1];
            for (const count of [0, 1, 4]) {
              for (let s = 0; s < n; s++)
                if (s !== seat) b.pieces[s].fill(0, 0, count);
              assert.equal(move(b, 0), false);
              assert.equal(move(b, 1, true), false);
              assert.ok(
                ludoMoves(b).every((m) => m.to !== target && !m.capture),
              );
            }
            assert.ok(move(b, 2));
            assert.equal(b.pieces[seat][2], target + 1);
          }
});
test("Partners share a square, rivals can only pass it until a partner leaves", () => {
  for (const mode of ["classic", "advanced"]) {
    const b = startLudo(4, mode, true);
    b.pieces[0][0] = 2;
    b.pieces[2][0] = 30;
    b.pieces[1] = [40, 42, 46, -1];
    roll(b, 2);
    assert.ok(move(b, 0));
    assert.equal(b.last.capture, null);
    assert.ok(b.last.paired);
    assert.equal(b.turn, 1);
    roll(b, 1);
    assert.equal(move(b, 0, true), false);
    assert.equal(move(b, 1), false);
    assert.ok(move(b, 2));
    assert.equal(b.pieces[0][0], 4);
    assert.equal(b.pieces[2][0], 30);
    roll(b, 2);
    assert.ok(move(b, 0));
    b.pieces[3][0] = 15;
    roll(b, 2);
    assert.ok(move(b, 0));
    assert.equal(b.pieces[0][0], -1);
    assert.equal(b.pieces[2][0], 32);
  }
});
test("Teams need eight home, skipping a finished player even after a six or pass", () => {
  assert.throws(() => startLudo(3, "classic", true));
  const b = startLudo(4, "classic", true);
  b.pieces[0] = [50, 56, 56, 56];
  b.pieces[2] = [55, 56, 56, 56];
  roll(b, 6);
  assert.ok(move(b, 0));
  assert.equal(b.turn, 1);
  assert.equal(b.winner, null);
  roll(b, 1);
  roll(b, 2);
  roll(b, 1);
  assert.equal(b.turn, 1);
  roll(b, 2);
  roll(b, 1);
  assert.ok(move(b, 0));
  assert.equal(b.winner, 2);
});
test("Team games finish with bots in both rulesets", () => {
  let seed = 123;
  for (const mode of ["classic", "advanced"]) {
    const b = startLudo(4, mode, true);
    for (let i = 0; i < 5000 && b.winner === null; i++)
      assert.ok(
        playLudo(
          b,
          b.turn,
          botLudo(b),
          () => 1 + ((seed = (seed * 16807) % 2147483647) % 6),
        ),
      );
    assert.notEqual(b.winner, null);
    for (const seat of [b.winner, (b.winner + 2) % 4])
      assert.deepEqual(b.pieces[seat], Array(4).fill(HOME));
  }
});
test("A roll saved before the start rule changed cannot stall the game", () => {
  const b = startLudo(2);
  delete b.teams;
  b.die = 3;
  b.pieces[0][0] = 23;
  b.pieces[1][0] = 0;
  assert.equal(automaticLudo(b).move.action, "pass");
  assert.ok(playLudo(b, 0, botLudo(b)));
  assert.equal(b.turn, 1);
  assert.equal(b.pieces[1][0], 0);
});
test("Ludo safe stars, captures, bonus and single-use optional boost", () => {
  for (const mode of ["classic", "advanced"]) {
    const b = startLudo(4, mode);
    b.pieces[0][0] = 5;
    b.pieces[1][0] = 47;
    roll(b, 3);
    move(b, 0);
    assert.equal(b.pieces[1][0], mode === "advanced" ? 47 : -1);
    assert.equal(b.turn, 1);
    b.pieces[1][1] = 2;
    b.pieces[2][0] = 45;
    roll(b, 4);
    move(b, 1);
    assert.equal(b.pieces[2][0], -1);
    assert.equal(b.turn, mode === "advanced" ? 1 : 2);
  }
  const b = startLudo(2, "advanced");
  b.pieces[0] = [0, 2, 56, 56];
  roll(b, 2);
  assert.equal(move(b, 0), false);
  assert.equal(playLudo(b, 0, { action: "pass" }), false);
  assert.ok(move(b, 0, true));
  assert.equal(b.pieces[0][0], 4);
  roll(b, 1);
  roll(b, 1);
  assert.equal(move(b, 0, true), false);
  assert.ok(move(b, 0));
  b.pieces[1] = [49, 54, 56, 56];
  roll(b, 5);
  assert.ok(ludoMoves(b).every((m) => m.boost));
  assert.equal(automaticLudo(b), undefined);
  assert.ok(playLudo(b, 1, { action: "pass" }));
  assert.equal(b.boost[1], true);
});
test("Bots finish full 2, 3 and 4 player games in both modes", () => {
  let seed = 5;
  const die = () => 1 + ((seed = (seed * 16807) % 2147483647) % 6);
  for (const n of [2, 3, 4])
    for (const mode of ["classic", "advanced"]) {
      const b = startLudo(n, mode);
      for (let i = 0; i < 3000 && b.winner === null; i++)
        assert.ok(playLudo(b, b.turn, botLudo(b), die));
      assert.notEqual(b.winner, null);
      assert.deepEqual(b.pieces[b.winner], Array(4).fill(HOME));
    }
});

function setup() {
  let time = 100;
  const db = new DatabaseSync(":memory:");
  const make = () =>
    createRooms(
      db,
      Number,
      () => time,
      (kind) => "https://example.test/" + kind + "_",
    );
  let rooms = make();
  const ids = Array.from({ length: 10 }, (_, i) =>
    rooms.login({ guest: (i + 1).toString(16).repeat(64) }),
  );
  const state = (id) => rooms.state(id, "ludo").game;
  const call = (id, action, params = {}) => {
    const g = state(id);
    return rooms.command(id, "ludo", {
      action,
      game: g?.id,
      version: g?.version,
      ...params,
    });
  };
  return {
    db,
    ids,
    state,
    call,
    get rooms() {
      return rooms;
    },
    restart() {
      rooms = make();
    },
    advance(ms) {
      time += ms;
      rooms.sweep();
    },
  };
}
test("An online forced move completes server-side without a miss or consuming +2", () => {
  for (const mode of ["classic", "advanced"]) {
    const {
      call,
      state,
      advance,
      ids: [a, b],
      db,
      restart,
    } = setup();
    const { token } = call(a, "create", { n: 2, mode }).game;
    const { id } = call(b, "accept", { token }).game;
    const row = JSON.parse(
      db.prepare("SELECT data FROM rooms WHERE id=?").get(id).data,
    );
    row.board.turn = 0;
    row.board.pieces[0] = [0, 56, 56, 56];
    db.prepare("UPDATE rooms SET data=? WHERE id=?").run(
      JSON.stringify(row),
      id,
    );
    const result = call(a, "roll");
    const die = result.game.board.die;
    assert.ok(die > 0);
    const wait = result.game.deadline - result.now;
    assert.ok(wait > 0 && wait < 3000);
    restart();
    advance(wait - 1);
    assert.equal(state(b).board.pieces[0][0], 0);
    advance(1);
    assert.equal(state(b).board.pieces[0][0], die);
    assert.equal(state(a).board.die, 0);
    assert.equal(state(a).board.boost[0], mode === "advanced");
    assert.equal(
      JSON.parse(db.prepare("SELECT data FROM rooms WHERE id=?").get(id).data)
        .misses[0],
      0,
    );
    assert.equal(
      call(a, "move", { piece: 0, version: result.game.version }).issue,
      "stale",
    );
  }
});
test("A leave tap on the automatic move deadline still releases the player", () => {
  const {
    call,
    db,
    state,
    ids: [a, b],
  } = setup();
  const token = call(a, "create", { n: 2, mode: "classic" }).game.token;
  const g = call(b, "accept", { token }).game;
  const row = JSON.parse(
    db.prepare("SELECT data FROM rooms WHERE id=?").get(g.id).data,
  );
  row.deadline = 100;
  row.board.turn = 0;
  row.board.die = 6;
  db.prepare("UPDATE rooms SET data=?,deadline=? WHERE id=?").run(
    JSON.stringify(row),
    100,
    g.id,
  );
  assert.equal(call(a, "leave").issue, undefined);
  assert.equal(state(a), undefined);
  assert.deepEqual(state(b).board.pieces[0], [0, -1, -1, -1]);
});
test("Ludo private link fills once per user, survives restart, expires and stays in its account pool", () => {
  const s = setup();
  const {
    call,
    ids: [host, a, b, c, d],
    state,
  } = s;
  const { token } = call(host, "create", { n: 4, mode: "advanced" }).game;
  assert.match(token, /^[0-9a-f]{48}$/);
  assert.equal(call(a, "openLink", { token }).preview.mode, "advanced");
  const tg = s.rooms.login({ auth: "23" });
  assert.equal(call(tg, "accept", { token }).issue, "invalidLink");
  assert.equal(call(a, "accept", { token }).game.token, undefined);
  assert.ok(call(a, "accept", { token }).issue);
  assert.equal(
    s.rooms.command(a, "chess", { action: "join" }).issue,
    "unavailable",
  );
  assert.equal(
    s.rooms.command(a, "hokm", { action: "join", n: 4 }).issue,
    "busy",
  );
  s.restart();
  call(b, "accept", { token });
  const g = call(c, "accept", { token }).game;
  assert.equal(g.phase, "playing");
  assert.equal(g.board.mode, "advanced");
  assert.deepEqual(g.seats, [host, a, b, c]);
  assert.equal(call(d, "accept", { token }).issue, "invalidLink");
  assert.equal(state(host).token, undefined);
  const mover = g.seats[g.board.turn];
  assert.equal(call(g.seats[(g.board.turn + 1) % 4], "roll").issue, "invalid");
  const result = call(mover, "roll", { die: 99 }).game;
  assert.ok(result.board.last.die >= 1 && result.board.last.die <= 6);
  assert.equal(call(mover, "roll", { version: g.version }).issue, "stale");
  assert.deepEqual(state(host).board, state(a).board);
  for (const id of g.seats) call(id, "leave");
  const privateRoom = call(host, "create", { n: 3, mode: "classic" }).game;
  call(a, "accept", { token: privateRoom.token });
  call(host, "leave");
  assert.equal(state(a), undefined);
  const link = call(host, "create", { n: 2, mode: "classic" }).game.token;
  s.advance(600000);
  assert.equal(call(a, "accept", { token: link }).issue, "invalidLink");
});
test("Team queue is separate and a private host's first friend takes the opposite colour", () => {
  const { call, ids, state, restart } = setup();
  const opts = { n: 4, mode: "advanced", teams: true };
  for (const bad of [{ n: 3 }, { teams: "true" }, { teams: 1 }])
    assert.equal(call(ids[0], "join", { ...opts, ...bad }).issue, "invalid");
  call(ids[0], "join", { ...opts, teams: false });
  for (const id of ids.slice(1, 5)) call(id, "join", opts);
  assert.equal(state(ids[0]).phase, "lobby");
  assert.equal(state(ids[1]).board.teams, true);
  const { token } = call(ids[5], "create", opts).game;
  assert.equal(call(ids[6], "openLink", { token }).preview.teams, true);
  assert.equal(call(ids[6], "accept", { token }).game.seat, 2);
  restart();
  call(ids[7], "accept", { token });
  const game = call(ids[8], "accept", { token }).game;
  assert.deepEqual(game.seats, [ids[5], ids[7], ids[6], ids[8]]);
  assert.equal(game.board.teams, true);
  assert.equal(game.teams, true);
});
test("Online play rejects moves onto a start or a protected pair, including forged capture data", () => {
  const {
    call,
    db,
    state,
    ids: [a, b, c, d],
  } = setup();
  for (const id of [a, b, c, d])
    call(id, "join", { n: 4, mode: "classic", teams: true });
  const game = state(a);
  const row = JSON.parse(
    db.prepare("SELECT data FROM rooms WHERE id=?").get(game.id).data,
  );
  row.board.turn = 0;
  row.board.die = 1;
  row.board.pieces = [
    [12, 16, 19, -1],
    [0, 4, -1, -1],
    [-1, -1, -1, -1],
    [30, -1, -1, -1],
  ];
  db.prepare("UPDATE rooms SET data=? WHERE id=?").run(
    JSON.stringify(row),
    game.id,
  );
  for (const piece of [0, 1]) {
    assert.equal(
      call(a, "move", { piece, capture: { seat: 1, pieces: [0, 1] } }).issue,
      "invalid",
    );
    assert.deepEqual(state(b).board, row.board);
  }
  assert.equal(call(a, "move", { piece: 2 }).game.board.pieces[0][2], 20);
});
test("Ludo random queue isolates mode, size and expired seats, renews live searches", () => {
  for (const n of [2, 3, 4]) {
    const s = setup();
    const { call, state, ids } = s;
    const join = (id, mode = "classic", size = n) =>
      call(id, "join", { n: size, mode }).game;
    assert.equal(call(ids[8], "join", { mode: "bad", n }).issue, "invalid");
    join(ids[6], "advanced");
    join(ids[7], "classic", n === 2 ? 3 : 2);
    join(ids[0]);
    s.advance(21000);
    s.rooms.renew(ids[6], "ludo");
    s.advance(10000);
    assert.ok(state(ids[6]).search);
    assert.equal(state(ids[0]), undefined);
    assert.equal(state(ids[7]), undefined);
    const group = ids.slice(0, n);
    for (const id of group) join(id);
    assert.deepEqual(state(group[0]).seats, group);
    assert.equal(state(group[0]).phase, "playing");
    const b = state(group[0]).board;
    s.advance(30000);
    assert.ok(state(group[0]).board.last);
    assert.equal(state(group[0]).board.last.seat, b.turn);
    for (let i = 0; i < 20 && group.some((id) => state(id)); i++)
      s.advance(30000);
    assert.ok(group.every((id) => !state(id)));
  }
});
test("Private host can fill vacancies with bots and finished users leave independently", () => {
  const {
    call,
    ids: [host, friend],
    db,
    state,
  } = setup();
  const { token } = call(host, "create", { n: 3, mode: "classic" }).game;
  call(friend, "accept", { token });
  assert.equal(call(friend, "bots").issue, "invalid");
  const g = call(host, "bots").game;
  assert.equal(g.phase, "playing");
  const row = JSON.parse(
    db.prepare("SELECT data FROM rooms WHERE id=?").get(g.id).data,
  );
  row.board.turn = 0;
  row.board.pieces[0] = [56, 56, 56, 55];
  row.board.die = 1;
  db.prepare("UPDATE rooms SET data=? WHERE id=?").run(
    JSON.stringify(row),
    g.id,
  );
  assert.equal(call(host, "move", { piece: 3 }).game.phase, "finished");
  call(friend, "leave");
  assert.equal(state(host).board.winner, 0);
  call(host, "leave");
  assert.equal(state(host), undefined);
});
