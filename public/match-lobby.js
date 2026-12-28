import { prize, glyph, award } from "./arena-art.js";
import {
  matchRules,
  initialMs,
  minSeconds,
  maxSeconds,
} from "./match-settings.js";
import { clockText } from "./room-client.js";

const words = {
  fa: {
    lobby: "لابی",
    submit: "اول زمان دلخواه را ثبت کن.",
    you: "شما",
    opponent: "حریف",
    ready: "آماده",
    waiting: "در انتظار",
    start: "آماده‌ام",
    undo: "لغو آمادگی",
    leave: "ترک لابی",
    time: "زمان هر نفر",
    perRound: "زمان هر راند",
    target: "امتیاز برد",
    custom: "زمان دلخواه",
    apply: "ثبت زمان",
    minutes: "دقیقه",
    seconds: "ثانیه",
    range: "زمان باید بین ۱ دقیقه و ۲۴ ساعت باشد.",
    fixed: "زمان ثابت، بدون افزایش",
    bonus: "۱۰ ثانیه اضافه در پایان هر نوبت",
    total: "زمان شروع هر نفر",
    agreed: "با آمادگی هر دو نفر، بازی شروع می‌شود.",
    changed: "حریف تنظیمات را تغییر داد. دوباره تأیید کن.",
    pending: "منتظر آمادگی حریف",
    theirReady: "حریف آماده است.",
    again: "درخواست بازی مجدد",
    cancel: "لغو درخواست",
    accept: "قبول و ورود به لابی",
    decline: "رد درخواست",
    requested: "حریف درخواست بازی مجدد داده است.",
    sent: "درخواست ارسال شد.",
    declined: "حریف درخواست را رد کرد.",
    left: "حریف از اتاق خارج شد.",
    round: "دست",
    next: "دست بعدی",
    points: "امتیاز",
    wins: "برنده",
    results: ["", "برد عادی", "مارس", "سگ‌مارس"],
    scoring: "برد عادی ۱، مارس ۲ و سگ‌مارس ۳ امتیاز دارد.",
    carry: "زمان باقی‌مانده به دست بعدی منتقل می‌شود.",
    backgammon: "تخته‌نرد",
    chess: "شطرنج",
  },
  en: {
    lobby: "lobby",
    submit: "Apply your custom time first.",
    you: "You",
    opponent: "Opponent",
    ready: "Ready",
    waiting: "Waiting",
    start: "Ready",
    undo: "Not ready",
    leave: "Leave lobby",
    time: "Time per player",
    perRound: "Time per point",
    target: "First to",
    custom: "Custom time",
    apply: "Apply",
    minutes: "Minutes",
    seconds: "Seconds",
    range: "Choose 1 minute to 24 hours.",
    fixed: "Fixed clock • No increment",
    bonus: "+10 seconds at the end of each turn",
    total: "Starting time each",
    agreed: "The game starts when both players are ready.",
    changed: "Your opponent changed the settings. Confirm again.",
    pending: "Waiting for your opponent",
    theirReady: "Your opponent is ready.",
    again: "Request rematch",
    cancel: "Cancel request",
    accept: "Accept & enter lobby",
    decline: "Decline",
    requested: "Your opponent wants a rematch.",
    sent: "Rematch requested.",
    declined: "Your opponent declined.",
    left: "Your opponent left the room.",
    round: "Hand",
    next: "Next hand",
    points: "points",
    wins: "Winner",
    results: ["", "Single", "Gammon", "Backgammon"],
    scoring: "Single 1, gammon 2, backgammon 3.",
    carry: "Unused time carries into the next hand.",
    backgammon: "Backgammon",
    chess: "Chess",
  },
};

export function roomPanel(lang, button) {
  const t = words[lang],
    num = (n) => n.toLocaleString(lang, { useGrouping: false });
  const time = (s) => clockText(s * 1000);
  function lobby({ game: g, side }, disabled) {
    const rules = matchRules[g.kind],
      bg = g.kind === "backgammon";
    const { seconds, target } = g.settings;
    const other = side === "w" ? "b" : "w";
    const seat = (c) => `<div class="ml-seat ${g.ready[c] ? "is-ready" : ""}">
      <div class="ml-token ${c}">${prize(bg ? (c === "w" ? "ivory" : "onyx") : c === "w" ? "white" : "black")}</div><b>${c === side ? t.you : t.opponent} <bdi>#${num(g[c].id)}</bdi></b>
      <span>${g.ready[c] ? t.ready : t.waiting}</span></div>`;
    const option = (action, label, on) =>
      button(action, label, on ? "chosen" : "", disabled || on);
    const status = g.ready[side]
      ? t.pending
      : g.ready[other]
        ? t.theirReady
        : g.proposedBy === other
          ? t.changed
          : t.agreed;
    const isCustom = !rules.presets.includes(seconds);
    return `<div class="match-lobby ml-${g.kind}">
      <div class="ml-players">${seat(side)}<strong dir="ltr">VS</strong>${seat(other)}</div>
      <div class="ml-controls">
      ${
        bg
          ? `<div class="ml-label">${t.target}<small>${num(target)} ${t.points}</small></div>
        <div class="ml-options ml-target">${rules.targets.map((n) => option("target-" + n, num(n), n === target)).join("")}</div>`
          : ""
      }
      <div class="ml-label">${bg ? t.perRound : t.time}<bdi dir="ltr">${time(seconds)}</bdi></div>
      <div class="ml-options" dir="ltr">${rules.presets.map((s) => option("seconds-" + s, time(s), s === seconds)).join("")}</div>
      <details class="ml-custom" ${isCustom ? "open" : ""}><summary>${t.custom}</summary>
        <div><label>${t.minutes}<input data-minutes type="number" inputmode="numeric" min="1" max="1440" value="${Math.floor(seconds / 60)}"></label>
        <label>${t.seconds}<input data-seconds type="number" inputmode="numeric" min="0" max="59" value="${seconds % 60}"></label>
        ${button("applyTime", t.apply, "", disabled)}</div>
        <small hidden role="alert">${t.range}</small>
      </details>
      <div class="ml-total"><b>${glyph("timer")}${t.total}</b><strong dir="ltr">${bg ? time(seconds) + " × " + target + " = " : ""}${clockText(initialMs(g.settings))}</strong></div>
      <div class="ml-hint">${bg ? t.bonus + "<br>" + t.carry + "<br>" + t.scoring : t.fixed}</div></div>
      <div class="ml-status" role="status">${status}</div>
      <div class="ml-actions">${button(g.ready[side] ? "unready" : "ready", g.ready[side] ? t.undo : glyph("check") + t.start, g.ready[side] ? "ml-unready" : "ml-ready", disabled)}${button("leaveLobby", glyph("leave") + t.leave, "", disabled)}</div>
    </div>`;
  }
  function rematch({ game: g, side }, disabled) {
    const btn = (id, label, cls = "") => button(id, label, cls, disabled);
    if (g.left) return `<div class="ml-status">${t.left}</div>`;
    let message = "",
      actions;
    if (g.rematch === side) {
      message = t.sent;
      actions = btn("cancelRematch", t.cancel);
    } else if (g.rematch) {
      message = t.requested;
      actions =
        btn("acceptRematch", glyph("check") + t.accept, "ml-ready") +
        btn("declineRematch", glyph("cross") + t.decline);
    } else {
      if (g.declined && g.declined !== side) message = t.declined;
      actions = btn("rematch", glyph("return") + t.again, "ml-invite");
    }
    return `<div class="ml-rematch">${message ? `<div role="status">${message}</div>` : ""}<div class="ml-actions">${actions}</div></div>`;
  }
  function score({ game: g, side }) {
    const s = g.scores;
    const rival = side === "w" ? "b" : "w";
    const handOver = g.phase === "interval" || g.result?.reason === "off";
    const handNumber = g.hands.length + (handOver ? 0 : 1);
    return `<div class="ml-score">
      <span>${t.you} <b>${num(s[side])}</b></span>
      <small>${t.target} ${num(g.settings.target)} · ${t.round} ${num(handNumber)}</small>
      <span><b>${num(s[rival])}</b> ${t.opponent}</span>
    </div>`;
  }
  function banks({ game: g, side }, winner = g.result?.winner) {
    return (
      '<div class="ml-banks">' +
      [side, side === "w" ? "b" : "w"]
        .map(
          (c) =>
            `<div class="${c === winner ? "best" : ""}"><span>${c === side ? t.you : t.opponent}</span>${g.scores ? `<strong>${num(g.scores[c])}</strong>` : ""}<b dir="ltr" data-clock="${c}"></b></div>`,
        )
        .join("") +
      "</div>"
    );
  }
  function interval(state) {
    const { game: g, side } = state;
    const last = g.hands.at(-1);
    const title = `${t.results[last.points]} <bdi dir="ltr">+${num(last.points)}</bdi>`;
    return `${score(state)}<div class="ml-interval">${award("medal", title, t.wins + " · " + (last.winner === side ? t.you : t.opponent))}
      ${banks(state, last.winner)}
      <div class="ml-next">${glyph("timer")}${t.next} <b dir="ltr" data-next-hand></b></div></div>`;
  }
  function action(id, app, request, g) {
    const custom = app.querySelector(".ml-custom");
    if (id === "ready" && custom?.open) {
      const minutes = custom.querySelector("[data-minutes]").valueAsNumber;
      const seconds = custom.querySelector("[data-seconds]").valueAsNumber;
      if (
        minutes !== Math.floor(g.settings.seconds / 60) ||
        seconds !== g.settings.seconds % 60
      ) {
        const note = custom.querySelector("[role=alert]");
        note.textContent = t.submit;
        note.hidden = false;
        return true;
      }
    }
    if (
      [
        "ready",
        "unready",
        "leaveLobby",
        "rematch",
        "acceptRematch",
        "cancelRematch",
        "declineRematch",
      ].includes(id)
    ) {
      request({ action: id });
      return true;
    }
    if (!g || g.phase !== "lobby") return false;
    let { target, seconds } = g.settings;
    if (id.startsWith("seconds-")) seconds = Number(id.slice(8));
    else if (id.startsWith("target-")) target = Number(id.slice(7));
    else if (id === "applyTime") {
      const minutes = app.querySelector("[data-minutes]").valueAsNumber;
      const sec = app.querySelector("[data-seconds]").valueAsNumber;
      seconds = minutes * 60 + sec;
      if (
        !Number.isInteger(minutes) ||
        !Number.isInteger(sec) ||
        sec < 0 ||
        sec > 59 ||
        seconds < minSeconds ||
        seconds > maxSeconds
      ) {
        const note = custom.querySelector("[role=alert]");
        note.textContent = t.range;
        note.hidden = false;
        return true;
      }
    } else return false;
    if (seconds !== g.settings.seconds || target !== g.settings.target)
      request({ action: "settings", seconds, target });
    return true;
  }
  return {
    lobby,
    rematch,
    score,
    banks,
    interval,
    action,
    title: (kind) =>
      lang === "fa" ? t.lobby + " " + t[kind] : t[kind] + " " + t.lobby,
  };
}
