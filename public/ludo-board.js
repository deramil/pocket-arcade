import { colorOf, HOME, partner, safe, square } from "./ludo.js";
import { prize } from "./arena-art.js";

function rotate([x, y], turns) {
  while (turns--) [x, y] = [14 - y, x];
  return [x, y];
}
const quadrant = [
  [1, 6],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 5],
  [6, 4],
  [6, 3],
  [6, 2],
  [6, 1],
  [6, 0],
  [7, 0],
  [8, 0],
];
const ring = [0, 1, 2, 3].flatMap((c) => quadrant.map((pt) => rotate(pt, c)));
function point(n, seat, piece, d) {
  const color = colorOf(n, seat);
  if (d < 0)
    return rotate(
      [1.37 + (piece % 2) * 2.26, 1.37 + Math.floor(piece / 2) * 2.26],
      color,
    );
  if (d <= 50) return ring[square(n, seat, d)];
  return rotate([d - 50, 7], color);
}
const pos = ([x, y]) =>
  `left:${((x + 0.5) * 100) / 15}%;top:${((y + 0.5) * 100) / 15}%`;
const token = (seat, piece) => seat + "-" + piece;
export function ludoBoard(b, choices, view, pieceLabel) {
  const advanced = b.mode === "advanced";
  let html = "";
  for (let c = 0; c < 4; c++) {
    const seat = b.pieces.findIndex((_, s) => colorOf(b.n, s) === c);
    html += `<div aria-hidden="true" class="ld-base ld-c${c} ${seat < 0 ? "vacant" : seat === b.turn ? "current" : ""}" style="${pos(rotate([2.5, 2.5], c))}"><div></div></div>`;
    if (seat >= 0)
      for (let i = 0; i < 4; i++)
        html += `<i class="ld-socket ld-c${c}" style="${pos(point(b.n, seat, i, -1))}"></i>`;
    for (let i = 1; i <= 5; i++)
      html += `<i class="ld-cell ld-c${c}" style="${pos(rotate([i, 7], c))}"></i>`;
  }
  ring.forEach((pt, i) => {
    const start = i % 13 === 0,
      star = advanced && safe(i);
    const c = Math.floor(i / 13);
    html += `<i aria-hidden="true" class="ld-cell ${start ? "ld-c" + c : star ? "ld-safe" : ""}" style="${pos(pt)}">${star ? "★" : start ? "➜" : ""}</i>`;
  });
  html += `<div class="ld-center">${prize("cup")}</div>`;
  // Starts, advanced stars and protected pairs can hold multiple pieces.
  const groups = new Map();
  b.pieces.forEach((pieces, seat) =>
    pieces.forEach((d, piece) => {
      if (d === HOME) return;
      const pt = point(b.n, seat, piece, d),
        key = pt.join(",");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ pt, d, seat, piece });
    }),
  );
  for (const group of groups.values()) {
    if (
      b.teams &&
      group.some((a) => group.some((other) => other.seat === partner(a.seat)))
    )
      html += `<i class="ld-protected" aria-hidden="true" style="${pos(group[0].pt)}"></i>`;
    group.forEach(({ pt, d, seat, piece }, i) => {
      const move = seat === b.turn && choices.find((m) => m.piece === piece);
      const cols = Math.ceil(Math.sqrt(group.length));
      const rows = Math.ceil(group.length / cols);
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, group.length - row * cols);
      const step = 1 / cols;
      const loc = [
        pt[0] + ((i % cols) - (inRow - 1) / 2) * step,
        pt[1] + (row - (rows - 1) / 2) * step,
      ];
      const size = cols === 1 ? "" : `;width:${6.6 / cols}%`;
      const color = colorOf(b.n, seat);
      const tag = move ? "button" : "span";
      html += `<${tag} data-token="${token(seat, piece)}" data-cell="${pt.join(",")}" ${move ? 'data-ld="move:' + piece + '"' : 'role="img"'} class="ld-piece ld-c${color} ${d < 0 ? "yard" : ""} ${group.length > 1 ? "shared" : ""}" style="${pos(loc)}${size}" aria-label="${pieceLabel(color, d, move)}"><b></b></${tag}>`;
    });
  }
  // Keep the canonical path and animation coordinates in one local space.
  return `<div class="ld-frame" dir="ltr"><div class="ld-board" style="--view:${(3 - view) * 90}deg">${html}</div></div>`;
}

// Use the nearest legal piece within a fingertip-sized target. A safe
// square can contain several colours, but only one colour can move.
export function nearbyPiece(target, point) {
  const board = target.closest(".ld-frame");
  if (!board) return;
  const hit = target.closest(".ld-piece");
  if (hit?.matches("button")) return hit;
  let closest,
    best = Infinity;
  for (const piece of board.querySelectorAll("button.ld-piece")) {
    if (hit && hit.dataset.cell !== piece.dataset.cell) continue;
    const r = piece.getBoundingClientRect();
    const dx = point.clientX - r.left - r.width / 2;
    const dy = point.clientY - r.top - r.height / 2;
    const distance = Math.hypot(dx, dy);
    if (
      (hit ||
        Math.max(Math.abs(dx), Math.abs(dy)) <= Math.max(24, r.width / 2)) &&
      distance < best
    ) {
      closest = piece;
      best = distance;
    }
  }
  return closest;
}

// Keep the initial piece through small finger drift. Suppress the synthetic
// click only for a claimed touch, leaving mouse and keyboard clicks intact.
export function bindPieceTouches(frame) {
  if (!frame?.querySelector("button.ld-piece")) return;
  let press;
  frame.addEventListener(
    "touchstart",
    (e) => {
      press = null;
      if (e.touches.length !== 1 || !e.cancelable) return;
      const start = e.touches[0];
      const piece = nearbyPiece(e.target, start);
      if (!piece) return;
      e.preventDefault();
      press = { piece, start };
    },
    { passive: false },
  );
  const cancel = () => {
    press = null;
  };
  const check = (e) => {
    if (!press) return;
    const { start } = press;
    const touch = e.changedTouches[0];
    if (
      touch.identifier !== start.identifier ||
      Math.hypot(touch.clientX - start.clientX, touch.clientY - start.clientY) >
        24
    )
      cancel();
  };
  frame.addEventListener("touchcancel", cancel);
  frame.addEventListener("touchmove", check, { passive: true });
  frame.addEventListener("touchend", (e) => {
    check(e);
    const piece = press?.piece;
    cancel();
    if (piece?.isConnected && !e.touches.length) piece.click();
  });
}

export function turnBoard(app, from, to) {
  const angle = ((to - from + 4) % 4) * 90;
  const duration = angle === 180 ? 440 : 330;
  const timing = { duration, easing: "ease-in-out" };
  app
    .querySelector(".ld-frame")
    .animate(
      [
        { transform: `rotate(${angle}deg) scale(1)` },
        { transform: `rotate(${angle / 2}deg) scale(.71)` },
        { transform: "rotate(0deg) scale(1)" },
      ],
      timing,
    );
  app
    .querySelector(".ld-center .prize")
    .animate(
      [{ transform: `rotate(${-angle}deg)` }, { transform: "rotate(0deg)" }],
      timing,
    );
  return duration;
}

export function die(value) {
  const pips = [
    [4],
    [0, 8],
    [0, 4, 8],
    [0, 2, 6, 8],
    [0, 2, 4, 6, 8],
    [0, 2, 3, 5, 6, 8],
  ];
  // Keep opposite faces paired as the cube tumbles toward the rolled face.
  const [a, b] = [1, 2, 3].filter((i) => i !== value && i !== 7 - value);
  const faces = [value, 7 - value, a, 7 - a, b, 7 - b];
  return `<span class="ld-die" dir="ltr" aria-hidden="true">${faces.map((face) => `<span>${pips[face - 1].map((i) => `<i style="grid-area:${1 + Math.floor(i / 3)} / ${(i % 3) + 1}"></i>`).join("")}</span>`).join("")}</span>`;
}

export function celebrate(app) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cup = app.querySelector(".ld-results>.prize");
  cup.animate(
    [
      { transform: "scale(.3) rotate(-18deg)", opacity: 0 },
      { transform: "scale(1.13) rotate(5deg)" },
      { transform: "none", opacity: 1 },
    ],
    { duration: 660, easing: "ease-out" },
  );
  const layer = document.createElement("div");
  layer.className = "ld-confetti";
  app.append(layer);
  for (let i = 0; i < 64; i++) {
    const paper = document.createElement("i");
    paper.style.cssText = `background:hsl(${i * 47} 96% 68%);left:${Math.random() * 100}%`;
    layer.append(paper);
    paper.animate(
      [
        { transform: "translateY(-20px)" },
        {
          transform: `translate(${Math.random() * 170 - 85}px,103dvh) rotateX(680deg) rotateZ(520deg)`,
        },
      ],
      { delay: Math.random() * 550, duration: 1500 + Math.random() * 1300 },
    );
  }
  setTimeout(() => layer.remove(), 3500);
}

function burst(parent, pt, count) {
  for (let i = 0; i < count; i++) {
    const spark = document.createElement("i");
    spark.className = "ld-spark";
    const a = (2 * Math.PI * i) / count,
      r = 18 + Math.random() * 40;
    spark.style.cssText =
      pos(pt) +
      ";background:" +
      ["#ffda51", "#fff", "#60ffd2", "#ff6fbe"][i % 4];
    parent.append(spark);
    spark.animate(
      [
        { transform: "scale(.6)" },
        {
          transform: `translate(${r * Math.cos(a)}px,${r * Math.sin(a)}px) rotate(220deg)`,
          opacity: 0,
        },
      ],
      { duration: 500, easing: "ease-out" },
    ).onfinish = () => spark.remove();
  }
}

export function animateLudo(app, b, sound, feedback) {
  const last = b.last;
  if (!last) return 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (last.action === "roll") {
    sound("throw");
    if (reduced) return 0;
    const el = app.querySelector(".ld-die");
    el?.animate(
      [
        { transform: "translateY(0) rotateX(-540deg) rotateY(-450deg)" },
        {
          transform:
            "translateY(-35px) rotateX(-230deg) rotateY(-205deg) scale(1.27)",
          offset: 0.43,
        },
        {
          transform: "translateY(3px) rotateX(-20deg) rotateY(-12deg)",
          offset: 0.77,
        },
        {
          transform: "translateY(-6px) rotateX(8deg) rotateY(5deg)",
          offset: 0.9,
        },
        { transform: "translateY(0) rotateX(0deg) rotateY(0deg)" },
      ],
      { duration: 570 },
    );
    return 570;
  }
  const board = app.querySelector(".ld-board");
  if (!board) return 0;
  const { seat, piece, from, to, capture } = last;
  const finish = to === HOME;
  const duration = from < 0 ? 390 : (to - from) * 105;
  feedback(!!capture || finish);
  sound(
    capture ? "hit" : finish ? "tray" : "place",
    reduced ? 0 : duration - 65,
  );
  if (reduced) return 0;
  const unit = board.clientWidth / 15;
  const find = (s, p) => board.querySelector(`[data-token="${token(s, p)}"]`);
  let el = find(seat, piece);
  const end = point(b.n, seat, piece, to);
  if (finish) {
    el = document.createElement("span");
    el.className = "ld-piece ld-c" + colorOf(b.n, seat);
    el.innerHTML = "<b></b>";
    el.style.cssText = pos(end);
    board.append(el);
  }
  const frames = [];
  const frame = ([x, y], scale = 1) => ({
    transform: `translate(calc(-50% + ${(x - end[0]) * unit}px),calc(-50% + ${(y - end[1]) * unit}px)) scale(${scale})`,
  });
  for (let d = from; d <= to; d++) {
    const pt = point(b.n, seat, piece, d);
    frames.push(frame(pt, d < 0 ? 1.65 : 1));
    if (d === to) break;
    const next = point(b.n, seat, piece, d + 1);
    frames.push(
      frame(
        [(pt[0] + next[0]) / 2, (pt[1] + next[1]) / 2 - (d < 0 ? 1.7 : 0.36)],
        d < 0 ? 1.9 : 1.16,
      ),
    );
  }
  el.style.zIndex = 9;
  el.animate(frames, { duration, easing: "ease-in-out" }).onfinish = () => {
    if (finish) el.remove();
    else el.style.zIndex = "";
    burst(board, end, finish || capture ? 22 : 9);
  };
  for (const captured of capture?.pieces ?? []) {
    const hit = find(capture.seat, captured);
    const [x, y] = point(b.n, capture.seat, captured, -1);
    const dx = (end[0] - x) * unit,
      dy = (end[1] - y) * unit;
    hit.animate(
      [
        {
          transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.56)`,
        },
        {
          transform: `translate(calc(-50% + ${dx / 2}px),calc(-50% + ${dy / 2 - 48}px)) rotate(220deg) scale(1.4)`,
        },
        { transform: "translate(-50%,-50%) rotate(360deg)" },
      ],
      { duration: 410, delay: duration, fill: "backwards", easing: "ease-out" },
    );
  }
  return duration + (capture ? 410 : 0);
}
