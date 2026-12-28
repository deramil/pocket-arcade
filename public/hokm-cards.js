import { face, suit, rank } from "./hokm.js";

// All pips share a 20×20 coordinate system. The indices are independent of
// the illustrations, so a partially covered corner always identifies a card.
const shapes = [
  "M10 0C8 3 1 7 1 11a4.6 4.6 0 0 0 8.3 2.8C9 16 8 18 5 19h10c-3-1-4-3-4.3-5.2A4.6 4.6 0 0 0 19 11C19 7 12 3 10 0",
  "M10 19C8 15 0 11 0 6a5.2 5.2 0 0 1 10-1A5.2 5.2 0 0 1 20 6c0 5-8 9-10 13",
  "M10 0 18 10 10 20 2 10Z",
  "M10 0a5 5 0 0 1 3.2 8.7 4.5 4.5 0 1 1-2.5 5.2Q11 18 15 20H5q4-2 4.3-6.1a4.5 4.5 0 1 1-2.5-5.2A5 5 0 0 1 10 0",
];
const sides = (...ys) =>
  ys.flatMap((y) => [
    [36, y],
    [64, y],
  ]);
const four = sides(23, 123),
  six = sides(23, 73, 123),
  eight = sides(23, 56, 90, 123);
const pips = {
  2: [
    [50, 23],
    [50, 123],
  ],
  3: [
    [50, 23],
    [50, 73],
    [50, 123],
  ],
  4: four,
  5: [...four, [50, 73]],
  6: six,
  7: [...six, [50, 48]],
  8: [...six, [50, 48], [50, 98]],
  9: [...eight, [50, 73]],
  10: [...eight, [50, 39], [50, 107]],
};
const medallion = Array.from(
  { length: 12 },
  (_, i) =>
    `<path transform="rotate(${i * 30} 50 73)" d="M50 30q13 12 0 21-13-9 0-21Z M50 38v8"/>`,
).join("");
const cache = new Map();
function card(c) {
  if (cache.has(c)) return cache.get(c);
  const value = rank(c) + 2,
    s = suit(c);
  const mark = (x, y, size = 1, flip = false) =>
    `<path transform="translate(${x} ${y})scale(${flip ? -size : size})translate(-10 -10)" d="${shapes[s]}"/>`;
  const corner = `<text x="12.8" y="24" font-size="26" text-anchor="middle" font-weight="bold" font-family="Times New Roman, serif" ${value === 10 ? 'textLength="23" lengthAdjust="spacingAndGlyphs"' : ""}>${face(c)}</text>${mark(12.8, 36, 0.94)}`;
  let middle = "",
    portrait = "";
  if (value <= 10)
    middle = pips[value]
      .map(([x, y]) => mark(x, y, value <= 3 ? 1.38 : 0.97, y > 73))
      .join("");
  else if (value === 14) {
    middle = `<g stroke="#c09038" stroke-width="1" fill="none">${medallion}<circle cx="50" cy="73" r="27"/></g>${mark(50, 73, 2.4)}`;
  } else {
    portrait = `<span class="hk-portrait" style="background-position:${(s * 100) / 3}% ${(13 - value) * 50}%"></span>`;
  }
  const html = `<span class="hk-card hk-s${s}" dir="ltr" aria-hidden="true">${portrait}<svg viewBox="0 0 100 146" fill="currentColor">${corner}<g transform="rotate(180 50 73)">${corner}</g>${middle}</svg></span>`;
  cache.set(c, html);
  return html;
}

function fan(cards, render) {
  const half = (cards.length - 1) / 2;
  const angle = Math.min(16, half * 7);
  return `<div class="hk-fan" style="--span:${1 + half * 1.52}">${cards
    .map((c, i) => {
      const x = (i - half) / (half || 1);
      return render(
        c,
        `style="--tilt:${x * angle}deg;--drop:${(x * x * angle) / 16}"`,
      );
    })
    .join("")}</div>`;
}
function handFan(cards, render) {
  const split = cards.length > 13 ? Math.ceil(cards.length / 2) : cards.length;
  const cls =
    cards.length > 13 ? "hk-double" : cards.length < 7 ? "hk-short" : "";
  return `<div class="hk-hand ${cls}" dir="ltr">${fan(cards.slice(0, split), render)}${split < cards.length ? fan(cards.slice(split), render) : ""}</div>`;
}

function backs(count) {
  const half = (count - 1) / 2;
  return `<span class="hk-backs" aria-hidden="true">${Array.from({ length: count }, (_, i) => `<i style="--spread:${(i - half) * Math.min(10, 30 / (half || 1))}deg"></i>`).join("")}</span>`;
}

export { card, handFan, backs };
export function position(n, me, seat) {
  return { 2: "sn", 3: "sew", 4: "senw" }[n][(seat - me + n) % n];
}

export function bindHand(rack, canPlay) {
  if (!rack) return;
  const felt = rack.parentElement.querySelector(".hk-felt");
  let drag, shown;
  // Only programmatic taps and keyboard activations should reach the game.
  rack.addEventListener("touchend", (e) => e.preventDefault(), {
    passive: false,
  });
  rack.onclick = (e) => {
    if (e.detail > 0) e.stopPropagation();
  };
  function show(button) {
    if (shown === button) return;
    shown?.classList.remove("hk-peek");
    shown = button;
    shown?.classList.add("hk-peek");
  }
  function lift() {
    const card = shown.querySelector(".hk-card"),
      rect = card.getBoundingClientRect();
    const ghost = card.cloneNode(true);
    ghost.classList.add("hk-floating");
    ghost.dataset.hkSource = shown.dataset.hk;
    ghost.setAttribute("aria-hidden", "true");
    const w = card.offsetWidth,
      h = card.offsetHeight;
    ghost.style.width = w + "px";
    ghost.style.height = h + "px";
    rack.parentElement.append(ghost);
    shown.classList.add("hk-lifted");
    felt.classList.add("hk-aim");
    Object.assign(drag, {
      ghost,
      w,
      h,
      x0: rect.x + rect.width / 2,
      y0: rect.y + rect.height / 2,
      tilt: parseFloat(shown.style.getPropertyValue("--tilt")),
      zone: felt.getBoundingClientRect(),
    });
  }
  function carry(e) {
    const { ghost, w, h, x0, y0, tilt, zone } = drag;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    const t = Math.min(1, Math.hypot(dx, dy) / h);
    const x = x0 + dx + (drag.x - x0) * t,
      y = y0 + dy + (drag.y - y0 - h * 0.22) * t;
    const angle = tilt * (1 - t) + Math.max(-8, Math.min(8, dx * 0.05)) * t;
    ghost.dataset.angle = angle;
    ghost.style.transform = `translate3d(${x - w / 2}px,${y - h / 2}px,0) rotate(${angle}deg)`;
    drag.inside =
      e.clientX >= zone.left &&
      e.clientX <= zone.right &&
      e.clientY >= zone.top &&
      e.clientY <= zone.bottom;
    drag.reachedTable ||= drag.inside;
    felt.classList.toggle("hk-ready", drag.inside);
  }
  function release(e, cancel = false) {
    if (!drag || drag.id !== e.pointerId) return;
    const { ghost, at, x, y, tilt, w, h } = drag,
      button = shown;
    if (ghost && !cancel) carry(e);
    const tap =
      !drag.moved &&
      Math.hypot(x - e.clientX, y - e.clientY) < 10 &&
      e.timeStamp - at < 390;
    const flick =
      !drag.reachedTable &&
      y - e.clientY > 42 &&
      e.timeStamp - at < 230 &&
      e.clientY >= (drag.zone?.top ?? 0) &&
      e.clientX >= drag.zone?.left &&
      e.clientX <= drag.zone?.right &&
      Math.abs(e.clientX - x) < 45;
    const play =
      !cancel && canPlay() && (tap || (ghost && (drag.inside || flick)));
    drag = null;
    show(null);
    felt?.classList.remove("hk-aim", "hk-ready");
    if (play) return button.click();
    if (!ghost) return;
    const restore = () => {
      ghost.remove();
      button.classList.remove("hk-lifted");
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      return restore();
    // Measure the resting position without the preview's upward transition.
    const card = button.querySelector(".hk-card");
    card.getAnimations().forEach((animation) => animation.finish());
    const r = card.getBoundingClientRect();
    const tx = r.x + (r.width - w) / 2,
      ty = r.y + (r.height - h) / 2;
    ghost
      .animate(
        [
          { transform: ghost.style.transform },
          { transform: `translate(${tx}px,${ty}px) rotate(${tilt}deg)` },
        ],
        { duration: 255, easing: "cubic-bezier(.22,.72,.24,1)" },
      )
      .finished.then(restore, restore);
  }
  rack.onpointerdown = (e) => {
    const button = e.target.closest(".hk-pick");
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      !button ||
      drag ||
      rack.querySelector(".hk-lifted")
    )
      return;
    rack.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      at: e.timeStamp,
      moved: false,
    };
    show(button);
  };
  rack.onpointermove = (e) => {
    if (!drag) {
      if (e.pointerType === "mouse") show(e.target.closest(".hk-pick"));
      return;
    }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 9) drag.moved = true;
    if (!drag.ghost && dy < -12 && felt && !shown.disabled && canPlay()) lift();
    if (drag.ghost) return carry(e);
    if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 2) {
      const other = document
        .elementFromPoint(e.clientX, drag.y)
        ?.closest(".hk-pick");
      if (other && other !== shown && rack.contains(other)) {
        show(other);
        drag.x = e.clientX;
      }
    }
  };
  rack.onpointerup = (e) => release(e);
  rack.onpointercancel = rack.onlostpointercapture = (e) => release(e, true);
  rack.onpointerleave = () => {
    if (!drag) show(null);
  };
  rack.oncontextmenu = (e) => e.preventDefault();
}
