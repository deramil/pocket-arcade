import { prize, glyph, award } from "./arena-art.js";
import { friendsUI } from "./room-friends.js";
import { clearInvite, tickRoom } from "./room-client.js";
import { icon } from "./art.js";
import { roomPanel } from "./match-lobby.js";

export function onlineBackgammon(
  app,
  { lang, t, network, invite, leave, board, tone },
) {
  const fa = lang === "fa";
  const num = (n) => n.toLocaleString(lang, { useGrouping: false });
  const l = fa
    ? {
        play: "بازی آنلاین",
        join: "پیدا کردن حریف",
        time: "انتخاب زمان و امتیاز در لابی",
        player: "بازیکن",
        offline: "ارتباط قطع شد. در حال اتصال دوباره…",
        connecting: "اتصال به اتاق…",
        resign: "تسلیم",
        question: "کل مسابقه را واگذار می‌کنی؟",
        lost: "باختی",
        won: "برنده شدی!",
        timeout: "پایان زمان",
        invalid: "وضعیت بازی تغییر کرد. دوباره تلاش کن.",
        other: "نوبت حریف است.",
      }
    : {
        play: "Online game",
        join: "Find a match",
        time: "Choose time and target in the lobby",
        player: "Player",
        offline: "Disconnected. Reconnecting…",
        connecting: "Connecting…",
        resign: "Resign",
        question: "Resign the entire match?",
        lost: "You lost",
        won: "You win!",
        timeout: "Time ran out",
        invalid: "The position changed. Try again.",
        other: "Opponent’s turn.",
      };
  const button = (id, label, cls = "", disabled = false) =>
    `<button data-live="${id}" class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
  const friends = friendsUI("backgammon", lang, l, num, button);
  const panel = roomPanel(lang, button);
  let state,
    settling,
    busy = false,
    closed = false,
    offline = false,
    skew = 0,
    confirm = false,
    help = false;
  const channel = network.open("backgammon", lang, {
    update(data) {
      if (closed || busy) return;
      if (!offline && friends.updateInbox(app, state, data)) return;
      if (state?.outgoing && data.key === "lobby") data.issue = "expired";
      receive(data);
    },
    refresh() {
      if (!busy && !closed) request();
    },
    offline() {
      if (!closed) {
        offline = true;
        render();
      }
    },
  });
  const timer = setInterval(tick, 250);
  function tick() {
    tickRoom(app, state, skew);
  }
  function receive(data) {
    const was = state;
    if (was?.preview && !data.preview) clearInvite("backgammon");
    state = data;
    skew = data.now - Date.now();
    offline = false;
    if (state.game?.phase !== "playing") confirm = help = false;
    if (
      was?.game?.phase === "playing" &&
      was.game.id === data.game?.id &&
      (data.game.phase === "interval" || data.game.result?.reason === "off")
    ) {
      settling = setTimeout(() => {
        settling = null;
        if (!closed) render();
      }, 520);
    }
    if (was?.game && data.game?.result && !was.game.result) tone(760);
    else if (
      was?.game &&
      data.game?.phase === "lobby" &&
      data.game.version !== was.game.version
    )
      tone(370);
    render();
    if (
      was?.game?.phase !== data.game?.phase ||
      was?.game?.id !== data.game?.id
    )
      window.scrollTo(0, 0);
  }
  async function request(body = { action: "status" }) {
    if (closed || busy) return;
    const g = state?.game;
    busy = true;
    try {
      const data = await channel.request({
        ...body,
        game: g?.id,
        version: g?.version,
      });
      if (closed) return;
      busy = false;
      if (body.action === "openLink" && !data.preview)
        clearInvite("backgammon");
      receive(data);
    } catch {
      busy = false;
      if (!closed) {
        offline = true;
        render();
      }
    }
  }
  function back() {
    if (settling) return;
    if (channel.chat.back()) return;
    if (confirm || help) {
      confirm = help = false;
      return render();
    }
    if (busy && state) return;
    if (state?.game) {
      if (state.game.phase === "lobby")
        return request({ action: "leaveLobby" });
      if (state.game.phase === "interval") return;
      if (state.game.result) return request({ action: "dismiss" });
      confirm = true;
      return render();
    }
    if (state?.outgoing)
      return request({ action: "cancelInvite", token: state.outgoing.token });
    if (state?.preview) return request();
    if (state?.key === "queue") return request({ action: "cancel" });
    closed = true;
    clearInterval(timer);
    channel.close();
    leave();
  }
  function click(e) {
    const id = e.target.closest("[data-live]")?.dataset.live;
    if (!id) return;
    if (id === "back") return back();
    if (busy) return;
    if (panel.action(id, app, request, state?.game)) return;
    if (id === "help") {
      help = true;
      return render();
    }
    if (id === "resign") {
      confirm = true;
      return render();
    }
    if (id === "yes") return request({ action: "resign" });
    if (friends.action(id, app, state, request) !== false) return;
    request({ action: id });
  }
  function lobby() {
    if (!state) return "";
    if (state.outgoing) return friends.waiting(state);
    if (state.preview) return friends.preview(state.preview);
    if (state.key === "queue") return friends.queue(busy);
    return `<div class="cf-inbox">${friends.incoming(state.incoming) + friends.busy(state.other)}</div>
      <div class="online-hero">${prize("world")}</div><section class="live-entry"><article><h2>${t.title}</h2><p>${l.time}</p>
      ${button("join", icon("play") + l.join, "bg-primary", offline || busy)}</article></section>
      ${friends.card(state.id)}`;
  }
  function render() {
    const g = state?.game;
    if (state?.key !== "queue") friends.resetQueue();
    let html = "";
    if (!g) html = lobby();
    else if (settling) html = panel.score(state) + board(state, l, true);
    else if (g.phase === "lobby") html = panel.lobby(state, busy || offline);
    else if (g.phase === "interval") html = panel.interval(state);
    else if (g.result) {
      const win = g.result.winner === state.side;
      const detail =
        g.result.reason === "off"
          ? t.result[g.result.points] +
            ' <bdi dir="ltr">+' +
            num(g.result.points) +
            "</bdi>"
          : l[g.result.reason];
      html = `<article class="bg-winner final-card">${award(win ? "medal" : "loss", win ? l.won : l.lost, detail)}
       ${panel.banks(state)}${panel.rematch(state, busy || offline)}${button("back", icon("pad") + t.menu, "menu-return")}</article>`;
    } else if (help)
      html = `<article class="bg-panel bg-rules"><h2>${t.help}</h2>${t.rules.map((r) => `<p>${r}</p>`).join("")}${button("back", t.back, "bg-primary")}</article>`;
    else {
      html = panel.score(state) + board(state, l, offline);
      html += confirm
        ? `<div class="room-confirm">${l.question}${button("yes", l.resign)}${button("back", t.cancel)}</div>`
        : button("resign", glyph("flag") + l.resign, "room-resign");
    }
    const note = offline
      ? l.offline
      : !state
        ? l.connecting
        : state.issue
          ? friends.l[state.issue]
          : state.rejected
            ? l.invalid
            : "";
    app.innerHTML = `<header>${button("back", icon("back") + `<span class="sr-only">${t.back}</span>`, "back", g?.phase === "interval")}<h2>${g?.phase === "lobby" ? panel.title("backgammon") : g ? t.title : l.play}</h2>${g?.phase === "playing" ? button("help", glyph("book") + `<span class="sr-only">${t.help}</span>`) : "<span></span>"}</header>
      ${note ? `<p class="ch-note" role="alert">${note}</p>` : ""}${html}`;
    channel.chat.mount(app, state);
    tick();
  }
  render();
  request(invite ? { action: "openLink", token: invite } : undefined);
  return {
    click,
    back,
    render,
    request,
    canMove: () =>
      !busy &&
      !offline &&
      !help &&
      !confirm &&
      state?.game &&
      state.game.phase === "playing" &&
      state.game.turn === state.side,
    openInvite(token) {
      if (state?.key === "lobby") request({ action: "openLink", token });
    },
  };
}
