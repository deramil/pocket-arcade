import { prize } from "./arena-art.js";
import { icon } from "./art.js";

const paths = {
  heart:
    "M20.5 5.5a5.4 5.4 0 0 0-7.6 0L12 6.4l-.9-.9a5.4 5.4 0 0 0-7.6 7.7L12 21l8.5-7.8a5.4 5.4 0 0 0 0-7.7Z",
  sound: "M4 9h4l5-4v14l-5-4H4ZM16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12",
  mute: "M4 9h4l5-4v14l-5-4H4ZM17 10l5 5m0-5-5 5",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7Z",
  puzzle:
    "M9 4a3 3 0 1 1 6 0h5v5a3 3 0 1 1 0 6v5h-5a3 3 0 0 0-6 0H4v-5a3 3 0 1 0 0-6V4Z",
};
export const symbol = (name) =>
  `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;

const logo = prize("pad");

export function lobby({
  lang,
  t,
  completed,
  total,
  num,
  languagePicker,
  sound,
  onlyFavorites,
  favorites,
  resume,
}) {
  const fa = lang === "fa";
  const heart = symbol("heart");
  const games = [
    {
      id: "ludo",
      title: fa ? "منچ" : "Ludo",
      badge: symbol("bolt") + (fa ? "جدید" : "New"),
      detail: fa ? "۲ تا ۴ نفر · آنلاین و آفلاین" : "2–4 players · Online & offline",
    },
    {
      id: "hokm",
      title: fa ? "حکم" : "Hokm",
      badge: symbol("bolt") + (fa ? "جدید" : "New"),
      detail: fa ? "۲ تا ۴ نفر · آنلاین و ربات" : "2–4 players · Online · Bots",
    },
    {
      id: "backgammon",
      title: fa ? "تخته‌نرد" : "Backgammon",
      badge: "<i></i>" + (fa ? "آنلاین" : "Online"),
      detail: fa ? "آنلاین، دونفره یا با ربات" : "Online · Local · Bot",
    },
    {
      id: "chess",
      title: fa ? "شطرنج" : "Chess",
      badge: "<i></i>" + (fa ? "آنلاین" : "Online"),
      detail: fa ? "رقابتی، دوستانه یا با ربات" : "Ranked · Friends · Bot",
    },
    {
      id: "cats",
      title: t.title,
      badge: symbol("puzzle") + (fa ? "معمایی" : "Puzzle"),
      detail: `<span>${t.cleared} <bdi dir="ltr">${num(completed)} / ${num(total)}</bdi></span><progress aria-label="${t.cleared}" value="${completed}" max="${total}"></progress>`,
    },
  ];
  const cards = games
    .filter((g) => !onlyFavorites || favorites.has(g.id))
    .map((g) => {
      const saved = favorites.has(g.id);
      const play = g.id === "backgammon" && resume ? t.resume : t.play;
      return `<section class="tile tile-${g.id}">
      <div class="game-art" aria-hidden="true"></div>
      <span class="game-badge">${g.badge}</span>
      <h2>${g.title}</h2><div class="game-info">${g.detail}</div>
      <div class="game-links">
        <button data-action="play-${g.id}" aria-label="${play} ${g.title}">${icon("play")}${play}</button>
        ${g.id === "cats" ? `<button data-action="levels" title="${t.levels}" aria-label="${t.levels}">${icon("levels")}</button>` : ""}
      </div>
      <button class="favorite" data-action="favorite-${g.id}" aria-label="${fa ? "علاقه‌مندی" : "Favorite"} ${g.title}" aria-pressed="${saved}">${heart}</button>
    </section>`;
    })
    .join("");
  return `<header><div class="arcade-logo" dir="ltr">${logo}<b>Pocket<span>Arcade</span></b></div>
      <button data-action="sound" aria-label="${t.sound}" aria-pressed="${sound}">${symbol(sound ? "sound" : "mute")}</button>${languagePicker}</header>
    <p class="arcade-tag">${fa ? "بازی‌های فکری و رقابتی" : "Board games & puzzles"}</p><nav aria-label="${t.center}">
      <button data-action="filter-all" aria-pressed="${!onlyFavorites}">${icon("levels")}${fa ? "همه بازی‌ها" : "All games"}</button>
      <button data-action="filter-favorites" aria-pressed="${onlyFavorites}">${heart}${fa ? "علاقه‌مندی‌ها" : "Favorites"}${favorites.size ? `<small>${num(favorites.size)}</small>` : ""}</button>
    </nav>
    <div class="game-list">${
      cards ||
      `<div class="empty-games">${heart}<h2>${fa ? "هنوز بازی‌ای انتخاب نکردی" : "No favorites yet"}</h2>
      <p>${fa ? "روی قلب کنار بازی بزن تا اینجا ببینیش." : "Tap the heart on a game to save it here."}</p>
      <button data-action="filter-all">${fa ? "نمایش بازی‌ها" : "Browse games"}</button></div>`
    }</div>`;
}
