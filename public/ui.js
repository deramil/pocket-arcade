import { actor, animateMove, symbols, rightSide, homeSlots } from "./cats.js";
import { connectRooms } from "./room-client.js";
import { lobby } from "./lobby.js";
import { openBackgammon } from "./backgammon-ui.js";
import { openChess } from "./chess-ui.js";
import { openHokm } from "./hokm-ui.js";
import { openLudo } from "./ludo-ui.js";
let chess,
  ludo,
  hokm,
  backgammon,
  onlyFavorites = false;
import { room, words, fish } from "./room.js";
import { wallet, update } from "./rewards.js";
let modal = "",
  pending,
  offset = 0,
  sound = localStorage.sound !== "off",
  music = localStorage.music === "on",
  haptics = localStorage.haptics !== "off",
  audio;
function feedback(success = false) {
  if (!haptics) return;
  if (success) tg?.HapticFeedback?.notificationOccurred("success");
  else if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
  else navigator.vibrate?.(success ? 60 : 15);
}
let beat = 0;
const melody = [
  0, 4, 7, 11, 12, 7, 4, 7, -3, 0, 4, 7, 9, 4, 0, 4, -5, 0, 4, 7, 5, 4, 0, -5,
  -7, -3, 0, 2, 4, 2, 0, -3,
];
setInterval(() => {
  if (!music || document.hidden || !audio || page === "home" || retry) return;
  const note = melody[beat++ % melody.length];
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    at = audio.currentTime;
  osc.frequency.value = 261.63 * 2 ** (note / 12);
  osc.connect(gain);
  gain.connect(audio.destination);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.024, at + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.25);
  osc.start(at);
  osc.stop(at + 1.3);
}, 410);

const now = () => Date.now() + offset;
function tone(freq) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  const a = audio.createOscillator(),
    v = audio.createGain();
  a.connect(v);
  v.connect(audio.destination);
  a.frequency.value = freq;
  a.frequency.exponentialRampToValueAtTime(
    freq * 1.6,
    audio.currentTime + 0.13,
  );
  v.gain.value = 0.055;
  v.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.24);
  a.start();
  a.stop(audio.currentTime + 0.25);
}
function tick() {
  if (
    page === "room" &&
    !modal &&
    player.wallet?.last < Math.floor(now() / 86400000)
  )
    app.querySelector(".daily")?.classList.add("alert");
  const el = modal === "daily" && app.querySelector("time");
  if (el) {
    if (player.wallet.last < Math.floor(now() / 86400000)) {
      render();
      return;
    }
    el.textContent = new Date(86400000 - (now() % 86400000))
      .toISOString()
      .slice(11, 19);
  }
}
setInterval(tick, 1000);
function transact(action, item) {
  sync({ action, item }, () => {
    modal =
      action === "equip"
        ? "shop"
        : player.earned
          ? "reward"
          : action === "bank"
            ? "bank"
            : "daily";
    tone(760);
  });
}
import {
  replay,
  solve,
  stuck,
  moveSize,
  asleep,
  isBed,
  maxShelves,
  organize,
  addShelf,
  sortUses,
  SORT,
  EXTRA,
  level,
  move,
  won,
  group,
  total,
} from "./game.js";
import { strings, languages } from "./lang.js";
import { toolIcon, icon } from "./art.js";
const app = document.querySelector("main"),
  tg = window.Telegram?.WebApp,
  auth = tg?.initData;
const launch = new URL(location.href);
const startParam =
  new URLSearchParams(auth).get("start_param") ||
  launch.searchParams.get("tgWebAppStartParam");
let invite, inviteKind, network, notice;
function readInvite(hash, initial) {
  const values = new URLSearchParams(hash.slice(1));
  for (const kind of ["chess", "backgammon", "hokm", "ludo"]) {
    const token =
      values.get(kind + "Invite") ||
      (initial &&
        (launch.searchParams.get(kind + "Invite") ||
          (startParam?.startsWith(kind + "_")
            ? startParam.slice(kind.length + 1)
            : null)));
    if (/^[a-f0-9]{48}$/.test(token)) return { kind, token };
  }
}
const entry = readInvite(location.hash, true);
if (entry) {
  invite = entry.token;
  inviteKind = entry.kind;
}
window.addEventListener("hashchange", () => {
  const link = readInvite(location.hash, false);
  if (!link || busy || retry) return;
  if (page === link.kind)
    ({ chess, backgammon, hokm, ludo })[page].openInvite(link.token);
  else if (page === "home") {
    invite = link.token;
    page = link.kind;
    render();
  }
});
function showNotice(data) {
  notice = data;
  if (page !== "home") return;
  app.querySelector(".room-notices")?.remove();
  const nav = app.querySelector("nav");
  if (!nav) return;
  const container = document.createElement("div");
  container.className = "room-notices";
  const fa = player.lang === "fa";
  for (const kind of data.active ? [data.active] : data.invitations) {
    const name = {
      ludo: fa ? "منچ" : "Ludo",
      hokm: fa ? "حکم" : "Hokm",
      chess: fa ? "شطرنج" : "Chess",
      backgammon: fa ? "تخته‌نرد" : "Backgammon",
    }[kind];
    const title = data.active
      ? fa
        ? "بازگشت به اتاق"
        : "Return to room"
      : fa
        ? "درخواست بازی"
        : "Game invitation";
    container.innerHTML += btn(
      "play-" + kind,
      icon("play") + title + " · " + name,
    );
  }
  nav.before(container);
}
tg?.ready();
tg?.expand();
const playerKey = auth ? (tg.initDataUnsafe?.user?.id ?? "telegram") : "guest";
const bgKey = "backgammon:v1:" + playerKey;
const favoriteKey = "favorites:" + playerKey;
const gamePages = {
  ludo: "ludo",
  chess: "chess",
  cats: "room",
  backgammon: "backgammon",
  hokm: "hokm",
};
const favorites = new Set(
  (localStorage.getItem(favoriteKey) || "")
    .split(",")
    .filter((id) => Object.hasOwn(gamePages, id)),
);
let player = { lang: "en", completed: 0 },
  page = "home",
  levelsFrom = "home",
  stage,
  board,
  history,
  selected,
  info,
  guide,
  message = "",
  busy = false,
  retry,
  winReward = 0;
const btn = (action, label, cls = "", disabled = false, title = "") =>
  `<button data-action="${action}" class="${cls}" ${title ? `aria-label="${title}" title="${title}"` : ""} ${disabled ? "disabled" : ""}>${label}</button>`;
async function sync(data = {}, after = () => {}) {
  busy = true;
  try {
    if (auth) {
      let res = await fetch("/api", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ auth, ...data }),
      });
      if (!res.ok) throw Error();
      player = await res.json();
      offset = player.now - Date.now();
    } else {
      if (sessionStorage.arcadeTelegram) throw Error();
      try {
        player = JSON.parse(localStorage.arcade || JSON.stringify(player));
      } catch {
        player = { lang: "en", completed: 0 };
      }
      if (data.lang) player.lang = data.lang;
      Object.assign(
        player,
        update(
          wallet(player.wallet, player.completed),
          data.stage > player.completed ? "win" : data.action,
          data.item,
        ),
      );
      if (data.stage) player.completed = Math.max(player.completed, data.stage);
      localStorage.arcade = JSON.stringify(player);
    }
    retry = null;
    after();
  } catch {
    retry = () => sync(data, after);
  }
  busy = false;
  render();
}
const saveKey = (n) => "cat-sort:v3:" + playerKey + ":" + n;
function persist() {
  const key = saveKey(stage);
  if (!history.length || won(board)) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(history.map((h) => h.pair)));
}
let picking = false;
const routes = new WeakMap();
function remaining() {
  return sortUses - history.filter((h) => h.pair[0] === SORT).length;
}
function toolMove(next, pair) {
  history.push({ board, pair });
  board = next;
  selected = guide = null;
  picking = false;
  message = pair[0] === EXTRA ? "added" : "";
  tone(610);
  feedback();
}
async function sortShelf(j) {
  const next = organize(board, j);
  if (!next || !remaining()) return;
  busy = true;
  try {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const slots = [
        ...app.querySelector('[data-action="tap-' + j + '"]').children,
      ];
      const dest = next[j].slice();
      await Promise.all(
        slots.map((slot, k) => {
          const index = dest.indexOf(board[j][k]);
          dest[index] = null;
          const dx =
            slots[index].getBoundingClientRect().left -
            slot.getBoundingClientRect().left;
          return slot.animate(
            [
              { transform: "none" },
              {
                transform:
                  "translate(" + dx / 2 + "px,-" + (dx > 0 ? 34 : 14) + "px)",
                filter: "brightness(1.4)",
              },
              { transform: "translateX(" + dx + "px)" },
            ],
            {
              duration: 380,
              delay: k * 32,
              easing: "ease-in-out",
              fill: "forwards",
            },
          ).finished;
        }),
      );
    }
    toolMove(next, [SORT, j]);
  } finally {
    busy = false;
  }
}
function start(n, restart = false) {
  modal = "";
  stage = n;
  info = level(n);
  board = info.board;
  routes.set(board, info.solution);
  history = [];
  if (!restart) {
    try {
      const past = [];
      const saved = replay(
        n,
        JSON.parse(localStorage.getItem(saveKey(n))),
        past,
      );
      if (saved && !won(saved)) {
        history = past;
        board = saved;
        if (
          past.every(({ pair }, i) => String(pair) === String(info.solution[i]))
        )
          routes.set(board, info.solution.slice(past.length));
      }
    } catch {
      localStorage.removeItem(saveKey(n));
    }
  }
  picking = false;
  selected = guide = null;
  page = "board";
  message = "";
}
async function tap(j) {
  if (picking) return sortShelf(j);
  if (board.parcel === j) {
    message = "parcel";
    return;
  }
  if (asleep(board[j])) {
    message = "sleeping";
    return;
  }
  message = "";
  guide = null;
  if (selected == null || selected === j) {
    selected = selected === j || !board[j].length ? null : j;
    return;
  }
  const cleared = [];
  let next = move(board, selected, j, cleared);
  if (!next) {
    if (board[j].at(-1) !== board[selected].at(-1)) selected = j;
    message = "invalid";
    return;
  }
  const route = routes.get(board);
  if (route?.[0]?.[0] === selected && route[0][1] === j)
    routes.set(next, route.slice(1));
  busy = true;
  try {
    tone(next[j] ? 390 : 770);
    await animateMove(app, board, selected, j, next, tone, cleared, stage);
  } finally {
    busy = false;
  }
  history.push({ board, pair: [selected, j], cleared });
  board = next;
  selected = guide = null;
  feedback();
  if (won(board)) {
    sync({ stage, moves: history.map((h) => h.pair) }, () => {
      persist();
      winReward = player.earned;
      page = "win";
      feedback(true);
    });
  }
}
function back() {
  if (busy) return;
  if (page === "chess") return chess.back();
  if (page === "hokm") return hokm.back();
  if (page === "ludo") return ludo.back();
  if (page === "backgammon") return backgammon.back();
  if (modal) {
    modal = modal === "offer" ? "shop" : "";
    render();
    return;
  }
  if (page === "levels") {
    page = levelsFrom;
    render();
    return;
  }
  if (page === "board" && picking) {
    picking = false;
    message = "";
    render();
    return;
  }
  page = page === "room" || page === "home" ? "home" : "room";

  render();
}
tg?.BackButton?.onClick(back);
app.onclick = async (e) => {
  let action = e.target.closest("button")?.dataset.action;
  if (!action || busy) return;
  let [key, id] = action.split("-");
  if (window.AudioContext && (music || key === "music")) {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  }
  if (
    page === "board" &&
    history.length >= 1500 &&
    ["tap", "organize", "extra"].includes(key)
  ) {
    message = "limit";
    render();
    return;
  }
  switch (key) {
    case "home":
      modal = "";
      page = "home";

      break;
    case "back":
    case "close":
      back();
      return;
    case "shop":
    case "bank":
    case "daily":
    case "album":
    case "settings":
      picking = false;
      message = "";
      modal = key;
      tone(490);
      break;
    case "offer":
      pending = id;
      modal = "offer";
      break;
    case "sound":
      sound = !sound;
      localStorage.sound = sound ? "on" : "off";
      tone(550);
      break;
    case "equip":
      transact("equip", id);
      return;
    case "claim":
      transact("claim");
      return;
    case "collect":
      transact("bank");
      return;
    case "music":
      music = !music;
      localStorage.music = music ? "on" : "off";
      break;
    case "haptics":
      haptics = !haptics;
      localStorage.haptics = haptics ? "on" : "off";
      feedback();
      break;
    case "play":
      page = gamePages[id];
      window.scrollTo(0, 0);
      break;
    case "filter":
      onlyFavorites = id === "favorites";
      break;
    case "favorite":
      if (favorites.has(id)) favorites.delete(id);
      else favorites.add(id);
      localStorage.setItem(favoriteKey, [...favorites].join(","));
      feedback();
      break;
    case "levels":
      levelsFrom = page;
      page = "levels";
      break;
    case "level":
      start(+id);
      break;
    case "restart":
      start(stage, true);
      break;
    case "tap":
      await tap(+id);
      break;
    case "organize":
      selected = guide = null;
      picking =
        !picking && remaining() > 0 && board.some((_, i) => organize(board, i));
      message = picking ? "pick" : message === "pick" ? "" : "sorted";
      tone(430);
      break;
    case "extra": {
      const next = addShelf(board, info.perches);
      if (next) toolMove(next, [EXTRA, 0]);
      else message = "full";
      break;
    }
    case "undo":
      tone(330);
      if (history.length) board = history.pop().board;
      selected = guide = null;
      message = "";
      break;
    case "hint": {
      modal = "";
      const route = routes.get(board) ?? solve(board);
      if (route) routes.set(board, route);
      const step = route?.[0];
      selected = guide = null;
      if (step) {
        selected = step[0];
        guide = step[1];
        message = "guide";
      } else message = "noHint";
      break;
    }
    case "retry":
      retry();
      return;
  }
  render();
};
app.onchange = (e) => {
  if (!busy && e.target.matches("select")) sync({ lang: e.target.value });
};
function render() {
  let { lang, completed } = player,
    t = { ...strings(lang), ...words.en, ...words[lang] },
    num = (n) => n.toLocaleString(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  if (tg?.BackButton)
    page === "home" ? tg.BackButton.hide() : tg.BackButton.show();
  const languagePicker = `<label>${icon("world")}${lang === "en" ? "EN" : t.name}<select aria-label="${t.language}">${Object.entries(
    languages,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === lang ? "selected" : ""}>${v.name}</option>`,
    )
    .join("")}</select></label>`;
  let top = `<header>${btn("back", icon("back") + t.back, "back")}${languagePicker}</header>`;
  let content = "";
  app.className = retry ? "" : "view-" + page;
  if (!retry) network ??= connectRooms(auth, showNotice);
  if ((page === "hokm" || page === "ludo") && !retry) {
    const options = {
      lang,
      network,
      invite,
      feedback,
      key: page + ":v1:" + playerKey,
      sound: () => sound,
      toggleSound() {
        sound = !sound;
        localStorage.sound = sound ? "on" : "off";
      },
      audioContext() {
        if (!sound || !window.AudioContext) return;
        audio ??= new AudioContext();
        if (audio.state === "suspended") audio.resume().catch(() => {});
        return audio;
      },
      exit() {
        page = "home";
        render();
      },
    };
    if (page === "hokm") hokm = openHokm(app, options);
    else ludo = openLudo(app, options);
    invite = null;
    return;
  }
  if (page === "backgammon" && !retry) {
    backgammon = openBackgammon(app, {
      lang,
      audioContext() {
        if (!sound || !window.AudioContext) return;
        audio ??= new AudioContext();
        if (audio.state === "suspended") audio.resume().catch(() => {});
        return audio;
      },
      key: bgKey,
      network,
      invite,
      online:
        notice?.active === "backgammon" ||
        notice?.invitations.includes("backgammon"),
      tone,
      feedback,
      exit: () => {
        page = "home";
        render();
      },
    });
    invite = null;
    return;
  }
  if (page === "chess" && !retry) {
    chess = openChess(app, {
      lang,
      auth,
      network,
      invite,
      exit: () => {
        page = "home";
        render();
      },
      moved: () => {
        tone(390);
        feedback();
      },
    });
    invite = null;
    return;
  }
  const w = player.wallet;

  const drawRoom = () =>
    room({
      t,
      num,
      w,
      btn,
      total,
      completed,
      now: now(),
      modal,
      pending,
      earned: player.earned,
      sound,
      page,
      languagePicker,
      music,
      haptics,
      resume: !!localStorage.getItem(saveKey(Math.min(total, completed + 1))),
    });
  if (retry) {
    app.innerHTML =
      "<article>" + t.error + btn("retry", t.retry, "primary") + "</article>";
    return;
  }
  if (page === "room") {
    app.innerHTML = drawRoom();
    tick();
    return;
  }
  if (page === "home") {
    app.innerHTML = lobby({
      lang,
      t,
      completed,
      total,
      num,
      languagePicker,
      sound,
      onlyFavorites,
      favorites,
      resume: !!localStorage.getItem(bgKey),
    });
    if (notice) showNotice(notice);
    return;
  } else if (page === "levels") {
    content = `<h1 class="cat-title">${t.levels}<i class="cat-walk" aria-hidden="true"></i></h1><div class="grid">${Array.from({ length: total }, (_, i) => btn("level-" + (i + 1), i > completed ? icon("lock") : num(i + 1) + (i < completed ? " ✓" : ""), i === completed ? "primary" : "", i > completed)).join("")}</div>`;
  } else if (page === "board") {
    if (!won(board)) persist();
    const blocked = stuck(board);
    const intro = stage === 1 && !history.length && !picking;
    const status = picking
      ? t.pick
      : blocked
        ? t.stuck
        : message
          ? t[message]
          : intro
            ? selected == null
              ? t.choose
              : t.place
            : stage === 1 && history.length === 1
              ? t.help
              : "";
    const columns = [[], [], []];
    const slots = homeSlots(history, info.board.queue);
    const homes = slots
      .map(
        (color, k) =>
          `<div class="target-home ${color === null ? "vacant" : ""}" data-color="${color ?? -1}">${color === null ? "" : actor(color, k, 0, 0, stage)}</div>`,
      )
      .join("");
    board.forEach((row, i) => {
      if (!row) return;
      const bed = isBed(i);
      const count = selected == null ? 0 : moveSize(board, selected, i);
      const classes = [bed ? "bed" : "shelf"];
      if (i === info.perches && !bed) classes.push("bonus");
      if (selected === i) classes.push("selected");
      if (guide === i) classes.push("guide");
      if (count) classes.push("target");
      if (i === board.parcel) classes.push("parcel");
      if (asleep(row)) classes.push("sleeping");
      if (intro && (selected == null ? i === 2 : selected === 2 && i === 4))
        classes.push("tutorial");
      const first = row.length - group(row);
      const kittens =
        board.parcel === i
          ? ""
          : row
              .map((color, k) => {
                const up = selected === i && k >= first;
                return (
                  '<span class="' +
                  (up ? "up" : "") +
                  '">' +
                  actor(color, i, k, up ? row.length - 1 - k : 0, stage) +
                  "</span>"
                );
              })
              .join("");
      const label =
        (bed ? t.bed : t.shelf) +
        " " +
        num(bed ? i - maxShelves + 1 : i + 1) +
        (count ? " · " + t.transfer.replace("{n}", num(count)) : "");
      const column = bed ? 2 : Number(rightSide(i, stage));
      columns[column].push(
        `<button ${picking && !organize(board, i) ? "disabled" : ""} aria-label="${label}" aria-pressed="${selected === i}" data-action="tap-${i}" class="${classes.join(" ")}">${kittens}</button>`,
      );
    });
    const toolbar = ["undo", "organize", "extra"]
      .map((key) => {
        const used =
          key === "extra" && history.some((h) => h.pair[0] === EXTRA);
        const full = key === "extra" && info.perches === maxShelves;
        const count = remaining();
        const badge = used
          ? "✓"
          : full
            ? "—"
            : key === "organize" && count < sortUses
              ? num(count)
              : t.free;
        const name = key === "organize" && picking ? t.cancel : t[key];
        return btn(
          key,
          toolIcon(key) +
            '<span dir="auto">' +
            name +
            "</span><b>" +
            badge +
            "</b>",
          "tool",
          (key === "undo" && (!history.length || picking)) ||
            (key === "organize" && !count) ||
            (key === "extra" && (used || full || picking)),
          name,
        );
      })
      .join("");
    content = `${symbols()}<div class="row"><h2>${t.level} ${num(stage)}</h2><b>${t.moves} · ${num(history.length)}</b></div>
<div class="scene ${w.theme} ${stage === 1 ? "first-stage" : ""}"><div class="homes" dir="ltr">${homes}<button class="hint-home" data-action="hint" aria-label="${t.hint}">?</button></div>
<div class="board ${picking ? "picking" : ""}" dir="ltr"><div class="side">${columns[0].join("")}</div><div class="side right">${columns[1].join("")}</div>
<div class="beds">${columns[2].join("")}</div></div></div>
<p role="status">${busy ? "…" : status}</p><footer dir="ltr">${toolbar}</footer>`;
  } else
    content = `<section><div class="celebrate"><i class="cat-box" aria-hidden="true"></i></div><article class="win">${winReward ? "<h2>" + fish + " +" + num(winReward) + "</h2>" : ""}<h2>${stage === total ? t.done : t.win}</h2><p>${t.level} ${num(stage)} · ${num(history.length)} ${t.moves}</p>${stage < total ? btn("level-" + (stage + 1), t.next, "primary") : ""}${btn("back", t.room)}</article></section>`;
  if (page === "board")
    top =
      "<header>" +
      btn("back", icon("back"), "back", false, t.back) +
      '<b class="cash">' +
      fish +
      num(w.coins) +
      "</b>" +
      btn("settings", "⚙", "gear", false, t.settings) +
      "</header>";
  const moving = app.querySelector(".scene.moving");
  const rects = new Map(
    Array.from(moving?.querySelectorAll(".shelf") ?? [], (el) => [
      el.dataset.action,
      el.getBoundingClientRect().top,
    ]),
  );
  app.innerHTML = top + content + (modal ? drawRoom() : "");
  if (moving && page === "board") {
    for (const row of app.querySelectorAll(".shelf")) {
      const delta =
        rects.get(row.dataset.action) - row.getBoundingClientRect().top;
      if (delta)
        row.animate(
          [{ translate: "0 " + delta + "px" }, { translate: "0 0" }],
          { duration: 245, easing: "ease-out" },
        );
    }
    const opened = moving.querySelector(".parcel");
    if (opened && board.parcel == null) {
      const row = app.querySelector(
        '[data-action="' + opened.dataset.action + '"]',
      );
      row
        ?.querySelectorAll(".actor")
        .forEach((el, k) =>
          el.animate(
            [
              { opacity: 0, transform: "scale(.4)" },
              { opacity: 1, transform: "translateY(-28%)" },
              { transform: "none" },
            ],
            { delay: k * 42, duration: 270, fill: "both" },
          ),
        );
    }
  }
  tick();
}
sync({}, () => {
  if (invite) page = inviteKind;
});
