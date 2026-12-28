import { collectMs, team } from "./hokm.js";

const ease = "cubic-bezier(.22,.74,.24,1)";
const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: el.offsetWidth };
};
const pose = (x, y, a, scale, flip = 0) =>
  `translate3d(${x}px,${y}px,0) rotate(${a}deg) perspective(650px) rotateY(${flip}deg) scale(${scale})`;
const angle = (el) =>
  parseFloat(getComputedStyle(el).getPropertyValue("--angle"));

function land(el, from) {
  const end = center(el),
    a = angle(el),
    dx = from.x - end.x,
    dy = from.y - end.y,
    k = from.w / end.w;
  const arc = Math.min(23, Math.hypot(dx, dy) * 0.17);
  const duration = from.drag ? 335 : 405;
  el.animate(
    [
      {
        transform: pose(dx, dy, from.angle, k, from.back ? 180 : 0),
        easing: "cubic-bezier(.2,.48,.46,.88)",
      },
      {
        offset: 0.54,
        transform: pose(
          dx * 0.24,
          dy * 0.24 - arc,
          a + (from.angle - a) * 0.22,
          1.065,
          from.back ? 30 : 0,
        ),
        easing: "ease-out",
      },
      {
        offset: 0.84,
        transform: pose(-dx * 0.009, -dy * 0.009, a + 0.7, 0.985),
        easing: "ease-in-out",
      },
      { transform: pose(0, 0, a, 1) },
    ],
    { duration },
  );
  el.querySelector(".hk-card").animate(
    [{ boxShadow: "0 14px 20px #00151070" }, { boxShadow: "0 3px 6px #0006" }],
    { duration },
  );
  return duration;
}

// Record positions while the old hand still exists, including the actual release point.
function measure(app) {
  const positions = new Map();
  const felt = app.querySelector(".hk-felt");
  if (!app.querySelector(".hk-hand")) return;
  for (const btn of app.querySelectorAll(".hk-pick")) {
    positions.set(btn.dataset.hk, {
      ...center(btn.querySelector(".hk-card")),
      angle: parseFloat(btn.style.getPropertyValue("--tilt")),
    });
  }
  const offer = app.querySelector(".hk-draw .hk-card");
  if (offer) {
    positions.set("offer:" + offer.parentElement.dataset.offer, center(offer));
    positions.set("stock", center(app.querySelector(".hk-deck")));
  }
  if (!felt) {
    for (const seat of app.querySelectorAll(".hk-choice .hk-seat")) {
      positions.set(
        "opening:" + seat.dataset.seat,
        center(seat.querySelector(".hk-backs")),
      );
    }
    return positions;
  }
  for (const seat of felt.querySelectorAll(".hk-seat")) {
    const angle = seat.classList.contains("hk-w")
      ? 72
      : seat.classList.contains("hk-e")
        ? -72
        : 0;
    positions.set("seat:" + seat.dataset.seat, {
      ...center(seat.querySelector(".hk-backs")),
      angle,
      back: true,
    });
  }
  const floating = app.querySelector(".hk-floating");
  if (floating)
    positions.set(floating.dataset.hkSource, {
      ...center(floating),
      angle: +floating.dataset.angle,
      drag: true,
    });
  for (const el of felt.querySelectorAll(".hk-played")) {
    positions.set("played:" + el.dataset.card, {
      ...center(el),
      landing: el.closest(".hk-sweeping") ? [] : el.getAnimations(),
    });
  }
  return positions;
}

function gather(pile, stack, duration) {
  const cards = [...pile.children],
    end = center(stack),
    middle = center(pile);
  cards.forEach((card, i) => {
    const p = center(card),
      a = angle(card);
    const shift = i - (cards.length - 1) / 2;
    const offset = 0.3 + 0.045 * i;
    card.animate(
      [
        { transform: pose(0, 0, a, 1), easing: "cubic-bezier(.36,0,.24,1)" },
        {
          offset,
          transform: pose(
            middle.x - p.x + shift * 3,
            middle.y - p.y + shift * 2,
            a * 0.4,
            0.95,
          ),
          easing: "ease-in",
        },
        {
          offset: 0.63,
          transform: pose(
            middle.x - p.x + (end.x - middle.x) * 0.29,
            middle.y - p.y + (end.y - middle.y) * 0.29 - 14,
            4,
            0.83,
            145,
          ),
          easing: "cubic-bezier(.24,.62,.31,1)",
        },
        { transform: pose(end.x - p.x, end.y - p.y, 0, end.w / p.w, 180) },
      ],
      { duration, fill: "forwards" },
    );
  });
}

export function createMotion(app, sound) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let sweep, impact, highlight, packet, finishAt;
  function clear() {
    clearTimeout(sweep);
    clearTimeout(impact);
    clearTimeout(highlight);
  }
  function before() {
    clear();
    return measure(app);
  }
  function select(button, play) {
    if (reduced.matches || button.classList.contains("hk-lifted"))
      return play();
    const rack = button.closest(".hk-hand");
    if (rack.inert) return;
    rack.inert = true;
    const card = button.querySelector(".hk-card");
    const lift = card.animate(
      [
        { transform: getComputedStyle(card).transform },
        {
          transform: "translateY(-13%) scale(1.025)",
          boxShadow: "inset 0 0 0 2px #81ffd1,0 6px 12px #00221977",
        },
      ],
      { duration: 165, easing: "cubic-bezier(.22,.6,.35,1)", fill: "forwards" },
    );
    lift.onfinish = () => {
      if (button.isConnected) play();
    };
  }
  function after(game, previous, skew) {
    const pile = app.querySelector(".hk-pile"),
      b = game?.board;
    if (previous && !reduced.matches) {
      for (const btn of app.querySelectorAll(".hk-pick")) {
        const from = previous.get(btn.dataset.hk);
        const start =
          from ??
          previous.get("offer:" + btn.dataset.hk.split(":")[1]) ??
          previous.get("stock");
        if (!start) continue;
        const p = center(btn.querySelector(".hk-card")),
          dx = start.x - p.x,
          dy = start.y - p.y;
        if (Math.hypot(dx, dy) < 1) continue;
        btn.animate(
          [
            { translate: `${dx}px ${dy}px`, scale: String(start.w / p.w) },
            { translate: "0px 0px", scale: "1" },
          ],
          { duration: from ? 330 : 425, easing: ease },
        );
      }
    }
    if (!pile) {
      packet = null;
      return;
    }
    let duration = 0;
    if (previous) {
      for (const el of pile.children) {
        const own = +el.dataset.seat === game.seat;
        const prior = previous.get("played:" + el.dataset.card);
        if (prior) {
          // A fast reply can arrive before the preceding card touches down.
          if (!reduced.matches) {
            if (prior.landing.length) {
              for (const animation of prior.landing)
                animation.effect.target = el;
            } else {
              const end = center(el);
              const dx = prior.x - end.x,
                dy = prior.y - end.y;
              if (Math.hypot(dx, dy) > 1 && !packet)
                el.animate(
                  [
                    { transform: pose(dx, dy, angle(el), 1) },
                    { transform: pose(0, 0, angle(el), 1) },
                  ],
                  { duration: 300, easing: ease },
                );
            }
          }
          continue;
        }
        const from = previous.get(
          own ? "card:" + el.dataset.card : "seat:" + el.dataset.seat,
        );
        if (!from) continue;
        if (!reduced.matches) duration = land(el, from);
        impact = setTimeout(
          () => sound.play("place"),
          Math.max(0, duration * 0.8 - 190),
        );
      }
    }
    if (b.phase !== "collect") {
      packet = null;
      return;
    }
    const stack = app.querySelector(
      `.hk-stack[data-team="${team(b, b.turn)}"]`,
    );
    if (!stack) return;
    stack.classList.add("hk-arriving");
    const key = b.round + ":" + b.trick.map((t) => t.card).join(",");
    if (packet !== key) {
      packet = key;
      const remaining = game.deadline
        ? game.deadline - Date.now() - skew
        : collectMs;
      finishAt = performance.now() + Math.min(remaining, collectMs) - 140;
    }
    const timeLeft = () => Math.max(0, finishAt - performance.now());
    const winner = pile.querySelector(`[data-seat="${b.turn}"]`);
    highlight = setTimeout(
      () => winner.classList.add("hk-winner"),
      duration * 0.82,
    );
    function settle() {
      pile.classList.add("hk-packed");
      stack.classList.remove("hk-arriving");
      if (!reduced.matches)
        stack.lastElementChild.animate(
          [{ scale: ".91" }, { scale: "1.05" }, { scale: "1" }],
          { duration: 195, easing: "ease-out" },
        );
    }
    sweep = setTimeout(
      () => {
        const ms = timeLeft();
        if (ms < 200 || reduced.matches) return settle();
        pile.classList.add("hk-sweeping");
        sound.play("sweep");
        gather(pile, stack, ms);
        sweep = setTimeout(settle, ms);
      },
      Math.max(0, timeLeft() - (reduced.matches ? 0 : 790)),
    );
  }
  return { before, after, clear, select };
}
