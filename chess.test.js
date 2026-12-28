import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Chess } from "chess.js";
import { createChessService, eloDelta } from "./chess-service.js";
import { chooseMove } from "./public/chess-bot.js";
import { outcome } from "./public/chess-rules.js";

const a = { guest: "a".repeat(64) },
  b = { guest: "b".repeat(64) };
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let time = 1000000;
  const create = () =>
    createChessService(
      db,
      (s) => Number(s),
      () => time,
    );
  let service = create();
  function send(login, action = "status", args = {}) {
    let data;
    service.handle(
      { ...login, action, ...args },
      {
        writeHead(code) {
          assert.equal(code, 200);
          return this;
        },
        end(body) {
          data = JSON.parse(body);
        },
      },
    );
    return data;
  }
  function pair() {
    assert.equal(send(a, "join").key, "queue");
    const { side, game } = send(b, "join");
    assert.equal(send(a).game.id, game.id);
    act(a, "ready");
    act(b, "ready");
    return side === "w" ? [b, a] : [a, b];
  }
  function act(login, action, extra = {}) {
    const { game } = send(login);
    return send(login, action, {
      game: game.id,
      version: game.version,
      ...extra,
    });
  }
  const move = (login, from, to) => act(login, "move", { from, to });
  return {
    db,
    send,
    pair,
    move,
    act,
    advance: (ms) => {
      time += ms;
      service.sweep();
    },
    restart: () => {
      service = create();
    },
  };
}

test("all finished live games survive migration, including games without moves", (t) => {
  const { db, pair, move, act, send, restart, advance } = fixture(t);
  const [w, k] = pair();
  move(w, "e2", "e4");
  move(k, "e7", "e5");
  act(w, "resign");
  for (const p of [w, k]) act(p, "dismiss");
  advance(100);
  pair();
  act(w, "resign");
  for (const p of [w, k]) act(p, "dismiss");
  // Simulate a database created before the history index existed.
  db.exec("DROP TABLE chess_history");
  restart();
  restart();
  const first = send(w).history.games,
    second = send(k).history.games;
  assert.equal(first.length, 2);
  assert.equal(second.length, 2);
  assert.deepEqual(first[0].moves, []);
  assert.deepEqual(first[1].moves, ["e4", "e5"]);
  assert.equal(first[1].side, "w");
  assert.equal(second[1].side, "b");
  assert.equal(first[1].result.delta, -16);
  assert.deepEqual(send({ auth: "999" }).history.games, []);
});

test("history paginates past 10 records, including identical timestamps, with private stable ownership", (t) => {
  const { send, restart } = fixture(t);
  const record = {
    level: 2,
    side: "b",
    date: 1000000,
    revision: 1,
    moves: ["e4", "e5"],
  };
  for (let i = 1; i <= 25; i++) {
    assert.equal(
      send(a, "savePractice", { record: { ...record, id: "practice-" + i } })
        .saved,
      true,
    );
  }
  restart();
  const first = send(a).history;
  assert.equal(send(a, "profile", { mode: "bot" }).profile.bot.unfinished, 25);
  assert.equal(first.games.length, 10);
  assert.equal(first.games[0].id, "practice-25");
  const second = send(a, "history", { cursor: first.next }).history;
  const last = send(a, "history", { cursor: second.next }).history;
  assert.equal(last.games.length, 5);
  assert.equal(last.next, null);
  assert.equal(
    new Set([...first.games, ...second.games, ...last.games].map((g) => g.id))
      .size,
    25,
  );
  assert.equal(
    send(b, "history", { cursor: first.next }).history.games.length,
    0,
  );
  assert.equal(send(a).played, 0);
});

test("practice saves are idempotent, preserve undo, and never grant ratings", (t) => {
  const { send, restart } = fixture(t);
  const record = {
    id: "practice-456",
    level: 3,
    side: "w",
    date: 1000000,
    revision: 1,
    moves: ["e4", "e5"],
  };
  const save = (changes) =>
    send(a, "savePractice", { record: { ...record, ...changes } });
  save({});
  save({ revision: 2, moves: [] });
  save({});
  restart();
  assert.deepEqual(send(a).history.games[0].moves, []);
  save({
    revision: 3,
    moves: ["f3", "e5", "g4", "Qh4#"],
    result: { winner: "w", delta: 200 },
  });
  const state = send(a);
  assert.equal(state.history.games.length, 1);
  assert.deepEqual(state.history.games[0].result, {
    winner: "b",
    reason: "mate",
  });
  assert.equal(state.elo, 1200);
  assert.equal(state.played, 0);
});

test("private profile tracks both colors and separates all practice outcomes from Elo", (t) => {
  const { send, act, pair, advance, restart } = fixture(t);
  const profile = (login, mode = "all") =>
    send(login, "profile", { mode, owner: 999 });
  assert.deepEqual(profile(a).profile.ratings, []);
  const expected = [1200];
  for (const loser of [b, a, null]) {
    const [white, black] = pair();
    if (loser) act(loser, "resign");
    else {
      act(white, "draw");
      act(black, "accept");
    }
    expected.push(send(a).elo);
    for (const p of [a, b]) act(p, "dismiss");
    advance(1000);
  }
  const mate = ["f3", "e5", "g4", "Qh4#"];
  const draw = ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"];
  for (const [i, moves] of [mate, mate, draw, ["e4"]].entries()) {
    send(a, "savePractice", {
      record: {
        id: "practice-" + i,
        side: i === 0 ? "b" : "w",
        level: 2,
        date: 1000000 + i,
        revision: 1,
        moves,
      },
    });
  }
  restart();
  const { ranked, bot, ratings } = profile(a).profile;
  assert.deepEqual(ranked, { wins: 1, draws: 1, losses: 1, unfinished: 0 });
  assert.deepEqual(bot, { wins: 1, draws: 1, losses: 1, unfinished: 1 });
  assert.deepEqual(
    ratings.map((p) => p.elo),
    expected,
  );
  assert.deepEqual(
    ratings.map((p) => p.delta),
    expected.map((n, i) => (i ? n - expected[i - 1] : 0)),
  );
  assert.deepEqual(
    profile(b).profile.ratings.map((p) => p.elo),
    expected.map((n) => 2400 - n),
  );
  assert.equal(profile(a, "ranked").history.games.length, 3);
  assert.equal(profile(a, "bot").history.games.length, 4);
  assert.equal(profile(b, "bot").history.games.length, 0);
  assert.equal(profile({ auth: "999" }).history.games.length, 0);
  assert.equal(send(a).played, 3);
});

test("public profiles expose only online stats, targeted requests enforce recipient and honor refusal", (t) => {
  const { send, pair, act } = fixture(t);
  const c = { guest: "c".repeat(64) };
  const [w, k] = pair();
  act(k, "resign");
  act(w, "dismiss");
  act(k, "dismiss");
  send(w, "savePractice", {
    record: {
      id: "practice-1",
      revision: 1,
      level: 2,
      date: 1,
      side: "w",
      moves: ["e4"],
    },
  });
  const target = send(w).id;
  const view = send(k, "visit", { target }).visitor;
  assert.equal(view.profile.ranked.wins, 1);
  assert.equal(view.profile.ratings.at(-1).elo, 1216);
  for (const key of ["history", "account", "incoming", "game", "bot"]) {
    assert.ok(!(key in view));
    assert.ok(!(key in view.profile));
  }
  assert.equal(send({ auth: "7" }, "visit", { target }).issue, "notFound");
  assert.equal(send(w, "challenge", { target }).issue, "notFound");
  const { token } = send(k, "challenge", { target }).outgoing;
  assert.equal(send(w, "inbox").incoming[0].token, token);
  assert.equal(send(c, "acceptInvite", { token }).issue, "invalidLink");
  assert.equal(send(c, "declineInvite", { token }).issue, "invalidLink");
  assert.equal(send(w, "declineInvite", { token }).incoming.length, 0);
  assert.equal(send(k).key, "lobby");
  assert.equal(send(w, "acceptInvite", { token }).issue, "invalidLink");
  const again = send(k, "challenge", { target }).outgoing;
  const game = send(w, "acceptInvite", { token: again.token }).game;
  assert.equal(game.friendly, true);
  assert.equal(send(k).game.id, game.id);
});

test("friend links survive restart, require explicit acceptance, expire, cancel and never change Elo", (t) => {
  const { send, advance, restart, act, move } = fixture(t);
  const c = { guest: "c".repeat(64) };
  let token = send(a, "makeLink").outgoing.token;
  assert.equal(send(a, "join").key, "invite");
  assert.equal(send(a, "openLink", { token }).issue, "invalidLink");
  assert.equal(send(a, "cancelInvite", { token }).key, "lobby");
  assert.equal(send(b, "acceptInvite", { token }).issue, "invalidLink");
  token = send(a, "makeLink").outgoing.token;
  advance(600001);
  assert.equal(send(b, "openLink", { token }).issue, "invalidLink");
  token = send(a, "makeLink").outgoing.token;
  restart();
  assert.equal(send(b, "openLink", { token }).preview.host, send(a).id);
  assert.equal(send(b).key, "lobby");
  assert.equal(
    send({ auth: "123" }, "acceptInvite", { token }).issue,
    "invalidLink",
  );
  const data = send(b, "acceptInvite", { token });
  assert.equal(data.game.friendly, true);
  assert.equal(send(c, "acceptInvite", { token }).issue, "invalidLink");
  const [w, k] = data.side === "w" ? [b, a] : [a, b];
  act(w, "ready");
  act(k, "ready");
  move(w, "e2", "e4");
  act(k, "resign");
  for (const p of [a, b]) {
    act(p, "dismiss");
    const state = send(p, "profile");
    assert.equal(state.played, 0);
    assert.equal(state.elo, 1200);
    assert.equal(state.profile.ratings.length, 0);
    assert.equal(state.history.games[0].friendly, true);
    assert.deepEqual(state.history.games[0].moves, ["e4"]);
  }
  assert.equal(send(b, "acceptInvite", { token }).issue, "invalidLink");
});

test("queue participants cannot accept a challenge and a ranked game invalidates stale requests", (t) => {
  const { send } = fixture(t);
  const c = { guest: "c".repeat(64) };
  const target = send(b).id;
  const { token } = send(a, "challenge", { target }).outgoing;
  assert.equal(send(b, "join").key, "queue");
  assert.equal(send(b, "acceptInvite", { token }).issue, "unavailable");
  assert.equal(send(c, "join").game.friendly, false);
  assert.equal(send(a).key, "lobby");
});

test("queue is unique per account, cancellable, leased and separated by identity", (t) => {
  const { send, advance } = fixture(t);
  assert.equal(send(a, "join").key, "queue");
  assert.equal(send(a, "join").key, "queue");
  assert.equal(send({ auth: "123" }, "join").key, "queue");
  assert.equal(send(a, "cancel").key, "lobby");
  assert.equal(send(b, "join").key, "queue");
  advance(26000);
  assert.equal(send(b).key, "lobby");
  assert.equal(send(a, "join").key, "queue");
});

test("validate seat, game, revision and move legality, recover after restart and rate timeouts once", (t) => {
  const { send, pair, move, act, advance, restart } = fixture(t);
  const [w, k] = pair();
  assert.equal(move(k, "e7", "e5").rejected, true);
  assert.equal(move(w, "e2", "e5").rejected, true);
  assert.equal(act(w, "resign", { game: 99 }).rejected, true);
  advance(3700);
  const game = move(w, "e2", "e4").game;
  assert.equal(game.w.ms, 296300);
  assert.equal(act(k, "resign", { version: game.version - 1 }).rejected, true);
  restart();
  assert.deepEqual(send(k).game, game);
  advance(300000);
  assert.equal(send(k).game.result.reason, "timeout");
  assert.equal(send(k).elo, 1184);
  assert.equal(send(w).elo, 1216);
  assert.equal(act(k, "resign").rejected, true);
  advance(310000);
  assert.equal(act(k, "dismiss").rank, 2);
  assert.equal(send(w).played, 1);
  assert.equal(act(w, "dismiss").top.length, 2);
  assert.deepEqual(send({ auth: "987" }).top, []);
});

test("only the opponent can accept draws, Elo adjusts for rating difference", (t) => {
  const { pair, act } = fixture(t);
  const [w, k] = pair();
  act(w, "draw");
  assert.equal(act(w, "accept").rejected, true);
  assert.equal(act(k, "accept").game.result.reason, "agreed");
  assert.equal(act(w, "dismiss").elo, 1200);
  assert.equal(eloDelta(1200, 1600, "w"), 29);
  assert.equal(eloDelta(1600, 1200, undefined), -13);
});

test("threefold repetition across requests and restart", (t) => {
  const { pair, move, restart } = fixture(t);
  const [w, k] = pair();
  let result;
  for (let i = 0; i < 2; i++) {
    move(w, "g1", "f3");
    move(k, "g8", "f6");
    restart();
    move(w, "f3", "g1");
    result = move(k, "f6", "g8");
  }
  assert.equal(result.game.result.reason, "repetition");
  assert.equal(result.elo, 1200);
});

test("both seats can resume, resign and enter the next match independently", (t) => {
  const { pair, act, send } = fixture(t);
  const [w, k] = pair();
  const before = send(w).game.id;
  assert.equal(act(k, "resign").game.result.winner, "w");
  act(w, "dismiss");
  assert.equal(send(w, "join").key, "queue");
  assert.equal(send(k).game.id, before);
  act(k, "dismiss");
  assert.notEqual(send(k, "join").game.id, before);
});

test("bot levels return legal moves without mutating the position, tactical levels find mate", () => {
  const board = new Chess();
  for (const m of ["f3", "e5", "g4"]) board.move(m);
  const fen = board.fen();
  for (const level of [1, 2, 3]) {
    const m = chooseMove(board, level);
    assert.ok(board.moves().includes(m.san));
    if (level > 1) assert.equal(m.san, "Qh4#");
    assert.equal(board.fen(), fen);
  }
  board.move("Qh4#");
  assert.deepEqual(outcome(board), { reason: "mate", winner: "b" });
  assert.equal(
    outcome(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).reason,
    "stalemate",
  );
  assert.equal(
    outcome(new Chess("7k/8/6K1/8/8/8/8/8 w - - 0 1")).reason,
    "material",
  );
});

test("chess uses the agreed fixed bank, no increment and strict flag fall", (t) => {
  const { send, act, move, advance } = fixture(t);
  send(a, "join");
  send(b, "join");
  assert.ok(act(b, "settings", { seconds: 60, target: 3 }).rejected);
  assert.ok(
    act(b, "settings", { seconds: 60, target: 1, increment: 10 }).rejected,
  );
  act(a, "settings", { seconds: 60, target: 1 });
  act(b, "ready");
  advance(599000);
  const { side, game } = act(a, "ready");
  assert.equal(game.settings.increment, 0);
  const [w, k] = side === "w" ? [a, b] : [b, a];
  advance(2345);
  assert.equal(move(w, "e2", "e4").game.w.ms, 57655);
  advance(59999);
  assert.equal(send(k).game.phase, "playing");
  advance(1);
  const result = send(k).game;
  assert.equal(result.result.winner, "w");
  assert.equal(result.result.reason, "timeout");
  assert.equal(result.w.ms, 57655);
  assert.equal(result.b.ms, 0);
  assert.ok(move(k, "e7", "e5").rejected);
});

test("rematch needs opponent consent, keeps settings, swaps seats and archives once", (t) => {
  const { send, act, db, restart } = fixture(t);
  send(a, "join");
  send(b, "join");
  act(a, "settings", { seconds: 91, target: 1 });
  act(b, "ready");
  act(a, "ready");
  const old = act(a, "resign").game;
  assert.ok(act(a, "acceptRematch").rejected);
  act(a, "rematch");
  assert.ok(act(a, "acceptRematch").rejected);
  assert.ok(act(b, "cancelRematch").rejected);
  act(a, "cancelRematch");
  assert.ok(act(b, "acceptRematch").rejected);
  act(b, "rematch");
  act(a, "declineRematch");
  assert.ok(act(a, "acceptRematch").rejected);
  act(a, "rematch");
  restart();
  const next = act(b, "acceptRematch").game;
  assert.equal(next.phase, "lobby");
  assert.deepEqual(next.ready, { w: false, b: false });
  assert.notEqual(next.id, old.id);
  assert.equal(next.b.id, old.w.id);
  assert.equal(next.w.id, old.b.id);
  assert.equal(next.w.elo, old.b.elo - old.result.delta);
  assert.deepEqual(next.settings, old.settings);
  assert.equal(next.w.ms, 91000);
  assert.ok(act(a, "ready", { game: old.id }).rejected);
  act(a, "ready");
  act(b, "leaveLobby");
  for (const p of [a, b]) {
    const state = send(p);
    assert.equal(state.key, "lobby");
    assert.equal(state.played, 1);
    assert.equal(state.history.games.length, 1);
  }
  assert.equal(db.prepare("SELECT count(*) n FROM chess_history").get().n, 2);
});
