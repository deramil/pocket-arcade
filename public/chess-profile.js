import { piece } from "./chess-art.js";

const words = {
  en: {
    all: "All",
    ranked: "Online",
    bot: "Bot",
    wins: "Wins",
    losses: "Losses",
    draws: "Draws",
    games: "Completed games",
    rate: "Win rate",
    unfinished: "Unfinished",
    peak: "Peak Elo",
    chart: "Elo history",
    initial: "Starting rating",
    match: "Game",
    empty: "No ranked games yet.",
    rule: "Only ranked games change Elo.",
  },
  fa: {
    all: "همه",
    ranked: "آنلاین",
    bot: "ربات",
    wins: "برد",
    losses: "باخت",
    draws: "مساوی",
    games: "بازی کامل",
    rate: "درصد برد",
    unfinished: "ناتمام",
    peak: "بالاترین الو",
    chart: "تغییرات الو",
    initial: "امتیاز شروع",
    match: "بازی",
    empty: "هنوز بازی رتبه‌داری ثبت نشده.",
    rule: "فقط بازی‌های رتبه‌دار روی الو اثر دارن.",
  },
};

export function playerProfile(
  state,
  lang,
  t,
  num,
  league,
  button,
  publicView = false,
) {
  const l = words[lang],
    { mode, ranked, bot, ratings } = state.profile;
  const count = (k) =>
    mode === "all" ? ranked[k] + bot[k] : state.profile[mode][k];
  const keys = ["wins", "draws", "losses"];
  const completed = keys.reduce((sum, k) => sum + count(k), 0);
  const peak = ratings.reduce((max, p) => Math.max(max, p.elo), state.elo);
  const rate = completed
    ? (count("wins") / completed).toLocaleString(lang, {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "—";
  const tabs = ["all", "ranked", "bot"]
    .map((k) => button("stats-" + k, l[k], mode === k ? "active" : ""))
    .join("");
  const stats = keys
    .map((k) => `<div class="pf-${k}"><b>${num(count(k))}</b>${l[k]}</div>`)
    .join("");
  const bar = keys
    .map((k) => `<i class="pf-${k}" style="flex:${count(k)}"></i>`)
    .join("");
  return `<section class="pf-card"><article>
    <div class="pf-identity"><div class="pf-avatar">${piece("n", "w")}</div>
      <div><h2>${t.player} <bdi>#${num(state.id)}</bdi></h2><small>${league}</small></div>
      <div class="pf-elo"><b>${num(state.elo)}</b>Elo</div></div>
    <div class="ch-line pf-rank"><span>${t.rank} <b>${state.rank ? num(state.rank) : "—"}</b></span>
    <span>${l.peak} <b>${num(peak)}</b></span></div></article></section>
    <section class="pf-chart"><article><h2>${l.chart}</h2>
    ${ratings.length ? '<div class="pf-readout ch-line"></div><div class="pf-plot" dir="ltr"><svg viewBox="0 0 320 126" preserveAspectRatio="none" aria-hidden="true"></svg><input type="range" aria-label="' + l.chart + '" min="0" max="' + (ratings.length - 1) + '" value="' + (ratings.length - 1) + '"></div>' : ""}
    <p>${ratings.length ? l.rule : l.empty}</p></article></section>
    <section class="pf-summary"><article>${publicView ? `<h3>${t.live}</h3>` : `<nav>${tabs}</nav>`}
    <div class="ch-line"><span>${l.games} <b>${num(completed)}</b></span><span>${l.rate} <b>${rate}</b></span></div>
    <div class="pf-bar">${completed ? bar : ""}</div><div class="pf-counts">${stats}</div>
    ${count("unfinished") ? `<small>${l.unfinished} · ${num(count("unfinished"))}</small>` : ""}
    </article></section>`;
}

export function bindRatingChart(app, lang, num, points) {
  const slider = app.querySelector(".pf-plot input");
  if (!slider) return;
  const l = words[lang];
  const svg = app.querySelector(".pf-plot svg");
  const readout = app.querySelector(".pf-readout");
  const low = points.reduce((a, p) => Math.min(p.elo, a), Infinity);
  const high = points.reduce((a, p) => Math.max(p.elo, a), -Infinity);
  const mid = Math.round((low + high) / 2),
    gap = Math.max(10, Math.ceil((high - low) / 2) + 3);
  const x = (i) => 42 + (i * 268) / (points.length - 1);
  const y = (elo) => 56 - ((elo - mid) * 44) / gap;
  const path = points
    .map(
      (p, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(p.elo).toFixed(2),
    )
    .join(" ");
  const guides = [mid + gap, mid, mid - gap]
    .map(
      (value) => `
    <text x="34" y="${y(value) + 4}" text-anchor="end">${num(value)}</text>
    <path d="M42 ${y(value)}H310" stroke="#ffffff26" stroke-dasharray="3 4"/>`,
    )
    .join("");
  const ticks = [
    ...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]),
  ]
    .map(
      (i) =>
        `<text x="${x(i)}" y="123" text-anchor="${i === points.length - 1 ? "end" : "middle"}">${num(i)}</text>`,
    )
    .join("");
  svg.innerHTML = `<defs><linearGradient id="pf-shade" x1="0" y1="0" x2="0" y2="1">
    <stop stop-color="#b18aff" stop-opacity=".55"/><stop offset="1" stop-color="#b18aff" stop-opacity=".03"/></linearGradient></defs>
    ${guides}${ticks}<path d="${path} L310 102 H42Z" fill="url(#pf-shade)"/>
    <path d="${path}" stroke-width="2.6" stroke="#c5adff" fill="none" stroke-linejoin="round"/>
    <g class="pf-point"></g>`;
  const show = () => {
    const i = Number(slider.value),
      p = points[i];
    const date = i
      ? new Date(p.date).toLocaleDateString(lang, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "";
    const desc = i ? l.match + " " + num(i) + " · " + date : l.initial;
    const score =
      num(p.elo) +
      (i ? " (" + (p.delta > 0 ? "+" : "") + num(p.delta) + ")" : "");
    readout.innerHTML = `<span>${desc}</span><b dir="ltr">${score}</b>`;
    slider.setAttribute("aria-valuetext", desc + " · " + score);
    svg.querySelector(".pf-point").innerHTML =
      `<path d="M${x(i)} 8V102" stroke="#c0f980" stroke-dasharray="3 3"/>
    <circle cx="${x(i)}" cy="${y(p.elo)}" r="5" fill="#bbf779" stroke="#28213e" stroke-width="2"/>`;
  };
  slider.oninput = show;
  slider.onchange = (e) => e.stopPropagation();
  show();
}
