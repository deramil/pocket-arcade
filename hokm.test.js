import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createRooms } from "./room-service.js";
import {
  startHokm,
  moveHokm,
  advanceHokm,
  viewHokm,
  botHokm,
  scoreHand,
  legal,
  team,
  dealPlan,
  collector,
  shuffleMs,
  nextHakem,
  intervalMs,
  crownMove,
  pauseMs,
  redeal,
  rank,
} from "./public/hokm.js";

test("The last trick, team piles and remaining hands survive until the next Hakem receives five", () => {
  assert.equal(redeal.dealAt - redeal.shuffleAt, shuffleMs);
  assert.ok(intervalMs >= redeal.dealAt);
  for (const [hakem, next, score] of [
    [3, 0, 0],
    [2, 2, 1],
    [1, 2, 6],
  ]) {
    const g = startHokm(4);
    Object.assign(g, {
      phase: "collect",
      hakem,
      turn: 0,
      tricks: [7, 2],
      scores: [score, 0],
      captured: [0, 2, 7, 0],
      hands: Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 4 }, (_, j) => 4 * i + j),
      ),
      trick: [1, 2, 3, 0].map((seat) => ({
        seat,
        card: seat ? 16 + seat : 25,
      })),
      stock: [],
    });
    advanceHokm(g);
    assert.deepEqual(g.scores, [score + 1, 0]);
    assert.deepEqual(g.captured, [0, 2, 7, 0]);
    assert.deepEqual(viewHokm(g, 1).counts, [4, 4, 4, 4]);
    assert.equal(g.trick.length, 4);
    if (score === 6) {
      assert.equal(g.phase, "finished");
      assert.equal(pauseMs(g), undefined);
      assert.equal(advanceHokm(g), false);
      continue;
    }
    assert.equal(g.phase, "interval");
    assert.equal(
      pauseMs(g),
      hakem === next
        ? intervalMs
        : crownMove.liftAt + crownMove.duration + crownMove.hold,
    );
    assert.ok(crownMove.liftAt > redeal.dealAt);
    assert.equal(nextHakem(viewHokm(g, 1)), next);
    advanceHokm(g);
    assert.equal(g.phase, "trump");
    assert.equal(g.hakem, next);
    assert.equal(g.turn, next);
    assert.deepEqual(g.captured, [0, 0, 0, 0]);
    const plan = dealPlan(g);
    assert.equal(plan.opening, undefined);
    assert.deepEqual(
      plan.cards.map((c) => c.seat),
      Array(5).fill(next),
    );
    assert.equal(g.hands[next].length, 5);
  }
});

test("Only the public prefix through the first ace selects the initial Hakem", () => {
  for (const n of [2, 3, 4]) {
    for (let i = 0; i < 32; i++) {
      const g = startHokm(n);
      const { reveals } = g;
      assert.equal(new Set(reveals.map((t) => t.card)).size, reveals.length);
      assert.equal(
        reveals.findIndex((t) => rank(t.card) === 12),
        reveals.length - 1,
      );
      assert.equal(reveals.at(-1).seat, g.hakem);
      if (n === 3) assert.ok(!reveals.some((t) => t.card === 39));
      for (const [j, t] of reveals.entries())
        assert.equal(t.seat, (reveals[0].seat + j) % n);
      const { opening, cards } = dealPlan(g);
      assert.ok(
        opening.crownAt >
          opening.turns.at(-1).at + opening.turns.at(-1).duration,
      );
      assert.ok(opening.crownAt + opening.crownMs < opening.sweepAt);
      assert.ok(opening.shuffleAt > opening.sweepAt);
      assert.equal(opening.dealAt - opening.shuffleAt, shuffleMs);
      assert.ok(cards[0].at > opening.dealAt);
      for (let seat = 0; seat < n; seat++) {
        const view = viewHokm(g, seat);
        assert.deepEqual(view.reveals, reveals);
        assert.deepEqual(dealPlan(view).opening, opening);
      }
      assert.ok(moveHokm(g, g.hakem, { action: "trump", suit: 2 }));
      assert.equal(viewHokm(g, 0).reveals, undefined);
      assert.equal(dealPlan(g)?.opening, undefined);
      g.phase = "interval";
      g.outcome = { winner: team(g, g.hakem), points: 1 };
      advanceHokm(g);
      assert.equal(g.round, 2);
      assert.equal(dealPlan(g).opening, undefined);
    }
  }
});

test("Hokm deals follow packet order, stop for trump and complete each hand", () => {
  for (const n of [2, 3, 4]) {
    const g = startHokm(n);
    const first = dealPlan(viewHokm(g, 0));
    assert.equal(first.cards.length, n === 4 ? 5 : 5 * n);
    assert.ok(first.cards.slice(0, 5).every((c) => c.seat === g.hakem));
    moveHokm(g, g.turn, { action: "trump", suit: 0 });
    const rest = dealPlan(g);
    if (n === 2) {
      assert.equal(rest, undefined);
      continue;
    }
    assert.equal(rest.cards.length, n === 3 ? 36 : 47);
    assert.equal(rest.cards[0].seat, n === 4 ? (g.hakem + 1) % 4 : g.hakem);
    assert.ok(
      rest.cards.every(({ at }, i) => i === 0 || at > rest.cards[i - 1].at),
    );
    const counts = Array(n).fill(0);
    for (const { seat } of [...first.cards, ...rest.cards]) counts[seat]++;
    assert.deepEqual(
      counts,
      g.hands.map((h) => h.length),
    );
    assert.deepEqual(rest, dealPlan(viewHokm(g, 1)));
    moveHokm(g, g.turn, { action: "play", card: g.hands[g.turn][0] });
    assert.equal(dealPlan(g), undefined);
  }
});

test("Hokm, private deal and paired drawing", () => {
  const g = startHokm(2),
    h = g.hakem,
    r = 1 - h;
  assert.deepEqual(
    g.hands.map((a) => a.length),
    [5, 5],
  );
  assert.equal(moveHokm(g, r, { action: "trump", suit: 0 }), false);
  assert.equal(moveHokm(g, h, { action: "trump", suit: 4 }), false);
  assert.ok(moveHokm(g, h, { action: "trump", suit: 0 }));
  assert.equal(
    moveHokm(g, h, { action: "discard", cards: g.hands[h].slice(0, 2) }),
    false,
  );
  assert.equal(
    moveHokm(g, h, { action: "discard", cards: Array(3).fill(g.hands[h][0]) }),
    false,
  );
  for (const seat of [h, r])
    assert.ok(moveHokm(g, seat, botHokm(viewHokm(g, seat))));
  assert.equal(g.phase, "draw");
  assert.equal(g.hands[h].length, 2);
  assert.equal(g.hands[r].length, 3);
  for (let i = 0; i < 21; i++) {
    const [first, second] = g.stock,
      seat = g.turn,
      keep = i % 2 === 0;
    assert.equal(seat, keep ? h : r);
    assert.equal(viewHokm(g, seat).offer, first);
    assert.equal(viewHokm(g, 1 - seat).offer, undefined);
    assert.ok(moveHokm(g, seat, { action: "draw", keep }));
    assert.deepEqual(viewHokm(g, seat).lastDraw, {
      kept: keep ? first : second,
      burned: keep ? second : first,
    });
    assert.equal(g.hands[seat].at(-1), keep ? first : second);
    assert.notEqual(viewHokm(g, 1 - seat).lastDraw?.kept, g.hands[seat].at(-1));
  }
  assert.equal(g.phase, "play");
  assert.equal(g.turn, h);
  assert.deepEqual(
    g.hands.map((a) => a.length),
    [13, 13],
  );
  assert.equal(new Set(g.hands.flat()).size, 26);
});
test("Hokm, packets, partner privacy, following suit and trump priority", () => {
  for (const n of [3, 4]) {
    const g = startHokm(n);
    assert.equal(g.hands[g.hakem].length, 5);
    if (n === 4) assert.deepEqual(g.hands[(g.hakem + 2) % 4], []);
    moveHokm(g, g.turn, { action: "trump", suit: 2 });
    const deck = new Set(g.hands.flat());
    assert.equal(deck.size, n === 3 ? 51 : 52);
    assert.equal(deck.has(39), n === 4);
    assert.ok(g.hands.every((a) => a.length === (n === 3 ? 17 : 13)));
  }
  const g = startHokm(4);
  Object.assign(g, {
    turn: 0,
    phase: "play",
    hands: [[12], [0, 38], [26, 14], [27]],
    trump: 2,
  });
  const play = (card) => moveHokm(g, g.turn, { action: "play", card });
  assert.ok(play(12));
  assert.deepEqual(legal(g.hands[1], g.trick), [0]);
  assert.equal(play(38), false);
  assert.ok(play(0) && play(26) && play(27));
  assert.equal(g.turn, 3);
  assert.deepEqual(g.tricks, [0, 1]);
  assert.deepEqual(viewHokm(g, 1).captured, [0, 0, 0, 1]);
  assert.ok(advanceHokm(g));
  assert.equal(g.turn, 3);
});
test("Partners keep a single pile while the actual winner leads", () => {
  const g = startHokm(4);
  Object.assign(g, {
    phase: "play",
    turn: 0,
    trump: 3,
    hands: [
      [0, 25],
      [1, 14],
      [12, 13],
      [2, 15],
    ],
  });
  for (const seat of [0, 1, 2, 3])
    assert.ok(moveHokm(g, seat, { action: "play", card: g.hands[seat][0] }));
  assert.equal(g.turn, 2);
  assert.equal(collector(g, 0), 2);
  assert.ok(advanceHokm(g));
  for (const seat of [2, 3, 0, 1])
    assert.ok(moveHokm(g, seat, { action: "play", card: g.hands[seat][0] }));
  assert.equal(g.turn, 0);
  assert.deepEqual(g.tricks, [2, 0]);
  assert.deepEqual(g.captured, [0, 0, 2, 0]);
  for (let seat = 0; seat < 4; seat++)
    assert.equal(collector(viewHokm(g, seat), 0), 2);
  assert.ok(advanceHokm(g));
  assert.equal(g.turn, 0);
  assert.equal(collector({ ...g, captured: [1, 3, 2, 1] }, 0), 2);
  assert.equal(collector({ ...g, captured: [1, 3, 2, 1] }, 1), 1);
});
test("Hokm, three-way catch-up, top tie, kot and Hakem koti", () => {
  const score = (...tricks) => scoreHand({ n: 3, tricks, hakem: 0 });
  assert.equal(score(7, 4, 3), null);
  assert.equal(score(8, 3, 1), null);
  assert.deepEqual(score(8, 2, 2), { winner: 0, points: 1 });
  assert.deepEqual(score(7, 4, 4), { winner: 0, points: 1 });
  assert.deepEqual(score(7, 7, 3), { winner: 2, points: 1 });
  assert.deepEqual(score(6, 5, 6), { winner: 1, points: 1 });
  assert.deepEqual(score(0, 8, 8), null);
  assert.deepEqual(score(7, 0, 0), { winner: 0, points: 2 });
  assert.deepEqual(score(0, 0, 7), { winner: 2, points: 3 });
  assert.deepEqual(scoreHand({ n: 4, hakem: 2, tricks: [7, 0] }), {
    winner: 0,
    points: 2,
  });
  assert.deepEqual(scoreHand({ n: 4, hakem: 3, tricks: [7, 0] }), {
    winner: 0,
    points: 3,
  });
});
test("Hokm, full bot matches using seat projections only", () => {
  for (const n of [2, 3, 4])
    for (let i = 0; i < 10; i++) {
      const g = startHokm(n);
      let steps = 0;
      while (g.phase !== "finished") {
        const bySide = g.scores.map(() => 0);
        g.captured.forEach((count, i) => (bySide[team(g, i)] += count));
        assert.deepEqual(bySide, g.tricks);
        assert.ok(++steps < 2000);
        const h = g.hakem,
          expected =
            g.outcome && team(g, h) !== g.outcome.winner ? (h + 1) % n : h;
        if (advanceHokm(g)) {
          assert.equal(g.hakem, expected);
          continue;
        }
        const v = viewHokm(g, g.turn);
        assert.equal(v.hands, undefined);
        assert.equal(v.stock, undefined);
        assert.ok(moveHokm(g, g.turn, botHokm(v)));
      }
      assert.ok(g.scores[g.outcome.winner] >= 7);
    }
});
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let time = 100000;
  const r = createRooms(
    db,
    (auth) => auth,
    () => time,
  );
  for (let i = 1; i <= 8; i++) r.login({ guest: String(i).repeat(64) });
  const state = (id) => r.state(id, "hokm").game;
  const act = (id, action, extra = {}) => {
    const g = state(id);
    return r.command(id, "hokm", {
      game: g?.id,
      version: g?.version,
      action,
      ...extra,
    });
  };
  function pair(host, target) {
    act(host, "create", { n: 4 });
    const token = act(host, "invite", { seat: 2, target }).game.invite.token;
    assert.ok(r.summary(target).invitations.includes("hokm"));
    assert.ok(act(8, "accept", { token }).issue);
    assert.equal(act(target, "accept", { token }).game.seat, 2);
    assert.equal(act(8, "accept", { token }).issue, "invalidLink");
    act(host, "search");
  }
  return {
    r,
    db,
    state,
    act,
    pair,
    elapse(ms) {
      time += ms;
    },
    tick(ms) {
      time += ms;
      r.sweep();
    },
  };
}
test("Hokm accepts leave while the server advances a completed trick", (t) => {
  const { act, state, elapse, r } = setup(t);
  for (let id = 1; id <= 4; id++) act(id, "join", { n: 4 });
  for (let i = 0; i < 5; i++) {
    const { seats, board } = state(1);
    const id = seats[board.turn],
      cmd = botHokm(state(id).board);
    act(id, cmd.action, cmd);
  }
  const g = state(1);
  assert.equal(g.board.phase, "collect");
  elapse(g.deadline - 100000);
  const result = r.command(1, "hokm", {
    game: g.id,
    version: g.version,
    action: "leave",
  });
  assert.equal(result.issue, undefined);
  assert.equal(state(1), undefined);
  assert.equal(state(2).board.phase, "play");
});
test("Hokm, two friends face two random players with no private hand leakage", (t) => {
  const { pair, r, act, state } = setup(t);
  pair(1, 2);
  assert.equal(r.command(2, "chess", { action: "join" }).issue, "unavailable");
  act(3, "join", { n: 4 });
  act(4, "join", { n: 4 });
  const g = state(1),
    { seats, board } = g;
  assert.equal(g.deadline - g.dealUntil, 35000);
  assert.equal(seats[(g.seat + 2) % 4], 2);
  const h = seats[board.turn],
    other = seats[(board.turn + 2) % 4];
  assert.equal(state(other).board.hand.length, 0);
  assert.equal(act(other, "trump", { suit: 0 }).issue, "invalid");
  assert.ok(!act(h, "trump", { suit: 0 }).issue);
  assert.equal(state(h).deadline - state(h).dealUntil, 35000);
  assert.equal(state(other).dealUntil, state(h).dealUntil);
  assert.equal(
    act(h, "play", { version: g.version, card: state(h).board.hand[0] }).issue,
    "stale",
  );
  assert.equal(
    act(h, "play", { card: state(other).board.hand[0] }).issue,
    "invalid",
  );
  for (const id of seats) {
    const v = state(id).board;
    assert.equal(v.hand.length, 13);
    assert.equal(v.hands, undefined);
    assert.equal(v.stock, undefined);
  }
  assert.equal(state(5), undefined);
  assert.ok(!act(h, "play", { card: state(h).board.hand[0] }).issue);
  assert.equal(state(other).dealUntil, undefined);
  assert.equal(state(other).board.trick.length, 1);
  act(other, "leave");
  assert.equal(state(other), undefined);
  assert.equal(state(h).seats.filter(Boolean).length, 3);
});
test("Hokm, paired parties can match each other, solo queues expire and respect pool", (t) => {
  const { pair, r, act, state, tick } = setup(t);
  pair(1, 2);
  pair(3, 4);
  assert.equal(state(1).id, state(4).id);
  assert.equal(state(3).seats[(state(3).seat + 2) % 4], 4);
  act(5, "join", { n: 2 });
  const tg = r.login({ auth: 42 });
  act(tg, "join", { n: 2 });
  assert.ok(state(5).search);
  tick(20000);
  r.renew(5, "hokm");
  tick(11000);
  assert.ok(state(5).search);
  assert.equal(state(tg), undefined);
  act(6, "join", { n: 2 });
  assert.equal(state(6).phase, "playing");
});
test("Hokm, seat link restricted to one use, timed moves and bot takeover", (t) => {
  const { r, act, state, tick } = setup(t);
  act(1, "create", { n: 3 });
  const token = act(1, "link", { seat: 1 }).game.invite.token;
  assert.equal(act(2, "openLink", { token }).preview.host, 1);
  act(2, "accept", { token });
  assert.equal(act(3, "accept", { token }).issue, "invalidLink");
  assert.equal(act(2, "bots").issue, "invalid");
  act(1, "bots");
  for (let i = 0; i < 25 && (state(1) || state(2)); i++) tick(36000);
  assert.equal(r.summary(1).active, undefined);
  assert.equal(r.summary(2).active, undefined);
  act(3, "create", { n: 3 });
  act(3, "invite", { seat: 2, target: 4 });
  tick(600000);
  assert.equal(state(3), undefined);
  assert.deepEqual(r.summary(4).invitations, []);
});

test("Hokm, server completes matches across intervals and restores private views from SQLite", (t) => {
  const { db, state, act, tick } = setup(t);
  for (const n of [2, 3, 4]) {
    for (let id = 1; id <= n; id++) act(id, "join", { n });
    const restored = createRooms(
      db,
      (auth) => auth,
      () => 100000,
    );
    assert.deepEqual(restored.state(1, "hokm").game, state(1));
    let steps = 0;
    while (state(1).phase !== "finished") {
      const { seats, board } = state(1);
      assert.ok(++steps < 2000);
      if (board.phase === "interval") {
        const next = nextHakem(board);
        tick(pauseMs(board) - 1);
        assert.equal(state(1).board.phase, "interval");
        tick(1);
        const after = state(1);
        assert.equal(after.board.phase, "trump");
        assert.equal(after.board.hakem, next);
        for (const [seat, id] of seats.entries()) {
          const peer = state(id);
          assert.equal(peer.dealUntil, after.dealUntil);
          if (n === 4)
            assert.equal(peer.board.hand.length, seat === next ? 5 : 0);
        }
        continue;
      }
      if (board.phase === "collect") {
        tick(6000);
        continue;
      }
      const id = seats[board.turn];
      const cmd = botHokm(state(id).board);
      const reply = act(id, cmd.action, cmd);
      assert.equal(reply.issue, undefined);
      assert.equal(reply.game.seats.filter(Boolean).length, n);
    }
    const final = state(1).board.scores;
    assert.ok(Math.max(...final) >= 7);
    for (let id = 1; id <= n; id++) {
      assert.deepEqual(state(id).board.scores, final);
      act(id, "leave");
      assert.equal(state(id), undefined);
    }
  }
});
