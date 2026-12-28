import { card } from "./hokm-cards.js";
import { riffle } from "./hokm-shuffle.js";
import { redeal, intervalMs, crownMove, pauseMs } from "./hokm.js";
const ease = "cubic-bezier(.22,.74,.24,1)";
const flight = 286;
function center(el) {
  const r = el.getBoundingClientRect();
  return {
    x: r.left + r.width / 2,
    y: r.top + r.height / 2,
    w: el.offsetWidth,
  };
}

// Measure the face at rest, including the offset of earlier cards in its fan.
// The crown belongs to the table and survives removal of the draw layer.
function crownFirstAce(spot, face, opening, elapsed, reduced) {
  const marker = spot.closest(".hk-surface").querySelector(".hk-hakem");
  const name = spot.querySelector(".hk-ace-name");
  if (reduced) {
    name.hidden = true;
    return;
  }
  const { crownAt, crownMs } = opening;
  const timing = (offset, duration) => ({
    delay: crownAt + offset - elapsed,
    duration,
    fill: "both",
  });
  name.animate([{ opacity: 1 }, { opacity: 0 }], timing(0, 180));
  const crown = marker.querySelector("svg");
  const source = center(face),
    end = center(crown);
  const x = source.x - end.x,
    y = source.y - end.y;
  const outward = marker.classList.contains("hk-e") ? -1 : 1;
  const bend = outward * Math.min(45, source.w * 0.6);
  const pose = (x, y, r, s) =>
    `translate3d(${x}px,${y}px,0) rotate(${r}deg) scale(${s})`;
  crown.animate(
    [
      { opacity: 0, transform: pose(x, y, -14, 0.12), easing: ease },
      {
        offset: 0.24,
        opacity: 1,
        transform: pose(x, y - source.w * 0.25, -5, 1.31),
        easing: "cubic-bezier(.36,0,.7,.5)",
      },
      {
        offset: 0.56,
        opacity: 1,
        transform: pose(
          x * 0.48 + bend,
          y * 0.48 - source.w * 0.57,
          outward * 9,
          1.52,
        ),
        easing: "cubic-bezier(.22,.6,.35,1)",
      },
      {
        offset: 0.84,
        opacity: 1,
        transform: pose(0, 1, 0, 0.95),
        easing: "ease-out",
      },
      { offset: 0.92, opacity: 1, transform: pose(0, -3, 0, 1.06) },
      { opacity: 1, transform: pose(0, 0, 0, 1) },
    ],
    timing(0, crownMs),
  );
  marker.querySelector(".hk-player").animate(
    [
      { opacity: 0, translate: "0 5px" },
      { opacity: 1, translate: "0 0" },
    ],
    { ...timing(crownMs * 0.61, 220), easing: ease },
  );
  const light = document.createElement("i");
  light.className = "hk-ace-glint";
  face.append(light);
  light.animate(
    [
      { opacity: 0, transform: "scale(.15) rotate(-12deg)" },
      { offset: 0.35, opacity: 1, transform: "scale(1) rotate(6deg)" },
      { opacity: 0, transform: "scale(1.45) rotate(18deg)" },
    ],
    timing(-25, 590),
  );
}

function showFirstAce(draw, deck, opening, elapsed, reduced, sound) {
  const { turns, sweepAt } = opening;
  const ace = turns.at(-1),
    arrival = ace.at + ace.duration;
  const stock = center(deck);
  if (!reduced) {
    draw.animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: sweepAt + 460 - elapsed,
      duration: 190,
      fill: "forwards",
    });
    sound.play(
      "deal",
      turns.map((t) => t.at - elapsed).filter((t) => t >= 0),
    );
    if (sweepAt >= elapsed) sound.play("sweep", undefined, sweepAt - elapsed);
  }
  for (const spot of draw.querySelectorAll(".hk-ace-spot")) {
    const hand = turns.filter((t) => t.seat === Number(spot.dataset.seat));
    const target = center(spot),
      w = target.w;
    const dx = stock.x - target.x,
      dy = stock.y - target.y;
    const pose = (x, y, a, flip = 0, scale = 1) =>
      `translate3d(${x}px,${y}px,0) rotate(${a}deg) perspective(600px) rotateY(${flip}deg) scale(${scale})`;
    const back = pose(dx, dy, -5, 180, stock.w / w);
    hand.forEach((turn, i) => {
      const el = document.createElement("div");
      el.className = "hk-flight hk-ace-card";
      el.dataset.card = turn.card;
      el.innerHTML = card(turn.card) + '<i class="hk-reverse"></i>';
      spot.append(el);
      // Keep the most recent three corners readable, even on a long draw.
      function fan(newer) {
        const spread = Math.min(2, i + newer) / 2 - Math.min(newer, 2);
        return pose(
          spread * w * 0.245,
          Math.abs(spread) * w * 0.05,
          spread * 10 + (turn.seat % 2 ? 3 : -3),
        );
      }
      if (turn === ace) {
        const front = el.firstElementChild;
        front.classList.add("hk-first-ace");
        el.style.transform = fan(0);
        crownFirstAce(spot, front, opening, elapsed, reduced);
        if (!reduced)
          front.animate(
            [
              { outlineColor: "transparent", boxShadow: "0 3px 6px #0006" },
              { outlineColor: "#ffd274", boxShadow: "0 0 17px #ffc14c88" },
            ],
            {
              delay: arrival - 62 - elapsed,
              duration: 200,
              easing: ease,
              fill: "both",
            },
          );
      }
      if (reduced) {
        el.style.visibility = "visible";
        el.style.transform = fan(hand.length - 1 - i);
        return;
      }
      const start = turn.at,
        collect = sweepAt + turn.seat * 31 + Math.min(i, 3) * 18,
        end = collect + 465;
      const frame = (at, transform, easing = "linear") => ({
        offset: (at - start) / (end - start),
        transform,
        easing,
        visibility: "visible",
      });
      const frames = [
        frame(start, back, "cubic-bezier(.27,.04,.32,1)"),
        frame(start + turn.duration, fan(0)),
      ];
      let newer = 0;
      for (const next of hand.slice(i + 1, i + 3)) {
        frames.push(
          frame(next.at, fan(newer), ease),
          frame(next.at + next.duration, fan(++newer)),
        );
      }
      frames.push(
        frame(collect, fan(newer), "cubic-bezier(.54,0,.26,1)"),
        frame(end, back),
      );
      el.animate(frames, { delay: start - elapsed, duration: end - start });
    });
  }
}

function addDeck(surface) {
  const layer = document.createElement("div");
  layer.className = "hk-deal-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = '<div class="hk-dealer"><i class="hk-stock"></i></div>';
  surface.append(layer);
  return layer;
}

function directionOf(seat) {
  return seat.classList.contains("hk-w")
    ? 90
    : seat.classList.contains("hk-e")
      ? -90
      : 0;
}

function ownFlight(deck, btn) {
  const el = document.createElement("div");
  el.className = "hk-flight hk-own";
  el.append(btn.querySelector(".hk-card").cloneNode(true));
  el.insertAdjacentHTML("beforeend", '<i class="hk-reverse"></i>');
  deck.append(el);
  return el;
}

// Keep the crown over the perimeter of the felt, including the two-seat
// vertical crossing and the three-seat crossing from east to west.
function transferCrown(layer, timing, reduced) {
  const [from, to] = layer.children;
  const crown = layer.querySelector(".hk-flying-crown");
  const a = center(from),
    b = center(to);
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const { liftAt, duration, hold } = crownMove;
  const arrive = liftAt + duration;
  const neutral = {
    borderColor: "#61aa94",
    color: "#fff6dd",
    boxShadow: "0 4px 12px #00151070",
  };
  const gold = {
    borderColor: "#ffcf64",
    color: "#ffe197",
    boxShadow: "0 0 15px #ffaa364d,0 4px 12px #00151070",
  };
  layer.animate(
    [
      { opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { opacity: 1, offset: 0.93 },
      { opacity: 0 },
    ],
    timing(redeal.dealAt, arrive + hold - redeal.dealAt),
  );
  const previous = from.querySelector("span");
  previous.animate([gold, neutral], timing(liftAt, 220));
  to.querySelector("span").animate([neutral, gold], timing(arrive - 255, 210));
  if (reduced) {
    crown.animate(
      [{ transform: "none" }, { transform: `translate(${dx}px,${dy}px)` }],
      { ...timing(liftAt + duration / 2, 1), easing: "steps(1,end)" },
    );
    return;
  }
  previous.animate([{ opacity: 1 }, { opacity: 0 }], timing(liftAt + 35, 210));
  const w = layer.clientWidth,
    h = layer.clientHeight;
  const vertical = Math.abs(dx) < 1,
    horizontal = Math.abs(dy) < 1;
  // On the way up the crown would pass through the destination label.
  if (dy < -1)
    to.animate([{ opacity: 0 }, { opacity: 1 }], timing(arrive - 460, 185));
  const south = layer.querySelector(".hk-s");
  const bowX = vertical
    ? -Math.sign(dy) * w * 0.31
    : horizontal
      ? 0
      : Math.sign(a.x + b.x - 2 * center(layer).x) * w * (south ? 0.035 : 0.09);
  const bowY = horizontal
    ? -h * 0.28
    : vertical
      ? 0
      : -h * (south ? 0.025 : 0.05);
  const direction = Math.sign(dx || bowX);
  const frames = [
    {
      offset: 0,
      transform: "translate3d(0,0,0) rotate(0deg) scale(1)",
      easing: ease,
    },
  ];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36,
      arc = Math.sin(t * Math.PI);
    const x = dx * t + bowX * arc;
    const y = dy * t + bowY * arc - (1 - t) * 9;
    const tilt = direction * 8 * Math.sin(2 * Math.PI * t);
    frames.push({
      offset: 0.13 + 0.7 * t,
      transform: `translate3d(${x}px,${y}px,0) rotate(${tilt}deg) scale(${1 + 0.44 * arc})`,
    });
  }
  // Brief recoil when the base meets the new nameplate.
  frames.push(
    {
      offset: 0.94,
      transform: `translate3d(${dx}px,${dy - 4}px,0) rotate(0deg) scale(1.05)`,
    },
    { transform: `translate3d(${dx}px,${dy}px,0) rotate(0deg) scale(1)` },
  );
  crown.animate(frames, {
    ...timing(liftAt, duration),
    easing: "cubic-bezier(.35,.15,.4,1)",
  });
}

// Each hand closes into a packet before it travels. Captured piles move
// intact from their collectors, including the seventh trick just delivered.
export function returnCards(surface, game, sound, elapsed, onFinished) {
  const final = game.board.phase === "finished";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layer = addDeck(surface);
  layer.classList.add("hk-return");
  surface.classList.add("hk-clearing");
  const deck = layer.querySelector(".hk-dealer");
  const origin = center(deck);
  const duration = final
    ? reduced
      ? 320
      : redeal.shuffleAt
    : pauseMs(game.board);
  const clock = layer.animate(
    [{ opacity: 1 }, { opacity: 1 }],
    Math.max(1, duration - elapsed),
  );
  if (final)
    clock.onfinish = () => {
      if (surface.isConnected) onFinished();
    };
  const timing = (at, duration) => ({
    delay: at - elapsed,
    duration,
    fill: "both",
  });
  for (const label of surface.querySelectorAll(
    ".hk-player,.hk-status,.hk-layers b",
  )) {
    label.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      timing(0, reduced ? 0 : 340),
    );
  }
  if (!reduced && elapsed < 1650) {
    function packet(nodes, start, rotation, own = false) {
      if (!nodes.length) return;
      const cards = Array.from(nodes, (node, i) => ({
        node,
        ...center(own ? node.querySelector(".hk-card") : node),
        angle: rotation(node, i),
      }));
      const cx = cards.reduce((x, c) => x + c.x, 0) / cards.length - origin.x;
      const cy = cards.reduce((y, c) => y + c.y, 0) / cards.length - origin.y;
      cards.forEach((c, i) => {
        const el = own ? ownFlight(deck, c.node) : document.createElement("i");
        if (!own) {
          el.className = "hk-flight hk-back";
          deck.append(el);
        }
        const spread = i - (cards.length - 1) / 2;
        const pose = (x, y, angle, scale, flip = 0) =>
          `translate3d(${x}px,${y}px,0) rotate(${angle}deg) perspective(650px) rotateY(${own ? flip : 0}deg) scale(${scale})`;
        const at = start + i * 18;
        el.animate(
          [
            {
              transform: pose(
                c.x - origin.x,
                c.y - origin.y,
                c.angle,
                c.w / origin.w,
              ),
              easing: ease,
            },
            {
              offset: 0.36,
              transform: pose(
                cx * 0.81 + spread * 3,
                cy * 0.81 + spread,
                c.angle * 0.45 + spread * 3,
                0.5 + (c.w / origin.w) * 0.5,
                36,
              ),
              easing: "cubic-bezier(.42,0,.7,.5)",
            },
            {
              offset: 0.66,
              transform: pose(
                cx * 0.39 + cy * 0.066,
                cy * 0.39 - cx * 0.066 - 9,
                6 + spread * 2,
                1.08,
                156,
              ),
              easing: "cubic-bezier(.19,.62,.32,1)",
            },
            { transform: pose(0, 0, -5, 1, 180) },
          ],
          timing(at, 880),
        );
        el.animate(
          [{ visibility: "visible" }, { visibility: "visible" }],
          1650 - elapsed,
        );
      });
    }
    packet(
      surface.querySelectorAll(".hk-pick"),
      140,
      (btn) => parseFloat(btn.style.getPropertyValue("--tilt")),
      true,
    );
    surface.querySelectorAll(".hk-seat").forEach((seat, i) => {
      packet(
        seat.querySelectorAll(".hk-backs i"),
        215 + i * 65,
        (el) =>
          directionOf(seat) + parseFloat(el.style.getPropertyValue("--spread")),
      );
    });
    surface.querySelectorAll(".hk-stack").forEach((stack, i) => {
      const backs = stack.querySelectorAll(".hk-layers i");
      packet(
        backs,
        480 + i * 65,
        (_, j) => [0, -6, -9, -13][backs.length - j - 1],
      );
    });
    deck
      .querySelector(".hk-stock")
      .animate([{ opacity: 0 }, { opacity: 1 }], timing(1330, 220));
    for (const [kind, at] of [
      ["sweep", 190],
      ["sweep", 680],
      ["place", 1260],
    ]) {
      if (at >= elapsed) sound.play(kind, undefined, at - elapsed);
    }
  }
  const transfer = surface.querySelector(".hk-crown-transfer");
  if (transfer) transferCrown(transfer, timing, reduced);
  if (!final && (!reduced || transfer)) {
    surface.querySelector(".hk-round-summary").animate(
      [
        {
          opacity: reduced ? 1 : 0,
          translate: reduced ? "0 0" : "0 9px",
          easing: ease,
        },
        { offset: 0.13, opacity: 1, translate: "0 0" },
        { offset: 0.92, opacity: 1, translate: "0 0" },
        { opacity: 0, translate: "0 0" },
      ],
      timing(1220, (transfer ? redeal.dealAt : intervalMs) - 1220),
    );
    if (!reduced)
      riffle(deck, clock, redeal, game.board.n === 3 ? 51 : 52, sound, elapsed);
  }
}

// Flights are positioned relative to the deck, in viewport pixels. A single
// animation clock lets a reconnecting player join a deal already in progress.
export function dealCards(surface, game, plan, previous, sound, elapsed = 0) {
  const { board: b, seat: me } = game;
  const { cards, sortAt, duration } = plan;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = surface.querySelector(".hk-ace-draw");
  const remaining = reduced && !game.id ? 1450 : duration - elapsed;
  if (remaining <= 0 || (reduced && !draw)) {
    draw?.remove();
    sound.play("deal");
    return 0;
  }
  surface.inert = true;
  surface.classList.add("hk-dealing");
  const layer = addDeck(surface);
  if (draw) layer.append(draw);
  const deck = layer.querySelector(".hk-dealer"),
    origin = center(deck);
  if (draw) {
    if (!reduced && elapsed >= plan.opening.dealAt) draw.hidden = true;
    else showFirstAce(draw, deck, plan.opening, elapsed, reduced, sound);
  }
  const finish = layer.animate([{ opacity: 1 }, { opacity: 1 }], remaining);
  if (draw && !reduced)
    riffle(deck, finish, plan.opening, b.n === 3 ? 51 : 52, sound, elapsed);
  finish.onfinish = () => {
    if (!surface.isConnected) return;
    layer.remove();
    surface.classList.remove("hk-dealing", "hk-still");
    surface.inert = false;
    if (reduced) return;
    for (const el of surface.querySelectorAll(
      ".hk-choice > :not(.hk-seat),.hk-status,.hk-seat .hk-player",
    )) {
      el.animate(
        [
          { opacity: 0, translate: "0 4px" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 195, easing: ease },
      );
    }
  };
  if (reduced) {
    surface.classList.add("hk-still");
    sound.play("deal");
    return remaining;
  }
  function pose(p, reverse = false) {
    return `translate3d(${p.x - origin.x}px,${p.y - origin.y}px,0) rotate(${p.angle}deg) perspective(650px) rotateY(${reverse ? 180 : 0}deg) scale(${p.w / origin.w})`;
  }
  const options = (at, ms) => ({
    delay: at - elapsed,
    duration: ms,
    fill: "forwards",
  });
  function fly(el, to, at, reverse = false) {
    const mid = {
      x: origin.x + (to.x - origin.x) * 0.58 + Math.sign(to.y - origin.y) * 13,
      y: origin.y + (to.y - origin.y) * 0.58 - 14,
      w: (origin.w + to.w) * 0.55,
      angle: to.angle * 0.55 - 9,
    };
    el.animate(
      [
        {
          visibility: "visible",
          transform: pose({ ...origin, angle: -5 }, reverse),
          easing: "cubic-bezier(.34,0,.68,.56)",
        },
        {
          offset: 0.52,
          visibility: "visible",
          transform: pose(mid, reverse),
          easing: "cubic-bezier(.15,.55,.3,1)",
        },
        { visibility: "visible", transform: pose(to, reverse) },
      ],
      options(at, flight),
    );
  }
  // Opponents receive backs only. Each arrival replaces a flight with the
  // matching card in the real fan, including its rotation about the fan pivot.
  for (const seat of surface.querySelectorAll(".hk-seat")) {
    const index = +seat.dataset.seat;
    const launches = cards.filter((c) => c.seat === index);
    if (!launches.length) continue;
    const direction = directionOf(seat);
    const targets = [...seat.querySelectorAll(".hk-backs i")].slice(
      -launches.length,
    );
    const spots = targets.map((el) => ({
      ...center(el),
      angle: direction + parseFloat(el.style.getPropertyValue("--spread")),
    }));
    const old = previous?.get("opening:" + index);
    if (old) {
      const backs = seat.querySelector(".hk-backs");
      const end = center(backs);
      backs.animate(
        [
          { translate: `${old.x - end.x}px ${old.y - end.y}px` },
          { translate: "0px 0px" },
        ],
        { ...options(0, 320), easing: ease },
      );
    }
    launches.forEach(({ at }, i) => {
      if (at + flight <= elapsed) return;
      const el = document.createElement("i");
      el.className = "hk-flight hk-back";
      deck.append(el);
      fly(el, spots[i], at);
      const arrival = at + flight - elapsed;
      targets[i].animate([{ opacity: 0 }, { opacity: 0 }], arrival);
      el.animate(
        [{ visibility: "hidden" }, { visibility: "hidden" }],
        options(at + flight, 1),
      );
    });
  }
  const mine = cards.filter((c) => c.seat === me);
  const held = b.hand.length - mine.length;
  const slots = [...surface.querySelectorAll(".hk-pick")].map((btn) => ({
    btn,
    index: b.hand.indexOf(Number(btn.dataset.hk.split(":")[1])),
    target: {
      ...center(btn.querySelector(".hk-card")),
      angle: parseFloat(btn.style.getPropertyValue("--tilt")),
    },
  }));
  if (slots.length) {
    const width = slots[0].target.w;
    const bottom = Math.max(...slots.map((s) => s.target.y));
    const span = Math.min(
      surface.clientWidth * 0.69,
      (slots.length - 1) * width * 0.36,
    );
    const ordered = [
      ...slots.filter((s) => s.index < held),
      ...slots.filter((s) => s.index >= held).sort((a, b) => a.index - b.index),
    ];
    for (const [i, slot] of slots.entries()) {
      const { btn, target, index } = slot;
      const el = ownFlight(deck, btn);
      const received = ordered.indexOf(slot);
      // Stack in delivery order until the cards turn, then in suit order.
      el.animate(
        [{ zIndex: received + 1 }, { zIndex: received + 1 }],
        Math.max(0, sortAt + 68 - elapsed),
      );
      const t = received / (slots.length - 1) - 0.5;
      const compact = {
        x: origin.x + t * span,
        y: bottom - width * (0.31 - t * t * 0.65),
        angle: t * 24,
        w: width * 0.87,
      };
      const fresh = index >= held;
      if (fresh) fly(el, compact, mine[index - held].at, true);
      else {
        const from = previous?.get(btn.dataset.hk) ?? compact;
        el.animate(
          [
            { visibility: "visible", transform: pose(from) },
            { visibility: "visible", transform: pose(compact) },
          ],
          { ...options(0, 395), easing: ease },
        );
      }
      el.animate(
        [
          { visibility: "visible", transform: pose(compact, fresh) },
          { visibility: "visible", transform: pose(target) },
        ],
        {
          ...options(sortAt + i * 9, 375),
          easing: "cubic-bezier(.26,.64,.22,1)",
        },
      );
    }
  }
  const stock = deck.querySelector(".hk-stock");
  stock.animate(
    [{ opacity: 1 }, { opacity: 0, translate: "0 5px" }],
    options(sortAt - 270, 175),
  );
  sound.play(
    "deal",
    cards.map((c) => c.at - elapsed).filter((t) => t >= 0),
  );
  return remaining;
}
