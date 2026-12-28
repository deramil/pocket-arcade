import { capacity, isBed } from "./game.js";

// The room and shop retain the original portrait atlas.
export function coat(i) {
  return "--x:" + ((i % 4) * 100) / 3 + "%;--y:" + (i < 4 ? 0 : 100) + "%";
}

const coats = [
  ["#f74d55", "#c1233e", "#982431", "#ff9395"],
  ["#8aca36", "#568d19", "#406811", "#c8db6c"],
  ["#ffcf50", "#f5a421", "#bf7418", "#ffe48d"],
  ["#fffaf5", "#e3bfb9", "#a47066", "#d79a91"],
  ["#549bff", "#2b63bd", "#194689", "#92c5ff"],
  ["#9866be", "#542d76", "#432455", "#c18cc7"],
  ["#64e0d1", "#2eaca9", "#147c7b", "#c2fff0"],
  ["#ed85c2", "#db4e9f", "#a32d73", "#ffcaec"],
];
const skin = (color, stage) =>
  stage === 2
    ? [1, 2, 3, 4, 0][color]
    : stage === 3
      ? [1, 4, 2, 3, 0, 5, 6, 7][color]
      : color;

export function symbols() {
  return `<svg width="0" height="0" class="cat-defs" aria-hidden="true"><defs>
 ${coats.map(([base, shade], k) => `<linearGradient id="fur${k}" x2="0" y2="1"><stop stop-color="${base}"/><stop offset=".62" stop-color="${base}"/><stop offset="1" stop-color="${shade}"/></linearGradient>`).join("")}
 <g id="ear"><path d="M7 25Q4 14 9 4Q13 -1 26 13"/><path d="M10 19 Q9 12 12 8L21 14" stroke="none" fill="var(--ear)"/></g>
 <g id="eye" stroke="none">
 <path fill="#fff" d="M8 32Q14 23 25 31Q20 39 8 32Z"/>
 <path fill="#402633" d="M8 32Q15 21 25 31Q20 35 15 34L14 30Z"/>
 <ellipse cx="19" cy="31" rx="4" ry="3.8" fill="#36212a"/><path d="M16 33Q19 36 22 33" stroke="#539cce" stroke-width="1.5" fill="none"/>
 <circle cx="21" cy="29" r="1.4" fill="white"/>
 </g>
 <g id="face">
 <use href="#ear"/><use href="#ear" transform="translate(64) scale(-1 1)"/>
 <path d="M7 22Q14 9 32 11Q50 9 57 22L60 30L63 33Q61 38 55 42Q46 48 32 48Q16 48 8 42Q3 39 1 34L5 30Z"/>
 <path d="M6 22L8 16 15 14M58 22L56 16 49 14" stroke="none" fill="var(--base)"/>
 <path d="M16 19l5 2M48 19l-5 2" stroke="#9e471c" stroke-width="2.4" stroke-linecap="round"/>
 <path d="M28 34Q32 32 36 34L32 37Z" stroke="#68342e" stroke-width="1" fill="#79353a"/>
 <path d="M25 37Q28 41 32 37Q36 41 39 37" stroke="#57291d" stroke-width="1.5" fill="none" stroke-linecap="round"/>
 </g>
 <g id="closed" fill="none" stroke="#4f2b20" stroke-linecap="round" stroke-width="2.4"><path d="M10 32q7 -6 14 0M40 32q7 -6 14 0"/></g>
 <g id="open"><use href="#eye"/><use href="#eye" transform="translate(64) scale(-1 1)"/></g>
 </defs></svg>`;
}

export function actor(color, row, slot, delay = 0, stage = 1) {
  const k = skin(color, stage);
  const [base, shade, edge, ear] = coats[k];
  const seed = row * 19 + slot * 7 + color;
  return `<i class="actor" aria-hidden="true" style="--edge:${edge};--base:${base};--ear:${ear};--shade:${shade};--wait:${delay * 34}ms;--lag:-${seed * 357}ms;--pace:${3.2 + (seed % 9) * 0.23}s;--tilt:${seed % 2 ? 5 : -5}deg">
 <svg viewBox="0 0 64 72" fill="url(#fur${k})" stroke="${edge}" stroke-width="1.8" stroke-linejoin="round">
 <g class="standing">
 <path class="tail" d="M31 49 Q25 70 17 74 Q11 83 21 86 Q31 88 37 60Z"/>
 <path d="M16 28Q5 40 14 59L16 73Q20 81 25 74L28 63Q32 66 36 63L39 74Q44 81 48 73L50 59Q59 40 48 28Z"/>
 <path class="paws" d="M17 33L17 50Q22 59 26 50L26 39M47 33L47 50Q42 59 38 50L38 39"/>
 </g>
 <g class="seated">
 <path d="M11 35Q2 54 13 61Q25 70 32 65Q39 70 51 61Q62 54 53 35Z"/>
 <path d="M11 41Q14 55 28 57Q31 58 32 62Q33 58 36 57Q50 55 53 41" fill="var(--shade)" stroke-width="1"/>
 </g>
 <g class="face"><use href="#face"/><use href="#open" class="eyes"/><use href="#closed" class="blink"/></g>
 </svg></i>`;
}

export function rightSide(i, stage) {
  return stage === 1 && (i === 4 || i === 5) ? i === 4 : i % 2 === 1;
}

// Keep each target in its physical house until that specific color goes home.
export function homeSlots(history, queue) {
  const slots = queue.slice(0, 2);
  let next = 2;
  for (const { board, cleared = [] } of history) {
    for (const index of cleared) {
      const color = board[index][0];
      slots[slots.indexOf(color)] = queue[next++] ?? null;
    }
  }
  return slots;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function spark(scene, x, y, color) {
  for (let k = 0; k < 5; k++) {
    const el = document.createElement("i");
    el.className = "dust";
    el.style.cssText = `left:${x}px;top:${y}px;background:${color}`;
    scene.append(el);
    const ang = (k * 2 * Math.PI) / 5;
    el.animate(
      [
        { transform: "scale(0)" },
        { transform: "scale(1)" },
        {
          transform: `translate(${Math.cos(ang) * 22}px,${Math.sin(ang) * 17}px) scale(0) rotate(90deg)`,
        },
      ],
      { duration: 420, delay: k * 14, fill: "both" },
    ).finished.then(() => el.remove());
  }
}

export async function animateMove(
  app,
  board,
  i,
  j,
  next,
  tone,
  cleared,
  stage,
) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const scene = app.querySelector(".scene");
  scene.classList.add("moving");
  const base = scene.getBoundingClientRect();
  const shelf = (k) => scene.querySelector('[data-action="tap-' + k + '"]');
  const dest = shelf(j).getBoundingClientRect();
  const width = (base.width * 0.445) / capacity;
  const bed = isBed(j);
  const y =
    dest.bottom - base.top - (bed ? dest.height * 0.32 : base.width * 0.017);
  const x = (k) =>
    bed
      ? dest.left + dest.width / 2 - base.left
      : (rightSide(j, stage)
          ? dest.right - width * (k + 0.5)
          : dest.left + width * (k + 0.5)) - base.left;
  function lift(slot) {
    const box = slot.getBoundingClientRect();
    const el = document.createElement("div");
    const x = box.left + box.width / 2 - base.left,
      y = box.bottom - base.top;
    el.className = "traveler floating";
    el.style.cssText = `left:${x}px;top:${y}px;width:${width}px`;
    el.append(slot.querySelector(".actor"));
    scene.append(el);
    return { x, y, el };
  }
  async function fly(node, tx, ty, home = false) {
    const dx = tx - node.x,
      dy = ty - node.y;
    const h = home
      ? 0
      : Math.min(width * 1.6, Math.abs(dx) * 0.1 + width * 0.35);
    const frames = Array.from({ length: 19 }, (_, k) => {
      const t = k / 18,
        arch = 4 * t * (1 - t);
      const bend =
        Math.abs(dx) < width * 2
          ? (node.x > base.width / 2 ? -1 : 1) * width * 0.9
          : 0;
      return {
        transform: `translate(${dx * t + bend * arch}px,${dy * t - h * arch}px) scale(${home ? 1 - 0.69 * t ** 4 : 1})`,
      };
    });
    const a = node.el.animate(frames, {
      duration: home ? 410 : Math.min(390, 190 + Math.hypot(dx, dy) * 0.55),
      fill: "forwards",
    });
    await a.finished;
    if (home) {
      node.el.remove();
      return;
    }
    node.el.style.left = tx + "px";
    node.el.style.top = ty + "px";
    node.x = tx;
    node.y = ty;
    a.cancel();
    node.el.className = "traveler landed";
  }
  const source = [...shelf(i).children];
  const incoming = source.slice(next[i].length).reverse().map(lift);
  source.forEach((s) => s.classList.remove("up"));
  await Promise.all(
    incoming.map(async (node, k) => {
      await pause(82 * k);
      await fly(node, x(board[j].length + k), y);
    }),
  );
  await pause(115);
  const slots = [...scene.querySelectorAll(".target-home")];
  let upcoming = 2;
  const active = slots.map((el) => Number(el.dataset.color));
  for (const index of cleared) {
    const color = board[index][0];
    const home = slots[active.indexOf(color)];
    const r = home.getBoundingClientRect();
    const hx = r.left - base.left + r.width / 2,
      hy = r.top - base.top + r.height * 0.66;
    const group = [
      ...[...shelf(index).children].map(lift),
      ...(index === j ? incoming : []),
    ].reverse();
    home.replaceChildren();
    await Promise.all(
      group.map(async (node, k) => {
        node.el.className = "traveler landed";
        await pause(k * 82);
        node.el.className = "traveler floating";
        spark(
          scene,
          node.x,
          node.y,
          getComputedStyle(node.el.firstChild).getPropertyValue("--base"),
        );
        await pause(310 + k * 22);
        await fly(node, hx, hy, true);
        tone(530 * 2 ** (k / 12));
        spark(scene, hx, hy, "#fff087");
        home.animate([{ scale: 1.16 }, { scale: 1 }], { duration: 140 });
      }),
    );
    home.textContent = "✓";
    const arriving = board.queue[upcoming++];
    active[slots.indexOf(home)] = arriving ?? -1;
    if (arriving != null) {
      home.innerHTML = actor(arriving, 0, 0, 0, stage);
      home.firstChild.animate(
        [{ transform: "scale(.25)" }, { transform: "scale(1)" }],
        { duration: 220 },
      );
    }
    await shelf(index).animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 145,
      fill: "forwards",
    }).finished;
  }
}
