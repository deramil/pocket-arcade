import {
  startLudo,
  playLudo,
  botLudo,
  automaticLudo,
  ludoMoves,
  colorOf,
  partner,
  HOME,
} from "./ludo.js";
import {
  ludoBoard,
  die,
  animateLudo,
  celebrate,
  nearbyPiece,
  bindPieceTouches,
  turnBoard,
} from "./ludo-board.js";
import { boardSounds } from "./backgammon-sound.js";
import { clearInvite, clockText } from "./room-client.js";
import { icon } from "./art.js";
import { prize, glyph } from "./arena-art.js";
import { symbol } from "./lobby.js";

export function openLudo(app, options) {
  const { lang, network, key } = options;
  if (network && navigator.serviceWorker) {
    localStorage.ludoLanguage = lang;
    sessionStorage.ludoKey = key;
    navigator.serviceWorker.register("/ludo-sw.js").catch(() => {});
  }
  const t = (fa, en) => (lang === "fa" ? fa : en);
  const num = (n) => n.toLocaleString(lang, { useGrouping: false });
  const names = t(
    ["قرمز", "سبز", "زرد", "آبی"],
    ["Red", "Green", "Yellow", "Blue"],
  );
  const title = t("منچ", "Ludo"),
    cancel = t("انصراف", "Cancel"),
    leave = t("خروج", "Leave");
  const modeName = (m) =>
    m === "classic" ? t("کلاسیک", "Classic") : t("پیشرفته", "Advanced");
  const count = (n) => t(num(n) + " نفره", num(n) + " players");
  const btn = (action, text, cls = "", attrs = "") =>
    `<button data-ld="${action}" class="${cls}" ${attrs}>${text}</button>`;
  const pressed = (v) => 'aria-pressed="' + v + '"';
  const hero = '<img class="ld-hero" src="/ludo.webp" alt="">';
  const controller = new AbortController();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let n = 4,
    mode = "classic",
    teams = false,
    local,
    saved,
    remote,
    preview,
    dialog = "",
    issue = "",
    skew = 0,
    lost = !network,
    pending = false,
    boost = false,
    turnTimer,
    motionTimer,
    locked = false,
    playSound;
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (
      data?.board?.winner === null &&
      [2, 3, 4].includes(data.n) &&
      data.board.pieces?.length === data.n &&
      data.board.pieces.every((row) => Array.isArray(row) && row.length === 4)
    )
      saved = data;
  } catch {}
  const channel = network?.open("ludo", lang, {
    update,
    refresh: () => call("status"),
    offline() {
      lost = true;
      if (!local) render();
    },
  });
  const current = () => local || remote?.game;
  const onlineReady = () => remote && !lost && !remote.other;
  const playerName = (g, s) => {
    const color = names[colorOf(g.n, s)];
    if (g.local && !g.bots) return color;
    if (g.seat === s) return t("شما", "You");
    if (g.seats?.[s]) return '<bdi dir="ltr">#' + num(g.seats[s]) + "</bdi>";
    return g.phase === "lobby"
      ? t("خالی", "Open")
      : t("ربات", "Bot") + " " + color;
  };
  function sound(kind, delay) {
    if (options.sound()) playSound?.(kind, delay);
  }
  function tick() {
    const time = app.querySelector("time");
    if (time)
      time.textContent = clockText(current().deadline - Date.now() - skew);
  }
  const clock = setInterval(tick, 250);
  const errors = {
    busy: t(
      "اول از اتاق آنلاین قبلی خارج شو.",
      "Leave your other online room first.",
    ),
    invalidLink: t(
      "لینک اتاق معتبر نیست یا اتاق پر شده.",
      "This link has expired or the room is full.",
    ),
    stale: t("وضعیت بازی تغییر کرد.", "Game updated. Check your turn."),
    invalid: t("این حرکت مجاز نیست.", "That action is unavailable."),
    expired: t(
      "اتاق بسته شد یا زمانت تمام شد.",
      "Room closed or your seat timed out.",
    ),
    storage: t("ذخیره روی دستگاه ممکن نیست.", "Device storage unavailable."),
  };

  const teamLabel = t("یاری", "Teams");
  const pairName = (s) => names[s] + t(" و ", " & ") + names[partner(s)];
  const pairing = `<div class="ld-pairing">${[0, 1].map((s) => `<span><i class="ld-c${s}"></i><i class="ld-c${partner(s)}"></i>${pairName(s)}</span>`).join("<b>" + t("مقابل", "vs") + "</b>")}</div>`;
  function menu() {
    const disabled = onlineReady() ? "" : "disabled";
    const option = (a, p, label, online = false) =>
      btn(
        a,
        prize(p) + "<span>" + label + '</span><b aria-hidden="true">›</b>',
        "ld-option",
        online ? disabled : "",
      );
    if (preview)
      return `<div class="ld-stack ld-centerpage">${hero}<h2>${t("دعوت به منچ", "Ludo invitation")}</h2><p>${t("میزبان", "Host")} <bdi dir="ltr">#${num(preview.host)}</bdi> · ${count(preview.n)} · ${modeName(preview.mode)}${preview.teams ? " · " + teamLabel : ""}</p>${preview.teams ? pairing : ""}${btn("accept", t("پیوستن به اتاق", "Join room"), "ld-mint", disabled)}${btn("back", cancel)}</div>`;
    return `<div class="ld-stack ld-menu ${n === 4 ? "ld-four" : ""}">${hero}
      <div class="ld-panel"><h3>${t("تعداد بازیکنان", "Players")}</h3>
      <footer>${[2, 3, 4].map((i) => btn("size:" + i, count(i), "", pressed(i === n))).join("")}</footer>
      <h3>${t("حالت بازی", "Game mode")}</h3>
      <footer>${["classic", "advanced"].map((m) => btn("mode:" + m, modeName(m), "", pressed(m === mode))).join("")}</footer>
      ${
        n === 4
          ? `<h3>${t("نوع بازی", "Play style")}</h3>
      <footer>${btn("style:solo", t("تکی", "Free-for-all"), "", pressed(!teams))}${btn("style:teams", teamLabel, "", pressed(teams))}</footer>`
          : ""
      }
      ${teams ? pairing : `<small>${mode === "advanced" ? t("ستارهٔ امن، جایزهٔ زدن و یک بار قدرت ۲+", "Safe stars, capture bonus and one +2 boost") : t("با ۶ شروع کن و دوباره تاس بریز.", "Roll a six to start and roll again.")}</small>`}</div>
      ${saved ? btn("resume", t("ادامهٔ بازی آفلاین", "Resume offline") + " · " + count(saved.n) + (saved.teams ? " · " + teamLabel : ""), "ld-mint") : ""}
      ${option("local", "dice", t("دورهمی روی یک دستگاه", "Pass & play"))}
      ${option("bots", "bot", t("بازی با ربات", "Play with bots"))}
      ${option("join", "world", t("حریف تصادفی آنلاین", "Random online match"), true)}
      ${option("create", "friends", t("اتاق دوستان", "Play with friends"), true)}
      ${btn("help", glyph("book") + t("راهنمای بازی", "How to play"), "ld-violet")}
      ${!remote && !lost ? "<small>" + t("اتصال به سرور…", "Connecting…") + "</small>" : ""}
    </div>`;
  }

  function lobby(g) {
    const filled = g.seats.filter(Boolean).length;
    const url =
      (remote.linkBase || location.origin + "/#ludoInvite=") + g.token;
    return `<div class="ld-stack ld-centerpage">
      ${g.search ? '<div class="ld-radar">' + prize("world") + "</div>" : hero}
      <h2>${g.search ? t("در جست‌وجوی حریف…", "Finding players…") : t("اتاق دوستان", "Friends room")}</h2>
      <p>${modeName(g.mode)} · ${count(g.n)}</p>${g.teams ? pairing : ""}
      <div class="ld-seats">${g.seats.map((id, s) => `<div class="ld-c${colorOf(g.n, s)} ${id ? "" : "vacant"}"><i></i>${playerName(g, s)}</div>`).join("")}</div>
      <b role="status">${t(num(filled) + " نفر از " + num(g.n) + " نفر آماده‌اند", num(filled) + " of " + num(g.n) + " ready")}</b>
      ${g.token ? `<p>${g.teams && !g.seats[2] ? t("اول لینک را برای یارت بفرست. اولین نفر یار تو می‌شود.", "Invite your partner first. The first guest joins your team.") : t("همین لینک را برای همهٔ دوستانت بفرست.", "Share this link with all your friends.")}</p><input readonly dir="ltr" aria-label="${t("لینک دعوت", "Invite link")}" value="${url}">${btn("copy", glyph("link") + t("کپی لینک دعوت", "Copy invite link"), "ld-violet")}${btn("fill", t("تکمیل با ربات و شروع", "Fill with bots & start"), "ld-mint")}` : ""}
      <small>${t("با پر شدن اتاق بازی شروع می‌شود.", "Play starts when the room fills.")} ${g.search ? "" : "<time dir=ltr></time>"}</small>
      ${btn("leave", g.search ? cancel : leave)}
      </div>`;
  }

  function info() {
    if (dialog === "help")
      return `<div class="ld-stack ld-rules">${hero}<h2>${t("راهنمای منچ", "How to play")}</h2>
      <div class="ld-panel"><h3>${modeName("classic")}</h3>
      <p>${t("با هر ۶ یک مهره به خانهٔ شروع بیاور یا مهره‌ای را حرکت بده و دوباره تاس بریز. هر چهار مهره می‌توانند روی خانهٔ شروع جمع شوند. اگر فقط یک راه داشته باشی، حرکت خودکار است. در غیر این صورت روی مهرهٔ روشن بزن.", "On a six, enter a piece or move one, then roll again. All four pieces can share your start. A single move plays automatically. Otherwise tap a glowing piece.")}</p>
      <p>${t("در هر دو حالت فقط روی خانهٔ شروع رنگ خودت می‌توانی بایستی. از شروع رنگ‌های دیگر فقط رد شو. در مسیر ساعت‌گرد با فرود روی مهرهٔ حریف آن را به پایگاه برگردان. هر چهار مهره را با عدد دقیق به جام برسان.", "In both modes, only your colour may land on your start. Count other starts as steps and pass over them. Move clockwise, capture by landing on a rival and reach the cup with all four pieces by exact count.")}</p></div>
      <div class="ld-panel"><h3>${modeName("advanced")}</h3>
      <p>${t("روی ستاره‌ها رنگ‌های مختلف امن‌اند. زدن یک مهره هم تاس جایزه دارد. هر بازیکن یک بار می‌تواند پس از تاس، ۲ خانه بیشتر با مهره‌ای در مسیر حرکت کند. پیش از انتخاب مهره، قدرت را روشن کن.", "Different colours can share safe stars. Captures also earn a bonus roll. Once per game, each player can add two steps to an active piece. Toggle +2 before choosing the piece.")}</p></div>
      <div class="ld-panel"><h3>${t("یاری چهارنفره", "Four-player teams")}</h3>${pairing}
      <p>${t("یارها همدیگر را نمی‌زنند. اگر کنار هم در یک خانه باشند، حریف فقط می‌تواند از آن خانه رد شود. با رسیدن هر چهار مهره‌ات به جام، نوبتت رد می‌شود. اولین تیمی که هر هشت مهره را به جام برساند برنده است.", "Partners can share a square without capturing each other. Rivals can pass over a pair but cannot land on it. Once your four pieces finish, your turns are skipped. The first team with all eight home wins.")}</p></div>
      <p>${t("آنلاین برای تاس و انتخاب مهره هر کدام ۳۰ ثانیه فرصت داری. ربات به‌جای تو بازی می‌کند و پس از دو نوبت بی‌پاسخ جای تو را می‌گیرد.", "Online, you have 30 seconds each to roll and move. A bot plays missed turns and takes your seat after two consecutive misses.")}</p>
      ${btn("back", t("فهمیدم", "Got it"), "ld-mint")}</div>`;
    const replace = dialog.startsWith("replace");
    return `<div class="ld-stack ld-centerpage">${hero}<h2>${replace ? t("بازی جدید؟", "Start over?") : t("خروج از بازی؟", "Leave game?")}</h2>
      <p>${replace ? t("بازی ذخیره‌شده جایگزین می‌شود.", "This replaces your saved game.") : local ? t("بعداً از همین‌جا ادامه می‌دهی.", "Resume from this turn later.") : t("ربات جای تو را می‌گیرد.", "A bot will take your seat.")}</p>
      ${btn(replace ? "replace" : "leave", replace ? t("بازی جدید", "New game") : local ? t("ذخیره و خروج", "Save & leave") : leave, "ld-mint")}${btn("back", cancel, "ld-violet")}</div>`;
  }

  const score = (g, s) =>
    '<bdi dir="ltr">' +
    num(g.board.pieces[s].filter((d) => d === HOME).length) +
    " / " +
    num(4) +
    "</bdi>";
  function results(g) {
    const winner = g.board.winner;
    const winners = g.teams ? [winner % 2, partner(winner % 2)] : [winner];
    const seats = [
      ...winners,
      ...g.board.pieces.map((_, s) => s).filter((s) => !winners.includes(s)),
    ];
    const headline = g.teams
      ? pairName(winners[0]) + t(" برنده شدند!", " won!")
      : playerName(g, winner) +
        " " +
        t(winner === g.seat ? "برنده شدی!" : "برنده شد!", "won!");
    return `<div class="ld-stack ld-centerpage ld-results">${prize("cup")}
      <h2>${headline}</h2>
      ${seats.map((s) => `<div class="ld-player ld-c${colorOf(g.n, s)} ${winners.includes(s) ? "active" : ""}"><i></i>${playerName(g, s)}${score(g, s)}</div>`).join("")}
      ${local ? btn("again", icon("restart") + t("دوباره بازی کن", "Play again"), "ld-mint") : ""}${btn("leave", t("بازگشت به منو", "Back to menu"), "ld-violet")}</div>`;
  }

  function pieceLabel(color, d, move) {
    const position =
      d < 0
        ? t("در پایگاه", "in the yard")
        : t(
            "تا خانه " + num(HOME - d) + " قدم",
            num(HOME - d) + " steps from home",
          );
    const action = !move
      ? ""
      : move.capture
        ? t("، زدن حریف", ", capture")
        : move.to === HOME
          ? t("، پایان", ", finish")
          : t("، حرکت", ", move");
    return names[color] + " · " + position + action;
  }
  function table(g, view) {
    const b = g.board,
      seat = b.turn,
      c = colorOf(g.n, seat),
      last = b.last;
    const own = (g.local && !g.bots) || seat === g.seat;
    const moves = own ? ludoMoves(b) : [];
    const normal = moves.some((m) => !m.boost),
      powered = moves.some((m) => m.boost);
    if (!powered) boost = false;
    else if (!normal) boost = true;
    const choices = moves.filter((m) => m.boost === boost);
    const player = (offset) => {
      const color = (view + offset) % 4;
      const s = b.pieces.findIndex((_, s) => colorOf(g.n, s) === color);
      if (s === -1) return '<div aria-hidden="true"></div>';
      return `<div dir="${lang === "fa" ? "rtl" : "ltr"}" class="ld-player ld-c${color} ${s === seat ? "active" : ""}"><i>${g.teams ? `<em class="ld-c${partner(s)}" aria-label="${t("یار", "Partner")} ${names[partner(s)]}"></em>` : ""}</i><span>${playerName(g, s)}</span>${score(g, s)}</div>`;
    };
    const who = playerName(g, seat);
    const value = b.die || last?.die;
    const rolling = own && !b.die && b.winner === null;
    const mayAct = g.local || !lost;
    const number = value ? num(value) : "…";
    const rollText = rolling
      ? t("تاس بریز", "Roll dice")
      : boost
        ? number + " + " + num(2) + " = " + num(value + 2)
        : number;
    let message = last?.pass
      ? names[colorOf(g.n, last.seat)] + t(" حرکت نداشت", " skipped")
      : last?.capture
        ? t("مهره زده شد!", "Captured!")
        : last?.paired
          ? t("یارها در امان‌اند!", "Pair protected!")
          : last?.to === HOME
            ? t("رسید به خانه!", "Home!")
            : last?.action === "move" && last.seat === seat
              ? t("تاس جایزه", "Bonus roll")
              : "";
    if (b.die)
      message = automaticLudo(b)
        ? t("حرکت خودکار…", "Auto move…")
        : own
          ? t("مهره را انتخاب کن", "Pick a piece")
          : t("در حال انتخاب…", "Choosing…");
    return `<div class="ld-table ld-c${c}">
      <div class="ld-row" dir="ltr">${player(1)}${player(2)}</div>
      ${ludoBoard(b, choices, view, pieceLabel)}
      <div class="ld-row" dir="ltr">${player(0)}${player(3)}</div>
      <div class="ld-status" role="status"><b>${t("نوبت " + who, who + " to play")}</b>${message ? " · " + message : ""}${value ? '<span class="sr-only">' + t("تاس ", "Die ") + number + "</span>" : ""}${g.id ? '<time dir="ltr"></time>' : ""}</div>
      <div class="ld-controls">
        ${btn("roll", die(value || 6) + "<bdi>" + rollText + "</bdi>", "ld-roll " + (rolling ? "ld-mint" : ""), rolling && mayAct ? "" : "disabled")}
        ${b.mode === "advanced" ? btn("boost", symbol("bolt") + '<bdi dir="ltr">+' + num(2) + "</bdi>", "ld-boost", pressed(boost) + ' aria-label="' + t("دو خانه بیشتر", "Two extra steps") + '" ' + (powered && normal ? "" : "disabled")) : ""}
        ${powered && !normal ? btn("pass", t("رد کردن", "Pass")) : ""}
      </div>
    </div>`;
  }

  function render(motion = false, previousView = null) {
    if (controller.signal.aborted) return;
    clearTimeout(turnTimer);
    clearTimeout(motionTimer);
    locked = false;
    const g = current(),
      b = g?.board;
    const ending = motion && b?.winner != null && !reduced.matches;
    const shared = local && !local.bots;
    const handoff =
      motion &&
      shared &&
      !dialog &&
      !reduced.matches &&
      b.last &&
      b.last.seat !== b.turn;
    const view =
      b && colorOf(g.n, shared ? (handoff ? b.last.seat : b.turn) : g.seat);
    const body = dialog
      ? info()
      : !g
        ? menu()
        : !b
          ? lobby(g)
          : b.winner !== null && !ending
            ? results(g)
            : table(g, view);
    const warning =
      lost && !local
        ? t(
            "اتصال قطع است. بازی آفلاین در دسترس است.",
            "Disconnected. Offline play is available.",
          )
        : errors[issue] || (!g && remote?.other ? errors.busy : "");
    const focus = document.activeElement?.dataset.ld;
    const victory =
      b?.winner != null &&
      !ending &&
      !dialog &&
      !app.querySelector(".ld-results");
    app.innerHTML = `<header>${btn("back", icon("back"), "", 'aria-label="' + t("بازگشت", "Back") + '"')}<h2>${g?.teams ? teamLabel : title}${g ? " · " + modeName(g.mode) : ""}</h2>${btn("sound", symbol(options.sound() ? "sound" : "mute"), "", pressed(options.sound()) + ' aria-label="' + t("صدا", "Sound") + '"')}</header>${body}${warning ? '<p role="alert">' + warning + "</p>" : ""}`;
    bindPieceTouches(app.querySelector(".ld-frame"));
    tick();
    if (victory) celebrate(app);
    if (focus)
      app
        .querySelector('[data-ld="' + focus + '"]:enabled')
        ?.focus({ preventScroll: true });
    const wait =
      previousView !== null
        ? turnBoard(app, previousView, view)
        : motion && b && !dialog
          ? animateLudo(app, b, sound, options.feedback)
          : 0;
    if (ending && !dialog) {
      locked = true;
      motionTimer = setTimeout(() => render(), wait + 350);
      return;
    }
    if (wait) {
      locked = true;
      const surface = app.querySelector(".ld-table");
      surface?.setAttribute("aria-busy", "true");
      motionTimer = setTimeout(() => {
        if (handoff) return render(false, view);
        locked = false;
        surface?.removeAttribute("aria-busy");
      }, wait);
    }
    if (!dialog && local && b.winner === null) {
      if (local.bots && b.turn !== 0) {
        turnTimer = setTimeout(
          () => step(botLudo(b)),
          wait + (reduced.matches ? 380 : 610),
        );
      } else {
        const auto = automaticLudo(b);
        if (auto) turnTimer = setTimeout(() => step(auto.move), auto.delay);
      }
    }
  }

  function update(data) {
    if (controller.signal.aborted) return;
    const old = remote?.game;
    remote = data;
    lost = false;
    skew = data.now - Date.now();
    if (local) return;
    issue = data.issue || "";
    if (data.preview) preview = data.preview;
    const g = data.game;
    if (g) {
      n = g.n;
      mode = g.mode;
      teams = !!g.teams;
      preview = null;
    } else if (old && !pending) issue = "expired";
    if (g?.id !== old?.id || g?.phase !== old?.phase) dialog = "";
    // Keep an in-progress confirmation tap attached through automatic moves.
    if (
      dialog === "leave" &&
      g?.phase === "playing" &&
      !issue &&
      !app.querySelector('[role="alert"]')
    )
      return;
    const changed =
      g?.board &&
      old?.board &&
      g.id === old.id &&
      JSON.stringify(g.board) !== JSON.stringify(old.board);
    if (changed) boost = false;
    render(changed);
  }

  async function call(action, args = {}) {
    if (pending || !channel || controller.signal.aborted) return;
    pending = true;
    const g = remote?.game;
    try {
      update(
        await channel.request({
          action,
          game: g?.id,
          version: g?.version,
          ...args,
        }),
      );
    } catch {
      lost = true;
      if (!local) render();
    } finally {
      pending = false;
    }
  }
  function persist() {
    saved = local.board.winner === null ? local : null;
    try {
      if (saved) localStorage.setItem(key, JSON.stringify(saved));
      else localStorage.removeItem(key);
    } catch {
      issue = "storage";
    }
  }
  function start(bots) {
    local = {
      local: true,
      n,
      mode,
      bots,
      seat: bots ? 0 : -1,
      teams,
      board: startLudo(n, mode, teams),
    };
    dialog = "";
    boost = false;
    persist();
    render();
  }
  function step(cmd) {
    if (!local) {
      if (!lost) return call(cmd.action, cmd);
      return;
    }
    if (playLudo(local.board, local.board.turn, cmd)) {
      boost = false;
      persist();
      render(true);
    }
  }
  function back() {
    issue = "";
    if (dialog) dialog = "";
    else if (preview) preview = null;
    else if (current()?.board?.winner === null) dialog = "leave";
    else if (current()) return leaveGame();
    else {
      clearInterval(clock);
      clearTimeout(turnTimer);
      clearTimeout(motionTimer);
      controller.abort();
      channel?.close();
      return options.exit();
    }
    render();
  }
  function leaveGame() {
    dialog = "";
    boost = false;
    if (!local) {
      if (lost) {
        remote = null;
        return back();
      }
      return call("leave");
    }
    local = null;
    render();
  }
  function openInvite(token) {
    clearInvite("ludo");
    if (!local) call("openLink", { token });
  }
  async function click(e) {
    const el =
      e.target.closest("[data-ld]") || (e.detail && nearbyPiece(e.target, e));
    if (!el || el.disabled) return;
    const [a, arg] = el.dataset.ld.split(":");
    if (a === "sound") {
      options.toggleSound();
      el.innerHTML = symbol(options.sound() ? "sound" : "mute");
      el.setAttribute("aria-pressed", options.sound());
      return;
    }
    if (a === "back") return back();
    if (options.sound())
      playSound ??= boardSounds(options.audioContext, controller.signal);
    if (
      (locked && a !== "move" && a !== "boost") ||
      (!local &&
        pending &&
        ![
          "size",
          "style",
          "mode",
          "local",
          "bots",
          "help",
          "resume",
          "replace",
        ].includes(a))
    )
      return;
    issue = "";
    switch (a) {
      case "size":
        n = Number(arg);
        if (n !== 4) teams = false;
        break;
      case "style":
        teams = n === 4 && arg === "teams";
        break;
      case "mode":
        mode = arg;
        break;
      case "help":
        dialog = "help";
        break;
      case "local":
      case "bots":
        if (!saved) return start(a === "bots");
        dialog = "replace:" + a;
        break;
      case "replace":
        return start(dialog === "replace:bots");
      case "resume":
        local = saved;
        n = local.n;
        mode = local.mode;
        teams = !!local.teams;
        boost = false;
        break;
      case "again":
        return start(local.bots);
      case "join":
      case "create":
        return call(a, { n, mode, teams });
      case "fill":
        return call("bots");
      case "accept":
        return call(a, { token: preview.token });
      case "copy": {
        const field = app.querySelector("input");
        field.select();
        try {
          await navigator.clipboard.writeText(field.value);
          el.textContent = t("کپی شد", "Copied");
        } catch {
          field.select();
        }
        return;
      }
      case "leave":
        return leaveGame();
      case "boost": {
        const auto = automaticLudo(current().board);
        if (auto?.boosted) return step(auto.boosted);
        boost = !boost;
        break;
      }
      case "roll":
      case "pass":
        return step({ action: a });
      case "move":
        return step({ action: a, piece: Number(arg), boost });
    }
    render();
  }
  app.addEventListener("click", click, { signal: controller.signal });
  render();
  if (options.invite) openInvite(options.invite);
  else call("status");
  return { back, openInvite };
}
