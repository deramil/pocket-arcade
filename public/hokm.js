// Seats increase counterclockwise. Card IDs run from 2 to A in each suit.
export const suits = ["♠", "♥", "♦", "♣"];
export const collectMs = 1900;
export const rank = (c) => c % 13;
export const suit = (c) => Math.floor(c / 13);
export const face = (c) =>
  ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][rank(c)];
export const team = (g, i) => (g.n === 4 ? i % 2 : i);
// The first player to win a trick keeps the team's pile for this hand.
// For pre-existing split piles, keep the larger one and merge the totals.
export function collector(g, side) {
  if (g.n !== 4) return side;
  return (g.captured?.[side + 2] ?? 0) > (g.captured?.[side] ?? 0)
    ? side + 2
    : side;
}
export const shuffleMs = 1940;
// Intermission starts after the last trick has reached its team pile.
export const redeal = { shuffleAt: 1850, dealAt: 1850 + shuffleMs };
export const intervalMs = redeal.dealAt + 300;
export const crownMove = {
  liftAt: intervalMs + 110,
  duration: 1160,
  hold: 420,
};
const next = (g, i) => (i + 1) % g.n;
export const nextHakem = (g) =>
  g.outcome.winner === team(g, g.hakem) ? g.hakem : next(g, g.hakem);

// Keep the room deadline and the practice timer on the same timeline.
export function pauseMs(g) {
  if (g.phase === "collect") return collectMs;
  if (g.phase === "interval")
    return nextHakem(g) === g.hakem
      ? intervalMs
      : crownMove.liftAt + crownMove.duration + crownMove.hold;
}

function randomIndex(n) {
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= 2 ** 32 - (2 ** 32 % n));
  return buf[0] % n;
}

function shuffled(n) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  if (n === 3) deck.splice(39, 1); // two of clubs
  for (let i = deck.length; i > 1; i--) {
    const j = randomIndex(i);
    [deck[i - 1], deck[j]] = [deck[j], deck[i - 1]];
  }
  return deck;
}

export function startHokm(n) {
  if (![2, 3, 4].includes(n)) throw RangeError("Seats");
  const firstSeat = randomIndex(n);
  // Only the face-up prefix of this independent shuffle is public.
  const reveals = [];
  for (const card of shuffled(n)) {
    reveals.push({ seat: (firstSeat + reveals.length) % n, card });
    if (rank(card) === 12) break;
  }
  const g = {
    n,
    hakem: reveals.at(-1).seat,
    reveals,
    round: 0,
    scores: Array(n === 3 ? 3 : 2).fill(0),
  };
  deal(g);
  return g;
}

// Both the game and the visual deal follow the same packet order. No card
// identities are needed to reproduce it on another player's screen.
function packets({ n, hakem, phase }) {
  const result = [];
  function pass(first, end, size) {
    for (let i = first; i < end; i++)
      result.push({ seat: (hakem + i) % n, size });
  }
  if (phase === "trump") pass(0, n === 4 ? 1 : n, 5);
  else if (phase === "play" && n > 2) {
    if (n === 4) pass(1, n, 5);
    for (let round = 0; round < (n === 4 ? 2 : 3); round++) pass(0, n, 4);
  }
  return result;
}

function distribute(g) {
  for (const { seat, size } of packets(g))
    g.hands[seat].push(...g.stock.splice(0, size));
}

function firstAce(g) {
  if (g.round !== 1 || g.phase !== "trump" || !g.reveals?.length) return;
  let at = 190;
  const turns = g.reveals.map(({ seat, card }, i) => {
    // Speed up long runs, but always give the ace a full turn and hold.
    const gap = Math.max(112, 338 - i * 26);
    const duration = rank(card) === 12 ? 355 : Math.min(310, gap + 65);
    const turn = { seat, card, at, duration };
    at += gap;
    return turn;
  });
  const ace = turns.at(-1);
  const crownAt = ace.at + ace.duration + 80;
  const crownMs = 1080;
  const sweepAt = crownAt + crownMs + 380;
  const shuffleAt = sweepAt + 760;
  return {
    turns,
    crownAt,
    crownMs,
    sweepAt,
    shuffleAt,
    dealAt: shuffleAt + shuffleMs,
  };
}

export function dealPlan(g) {
  if (!g || g.trick.length || g.tricks.some(Boolean)) return;
  const cards = [];
  const initial = g.phase === "trump";
  const opening = firstAce(g);
  let at = (opening?.dealAt ?? 0) + 100;
  for (const { seat, size } of packets(g)) {
    for (let i = 0; i < size; i++) {
      cards.push({ seat, at });
      at += initial ? 94 : 58;
    }
    at += 68;
  }
  if (!cards.length) return;
  const sortAt = cards.at(-1).at + 300;
  return { opening, cards, sortAt, duration: sortAt + 540 };
}

function deal(g) {
  Object.assign(g, {
    phase: "trump",
    turn: g.hakem,
    trump: null,
    round: g.round + 1,
    tricks: g.scores.map(() => 0),
    captured: Array(g.n).fill(0),
    trick: [],
    outcome: null,
    hands: Array.from({ length: g.n }, () => []),
    stock: shuffled(g.n),
    draws: [],
  });
  // Even the partner cannot inspect their first packet before the declaration.
  distribute(g);
}

export function legal(hand, trick) {
  if (!trick.length) return hand;
  const follow = hand.filter((c) => suit(c) === suit(trick[0].card));
  return follow.length ? follow : hand;
}
function strength(g, c) {
  return (
    (suit(c) === g.trump ? 26 : suit(c) === suit(g.trick[0].card) ? 13 : 0) +
    rank(c)
  );
}
function leader(g) {
  return g.trick.reduce((a, b) =>
    strength(g, a.card) > strength(g, b.card) ? a : b,
  );
}

export function scoreHand(g) {
  const { tricks, n } = g;
  const played = tricks.reduce((a, b) => a + b, 0);
  const best = Math.max(...tricks);
  let winner = tricks.indexOf(best);
  const sweep = played === 7 && best === 7;
  if (!sweep && n === 3) {
    const second = tricks
      .filter((_, i) => i !== winner)
      .sort((a, b) => b - a)[0];
    if (played === 17 && second === best)
      winner = tricks.findIndex((t) => t !== best);
    else if (second + 17 - played >= best) return null;
  } else if (best < 7) return null;
  return { winner, points: sweep ? (winner === team(g, g.hakem) ? 2 : 3) : 1 };
}

// The public projection is also the only input to bot decisions.
export function viewHokm(g, seat) {
  const {
    n,
    turn,
    hakem,
    trump,
    phase,
    round,
    trick,
    tricks,
    scores,
    outcome,
  } = g;
  return {
    n,
    turn,
    hakem,
    trump,
    phase,
    round,
    trick,
    tricks,
    scores,
    outcome,
    hand: g.hands[seat],
    reveals: g.reveals,
    captured: g.captured ?? Array(n).fill(0),
    counts: g.hands.map((h) => h.length),
    remaining: g.stock.length,
    offer: phase === "draw" && turn === seat ? g.stock[0] : undefined,
    lastDraw: g.draws[seat],
  };
}

export function moveHokm(g, seat, cmd) {
  if (seat !== g.turn || !cmd) return false;
  const { n, hakem, hands, stock } = g;
  const hand = hands[seat];
  switch (g.phase) {
    case "trump":
      if (cmd.action !== "trump" || ![0, 1, 2, 3].includes(cmd.suit))
        return false;
      g.trump = cmd.suit;
      delete g.reveals;
      if (n === 2) g.phase = "discard";
      else {
        g.phase = "play";
        distribute(g);
      }
      break;
    case "discard": {
      const cards = cmd.cards;
      if (
        cmd.action !== "discard" ||
        !Array.isArray(cards) ||
        cards.length !== (seat === hakem ? 3 : 2) ||
        new Set(cards).size !== cards.length ||
        !cards.every((c) => hand.includes(c))
      )
        return false;
      hands[seat] = hand.filter((c) => !cards.includes(c));
      g.turn = next(g, seat);
      if (g.turn === hakem) g.phase = "draw";
      break;
    }
    case "draw": {
      if (cmd.action !== "draw" || typeof cmd.keep !== "boolean") return false;
      const [a, b] = stock.splice(0, 2);
      const kept = cmd.keep ? a : b;
      hand.push(kept);
      g.draws[seat] = { kept, burned: cmd.keep ? b : a };
      g.turn = next(g, seat);
      if (!stock.length) {
        g.phase = "play";
        g.turn = hakem;
      }
      break;
    }
    case "play":
      if (cmd.action !== "play" || !legal(hand, g.trick).includes(cmd.card))
        return false;
      hand.splice(hand.indexOf(cmd.card), 1);
      g.draws = [];
      g.trick.push({ seat, card: cmd.card });
      g.turn = next(g, seat);
      if (g.trick.length === n) {
        g.turn = leader(g).seat;
        const side = team(g, g.turn);
        const owner = g.tricks[side] ? collector(g, side) : g.turn;
        g.captured ??= Array(n).fill(0);
        if (n === 4) g.captured[(owner + 2) % 4] = 0;
        g.captured[owner] = ++g.tricks[side];
        g.phase = "collect";
      }
      break;
    default:
      return false;
  }
  return true;
}

// Only the clock may advance between tricks or hands.
export function advanceHokm(g) {
  if (g.phase === "collect") {
    g.outcome = scoreHand(g);
    if (!g.outcome) {
      g.trick = [];
      g.phase = "play";
    } else {
      const { winner, points } = g.outcome;
      g.scores[winner] += points;
      g.phase = g.scores[winner] >= 7 ? "finished" : "interval";
    }
  } else if (g.phase === "interval") {
    g.hakem = nextHakem(g);
    deal(g);
  } else return false;
  return true;
}

export function botHokm(v) {
  const { phase: action, hand, trump, trick, turn } = v;
  const value = (c) => rank(c) + (suit(c) === trump ? 14 : 0);
  const low = (a, b) => value(a) - value(b);
  if (action === "trump") {
    const weights = suits.map((_, i) =>
      hand.reduce((w, c) => w + (suit(c) === i ? 10 + rank(c) : 0), 0),
    );
    return { action, suit: weights.indexOf(Math.max(...weights)) };
  }
  if (action === "discard")
    return {
      action,
      cards: hand.toSorted(low).slice(0, turn === v.hakem ? 3 : 2),
    };
  if (action === "draw") return { action, keep: value(v.offer) >= 8 };
  const cards = legal(hand, trick).toSorted(low);
  if (!trick.length) {
    const ace = cards.find((c) => rank(c) === 12);
    const trumps = cards.filter((c) => suit(c) === trump);
    const card =
      trumps.length >= 4 && rank(trumps.at(-1)) >= 11
        ? trumps.at(-1)
        : (ace ?? cards[0]);
    return { action, card };
  }
  const winning = leader(v);
  if (team(v, winning.seat) === team(v, turn))
    return { action, card: cards[0] };
  return {
    action,
    card:
      cards.find((c) => strength(v, c) > strength(v, winning.card)) ?? cards[0],
  };
}
