// The atlas is a four-by-four grid of transparent illustrations.
const atlas = [
  "ivory",
  "onyx",
  "white",
  "black",
  "king",
  "loss",
  "medal",
  "draw",
  "world",
  "bot",
  "friends",
  "pawn",
  "dice",
  "sand",
  "pad",
  "cup",
];
export function prize(name) {
  const n = atlas.indexOf(name);
  return `<i class="prize prize-${name}" aria-hidden="true" style="background-position:${((n % 4) * 100) / 3}% ${(Math.floor(n / 4) * 100) / 3}%"></i>`;
}

const strokes = {
  check: "M4 13l5 5L20 6",
  cross: "M6 6l12 12M18 6 6 18",
  return: "M20 11a8 8 0 1 0-2 7M20 4v7h-7",
  leave: "M10 4H4v16h6M9 12h12m-5-5 5 5-5 5",
  flag: "M5 21V4q4-3 8 0 3 2 7 0v10q-4 2-7 0-4-3-8 0",
  link: "M10 14l4-4M7 12l-2 2a4 4 0 005 6l4-4M17 12l2-2a4 4 0 00-5-6l-4 4",
  timer: "M5 3h14M5 21h14M7 3v3q0 3 5 6-5 3-5 6v3m10-18v3q0 3-5 6 5 3 5 6v3",
  draw: "M5 9h14M5 15h14",
  book: "M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14",
  chart: "M4 19V9m5 10V4m6 15v-7m5 7V7",
};
export function glyph(name) {
  return `<svg class="arena-icon" aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${strokes[name]}"/></svg>`;
}

export function award(type, headline, subline = "") {
  return `<div class="award award-${type}"><div class="award-art">${prize(type)}</div><h2>${headline}</h2>${subline ? `<p>${subline}</p>` : ""}</div>`;
}

export function duel(kind) {
  return `<div class="duel" aria-hidden="true">${prize(kind === "chess" ? "white" : "ivory")}${glyph("link")}${prize(kind === "chess" ? "black" : "onyx")}</div>`;
}
