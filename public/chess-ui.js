import { award, glyph, prize } from "./arena-art.js";
import { Chess, SQUARES } from "./chess.js";
import { opposite, outcome } from "./chess-rules.js";
import { piece } from "./chess-art.js";
import { chooseMove } from "./chess-bot.js";
import { openReview, recentGames } from "./chess-review.js";
import { practiceStore } from "./chess-history.js";
import { playerProfile, bindRatingChart } from "./chess-profile.js";
import { friendsUI } from "./room-friends.js";
import { clearInvite, tickRoom } from "./room-client.js";
import { roomPanel } from "./match-lobby.js";
import { icon } from "./art.js";

const copy = {
  en: {
    title: "Chess",
    friendly: "Friendly",
    profile: "My profile",
    botHistory: "Bot history & analysis",
    noHistory: "No games in this category yet.",
    review: "Game analysis",
    finishReview: "End & analyze",
    recent: "Game history",
    older: "Older games",
    newer: "Newer games",
    pending: "Waiting to sync",
    noMoves: "No moves",
    stopped: "Unfinished",
    ply: "moves",
    back: "Back",
    live: "Live chess",
    ranked: "Ranked · Agree on time in the lobby",
    join: "Find a match",
    guest: "Guest league",
    telegram: "Telegram league",
    rank: "Rank",
    played: "Games",
    leaders: "Leaderboard",
    empty: "Finish a match to enter the rankings.",
    practice: "Bot practice",
    free: "Untimed · Elo stays the same",
    start: "Start practice",
    levels: ["Easy", "Medium", "Hard"],
    w: "White",
    b: "Black",
    bot: "Bot",
    player: "Player",
    you: "You",
    turn: "Your move",
    other: "Opponent’s move",
    thinking: "Bot is thinking…",
    resign: "Resign",
    confirm: "Resign this game?",
    end: "End practice",
    stop: "End this practice game?",
    cancel: "Cancel",
    undo: "Undo",
    again: "Play again",
    lobby: "Chess lobby",
    check: "Check",
    mate: "Checkmate",
    timeout: "Time expired",
    stalemate: "Stalemate",
    material: "Insufficient material",
    repetition: "Threefold repetition",
    fifty: "50-move rule",
    agreed: "Draw agreed",
    won: "You won",
    lost: "You lost",
    draw: "Draw",
    resigned: "Resignation",
    offer: "Offer draw",
    offered: "Draw offered",
    accept: "Accept draw",
    promote: "Promote to",
    loading: "Connecting…",
    offline: "Connection lost. Reconnecting…",
    retry: "Try again",
    invalid: "Position updated. Choose a move again.",
    names: {
      k: "King",
      q: "Queen",
      r: "Rook",
      n: "Knight",
      b: "Bishop",
      p: "Pawn",
    },
  },
  fa: {
    title: "شطرنج",
    friendly: "دوستانه",
    profile: "پروفایل من",
    botHistory: "سابقه و تحلیل بازی‌های ربات",
    noHistory: "هنوز در این بخش بازی‌ای ثبت نشده.",
    review: "تحلیل بازی",
    finishReview: "پایان و تحلیل تمرین",
    recent: "تاریخچهٔ بازی‌ها",
    older: "بازی‌های قدیمی‌تر",
    newer: "بازی‌های جدیدتر",
    pending: "در انتظار ذخیره روی سرور",
    noMoves: "بدون حرکت",
    stopped: "ناتمام",
    ply: "حرکت",
    back: "بازگشت",
    live: "شطرنج آنلاین",
    ranked: "رتبه‌دار · انتخاب زمان در لابی",
    join: "پیدا کردن حریف",
    guest: "لیگ مهمان‌ها",
    telegram: "لیگ تلگرام",
    rank: "رتبه",
    played: "بازی",
    leaders: "جدول رتبه‌بندی",
    empty: "با پایان اولین مسابقه وارد جدول می‌شی.",
    practice: "تمرین با ربات",
    free: "بدون محدودیت زمان و تغییر امتیاز",
    start: "شروع تمرین",
    levels: ["آسان", "متوسط", "سخت"],
    w: "سفید",
    b: "سیاه",
    bot: "ربات",
    player: "بازیکن",
    you: "شما",
    turn: "نوبت شماست",
    other: "نوبت حریفه",
    thinking: "ربات داره فکر می‌کنه…",
    resign: "تسلیم",
    confirm: "تسلیم می‌شی؟",
    end: "پایان تمرین",
    stop: "تمرین رو تموم می‌کنی؟",
    cancel: "انصراف",
    undo: "برگشت حرکت",
    again: "بازی دوباره",
    lobby: "منوی شطرنج",
    check: "کیش",
    mate: "کیش و مات",
    timeout: "اتمام زمان",
    stalemate: "پات",
    material: "مهرهٔ کافی برای مات نیست",
    repetition: "تکرار سه‌باره",
    fifty: "قانون ۵۰ حرکت",
    agreed: "توافق دو بازیکن",
    won: "بردی",
    lost: "باختی",
    draw: "مساوی",
    resigned: "تسلیم بازیکن",
    offer: "پیشنهاد مساوی",
    offered: "مساوی پیشنهاد شد",
    accept: "قبول مساوی",
    promote: "ارتقای سرباز",
    loading: "در حال اتصال…",
    offline: "ارتباط قطع شد. در حال اتصال مجدد…",
    retry: "تلاش دوباره",
    invalid: "وضعیت بازی تغییر کرد. دوباره حرکت کن.",
    names: { k: "شاه", q: "وزیر", r: "رخ", n: "اسب", b: "فیل", p: "سرباز" },
  },
};

export function openChess(app, { lang, auth, network, exit, moved, invite }) {
  const t = copy[lang],
    num = (n) => n.toLocaleString(lang, { useGrouping: false });
  const channel = network.open("chess", lang, {
    update(data) {
      if (closed || practice || review || busy) return;
      if (!offline && friends.updateInbox(app, state, data)) return;
      request("status", true, [null], false, data);
    },
    refresh() {
      if (!closed && !busy && !practice && !review) request();
    },
    offline() {
      offline = true;
      if (!closed && !review && !practice) render();
    },
  });
  const login = channel.login;
  const league = auth ? t.telegram : t.guest;
  const button = (id, label, cls = "", disabled = false) =>
    `<button data-chess="${id}" class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
  let state,
    board,
    practice = false,
    level = 2,
    side = "w",
    worker,
    botTimer,
    controller,
    reconnect,
    selected,
    promotion,
    confirm = false,
    busy = false,
    offline = false,
    skew = 0,
    closed = false;
  const clock = setInterval(tick, 200);
  const friends = friendsUI("chess", lang, t, num, button);
  const panel = roomPanel(lang, button);
  let review,
    record,
    practiceId,
    revision,
    store,
    historyRows = [],
    pages = [null];
  const historyKey = () =>
    "chess-reviews:" +
    (auth ? "tg:" + state?.id : "guest:" + login.guest.slice(0, 16));
  const cache = new Map();
  if (!auth) store = practiceStore(login, historyKey());
  function snapshot() {
    cache.delete(practiceId);
    record = {
      id: practiceId,
      revision: ++revision,
      date: Date.now(),
      side,
      level,
      moves: board.history(),
      result: outcome(board),
    };
    store.save(record);
  }
  function remember(g) {
    if (practice) return;
    const id = "match-" + g.id;
    if (!g.moves.length || record?.id === id) return;
    record = {
      id,
      date: g.endedAt ?? g.at,
      side,
      level: 0,
      friendly: g.friendly,
      result: g.result,
      moves: g.moves.map((m) => m.san),
    };
  }
  function historyRequest(cursor) {
    return state?.profile
      ? { action: "profile", mode: state.profile.mode, cursor }
      : { action: "history", cursor };
  }
  function historyPage(nextPages) {
    return request(historyRequest(nextPages.at(-1)), false, nextPages, true);
  }
  function showReview(game) {
    if (!game || busy || (!practice && state?.game && !state.game.result))
      return;
    stopNetwork();
    if (practice) stopBot();
    if (!cache.has(game.id)) cache.set(game.id, { scores: [], deep: false });
    review = openReview({
      app,
      game,
      lang,
      t,
      num,
      button,
      grid,
      cache: cache.get(game.id),
    });
  }

  function tick() {
    tickRoom(app, state, skew);
  }

  function stopNetwork() {
    controller?.abort();
    clearTimeout(reconnect);
  }
  async function request(
    action = "status",
    wait = false,
    nextPages = [null],
    scrollHistory = false,
    pushed,
  ) {
    stopNetwork();
    const saving = store?.pending().length ?? 0;
    const current = (controller = new AbortController());
    const game = state?.game;
    const payload = typeof action === "string" ? { action } : action;
    if (!wait) {
      busy = true;
      render();
    }
    try {
      const data =
        pushed ??
        (await channel.request(
          { ...payload, game: game?.id, version: game?.version },
          current.signal,
        ));
      if (current.signal.aborted) return;
      if (
        (state?.preview && !data.preview) ||
        (payload.action === "openLink" && !data.preview)
      ) {
        clearInvite("chess");
      }
      const enteringProfile = data.profile && !state?.profile;
      if (
        state?.outgoing &&
        data.key === "lobby" &&
        payload.action === "status"
      )
        data.issue = "expired";
      const changed = data.key !== state?.key;
      const redraw = changed || !wait || offline;
      if (data.game?.phase === "lobby") {
        side = data.side;
        selected = promotion = null;
        confirm = false;
      } else if (data.game && changed) {
        if (
          game?.id === data.game.id &&
          game.moves &&
          data.game.moves.length > game.moves.length
        )
          moved();
        board = new Chess(data.game.fen);
        selected = promotion = null;
        if (data.game.result) confirm = false;
        side = data.side;
      }
      skew = data.now - Date.now();
      state = data;
      pages = nextPages;
      store ??= practiceStore(login, historyKey());
      if (
        data.history &&
        !data.visitor &&
        !data.preview &&
        (saving || store.pending().length)
      ) {
        const count = Math.max(saving, store.pending().length);
        store.sync().then(() => {
          if (
            !closed &&
            !review &&
            !practice &&
            !busy &&
            state === data &&
            store.pending().length < count
          )
            request(historyRequest(pages.at(-1)), false, pages);
        });
      }
      busy = offline = false;
      if (redraw) render();
      if (
        data.visitor ||
        data.preview ||
        (changed &&
          !(game?.phase === "lobby" && data.game?.phase === "lobby")) ||
        data.issue
      )
        window.scrollTo(0, 0);
      if (enteringProfile) {
        if (data.profile.mode === "bot")
          app.querySelector(".pf-summary")?.scrollIntoView({ block: "start" });
        else window.scrollTo(0, 0);
      }
      if (scrollHistory && data.history)
        app.querySelector(".rv-recent")?.scrollIntoView({ block: "start" });
    } catch {
      if (current.signal.aborted || closed) return;
      busy = false;
      offline = true;
      render();
      reconnect = setTimeout(
        () =>
          ["profile", "openLink", "visit"].includes(payload.action)
            ? request(payload, false, nextPages, scrollHistory)
            : request(),
        2000,
      );
    }
  }

  function lobby() {
    if (state?.visitor)
      return (
        playerProfile(state.visitor, lang, t, num, league, button, true) +
        friends.challenge(state.visitor.id)
      );
    if (state?.preview) return friends.preview(state.preview);
    const local =
      pages.length === 1 && state?.profile?.mode !== "ranked"
        ? store?.pending() || []
        : [];
    const pendingIds = new Set(local.map((g) => g.id));
    historyRows = [
      ...local,
      ...(state?.history?.games || []).filter((g) => !pendingIds.has(g.id)),
    ].sort((a, b) => b.date - a.date);
    const history = recentGames(
      historyRows,
      lang,
      t,
      button,
      pages.length > 1,
      !!state?.history?.next,
      pendingIds,
    );
    if (state?.profile)
      return (
        playerProfile(state, lang, t, num, league, button) +
        (history ||
          `<section><article><h2>${t.recent}</h2><p>${t.noHistory}</p></article></section>`)
      );
    const stats = state
      ? `<div class="ch-stats"><div><b>${num(state.elo)}</b>Elo</div><div><b>${state.rank ? num(state.rank) : "—"}</b>${t.rank}</div><div><b>${num(state.played)}</b>${t.played}</div></div>`
      : "";
    const top = state?.top
      ?.map((p) =>
        button(
          p.id === state.id ? "myRank" : "visit-" + p.id,
          `<span>${num(p.rank)} · ${p.id === state.id ? t.you : t.player} <bdi>#${num(p.id)}</bdi></span><b dir="ltr">${num(p.elo)} Elo</b>`,
          "ch-line cf-leader " + (p.id === state.id ? "me" : ""),
        ),
      )
      .join("");
    return `<div class="ch-hero" aria-hidden="true"></div><section class="ch-live"><article><div class="ch-line"><h2>${t.live}</h2><small>${league}</small></div>
      ${stats}<p>${t.ranked}</p>${button("join", icon("play") + t.join, "primary", busy || offline || !state)}</article></section>
      ${state ? friends.card(state.id) : ""}
      <section class="ch-bot"><article><h2>${prize("bot")}${t.practice}</h2><p>${t.free}</p>
      <nav>${t.levels.map((label, i) => button("level" + (i + 1), label, level === i + 1 ? "active" : "")).join("")}</nav>
      <nav>${["w", "b"].map((c) => button(c, piece("p", c) + t[c], side === c ? "active" : "")).join("")}</nav>
      ${button("practice", t.start, "ch-start", busy || !store)}
      ${button("stats-bot", t.botHistory, "pf-bots", busy || !state)}</article></section>
      ${history}
      <section class="ch-ranks"><article><h2>${prize("cup")}${t.leaders}</h2><p>${league}</p>${top || `<p>${t.empty}</p>`}</article></section>`;
  }

  function grid(g, position = board, orientation = side, readonly = false) {
    const legal =
      !readonly && selected
        ? position.moves({ square: selected, verbose: true })
        : [];
    const last = g.moves.at(-1);
    return `<div class="ch-grid" dir="ltr">${(orientation === "w"
      ? SQUARES
      : [...SQUARES].reverse()
    )
      .map((sq, i) => {
        const p = position.get(sq),
          target = legal.find((m) => m.to === sq);
        const classes = [
          (i + Math.floor(i / 8)) % 2 ? "dark" : "light",
          last && [last.from, last.to].includes(sq) ? "last" : "",
          !readonly && sq === selected ? "picked" : "",
          target ? (target.captured ? "capture" : "legal") : "",
          p?.type === "k" && p.color === position.turn() && position.isCheck()
            ? "check"
            : "",
        ].join(" ");
        return `<button ${readonly ? 'tabindex="-1"' : 'data-chess="' + sq + '"'} class="${classes}" aria-label="${sq} ${p ? t[p.color] + " " + t.names[p.type] : ""}">
      ${i % 8 === 0 ? `<small>${sq[1]}</small>` : ""}${i >= 56 ? `<small class="file">${sq[0]}</small>` : ""}${p ? piece(p.type, p.color) : ""}</button>`;
      })
      .join("")}</div>`;
  }

  function match() {
    const g = practice
      ? { moves: board.history({ verbose: true }), result: outcome(board) }
      : state.game;
    const result = g.result,
      myTurn = board.turn() === side;
    const seat = (c) => {
      const name =
        c === side
          ? t.you
          : practice
            ? t.bot + " · " + t.levels[level - 1]
            : t.player + " #" + num(g[c].id);
      return `<div class="ch-seat ${!result && board.turn() === c ? "turn" : ""}">${piece("p", c)}<b>${name}</b>
        <small>${practice ? t[c] : num(g[c].elo)}</small>${practice ? "" : `<b dir="ltr" data-clock="${c}"></b>`}</div>`;
    };
    let status = myTurn ? t.turn : practice ? t.thinking : t.other;
    if (board.isCheck()) status += " · " + t.check;
    let controls = "";
    if (result) {
      remember(g);
      const delta = (side === "w" ? 1 : -1) * result.delta;
      const title = result.winner
        ? side === result.winner
          ? t.won
          : t.lost
        : t.draw;
      const badge = !result.winner
        ? "draw"
        : result.winner === side
          ? "king"
          : "loss";
      let detail = t[result.reason === "resign" ? "resigned" : result.reason];
      if (!practice && !g.friendly)
        detail += ` · <bdi dir="ltr">Elo ${num(state.elo)} (${delta > 0 ? "+" : ""}${num(delta)})</bdi>`;
      return `<div class="ch-match final-card">
        <div role="status" class="finished">${award(badge, title, detail)}</div>
        ${practice ? button("again", glyph("return") + t.again, "primary") : panel.banks(state) + panel.rematch(state, busy || offline)}
        ${g.moves.length ? button("review", glyph("chart") + t.review, "ch-analyze", busy) : ""}
        ${button("lobby", icon("pad") + t.lobby, "menu-return", busy)}
        ${g.moves.length ? `<div class="final-position">${grid(g, board, side, true)}</div>` : ""}
      </div>`;
    } else if (confirm) {
      status = practice ? t.stop : t.confirm;
      controls =
        button("yes", practice ? t.end : t.resign, "danger", busy) +
        button("no", t.cancel);
    } else if (promotion) {
      status = t.promote;
      controls =
        ["q", "r", "b", "n"]
          .map((k) => button("promote" + k, piece(k, side), "ch-promote"))
          .join("") + button("no", t.cancel);
    } else {
      controls = button(
        "end",
        practice ? t.end : glyph("flag") + t.resign,
        "",
        busy,
      );
      if (practice) {
        controls += button(
          "undo",
          icon("undo") + t.undo,
          "",
          !g.moves.length || (side === "b" && g.moves.length === 1),
        );
        if (g.moves.length) controls += button("inspect", t.review);
      } else if (g.offer === opposite(side))
        controls += button("accept", t.accept, "primary", busy);
      else
        controls += button(
          "draw",
          g.offer ? t.offered : glyph("draw") + t.offer,
          "",
          busy || !myTurn || !!g.offer,
        );
    }
    const recent = g.moves
      .map((m, i) => (i % 2 ? "" : i / 2 + 1 + ". ") + m.san)
      .slice(-8)
      .join("  ");
    return `<div class="ch-match">${seat(opposite(side))}${grid(g)}${seat(side)}
    <div role="status" class="ch-status">${status}</div>
    ${g.moves.length && practice && confirm ? button("review", t.finishReview, "primary ch-analyze", busy) : ""}
    <footer>${controls}</footer><div class="ch-history" dir="ltr">${recent}</div></div>`;
  }

  function render() {
    if (closed) return;
    if (state?.key !== "queue") friends.resetQueue();
    const waiting = state?.game?.phase === "lobby";
    const heading = waiting
      ? panel.title("chess")
      : state?.visitor
        ? friends.l.profile
        : state?.game?.friendly
          ? t.friendly
          : practice
            ? t.practice
            : state?.profile
              ? t.profile
              : t.title;
    const head = `<header>${button("back", icon("back") + `<span class="sr-only">${t.back}</span>`, "back")}<strong>${heading}</strong>
      ${!practice && state?.key === "lobby" && !state.profile && !state.visitor && !state.preview ? button("stats-all", piece("n", "w") + `<span class="sr-only">${t.profile}</span>`, "pf-open", busy) : ""}</header>`;
    let content;
    if (waiting) content = panel.lobby(state, busy || offline);
    else if (practice || state?.game) content = match();
    else if (state?.outgoing) content = friends.waiting(state);
    else if (state?.key === "queue") content = friends.queue(busy);
    else content = lobby();
    const note =
      !practice &&
      (offline
        ? t.offline
        : !state
          ? t.loading
          : state.issue
            ? friends.l[state.issue]
            : state.rejected
              ? t.invalid
              : "");
    app.innerHTML =
      head +
      (!practice && state?.key === "lobby" && !state.preview
        ? `<div class="cf-inbox" aria-live="polite">${friends.incoming(state.incoming) + friends.busy(state.other)}</div>`
        : "") +
      (note ? `<p class="ch-note" role="alert">${note}</p>` : "") +
      content;
    channel.chat.mount(app, practice ? null : state);
    if (state?.profile) bindRatingChart(app, lang, num, state.profile.ratings);
    if (state?.visitor)
      bindRatingChart(app, lang, num, state.visitor.profile.ratings);
    tick();
  }

  function stopBot() {
    clearTimeout(botTimer);
    worker?.terminate();
    worker = null;
  }
  function botTurn() {
    if (board.turn() === side || outcome(board)) return;
    botTimer = setTimeout(() => {
      const respond = (data) => {
        stopBot();
        board.move(data);
        snapshot();
        moved();
        if (outcome(board)) confirm = false;
        render();
      };
      // Older WebViews may lack module workers. Keep their fallback bounded.
      const fallback = () => respond(chooseMove(board, level, 250));
      try {
        worker = new Worker("/chess-bot.js", { type: "module" });
        worker.onmessage = ({ data }) => respond(data);
        worker.onerror = (e) => {
          e.preventDefault();
          fallback();
        };
        worker.postMessage({ moves: board.history(), level });
      } catch {
        fallback();
      }
    }, 350);
  }
  function start() {
    stopNetwork();
    stopBot();
    practice = true;
    practiceId =
      "practice-" +
      Date.now() +
      "-" +
      crypto.getRandomValues(new Uint32Array(1))[0];
    revision = 0;
    board = new Chess();
    snapshot();
    confirm = false;
    selected = promotion = null;
    render();
    botTurn();
  }
  function leaveGame() {
    stopBot();
    confirm = practice = false;
    selected = promotion = null;
    request(state?.game?.result ? "dismiss" : "status");
  }
  function move(to, promote) {
    const data = { from: selected, to, promotion: promote };
    selected = promotion = null;
    if (practice) {
      board.move(data);
      snapshot();
      moved();
      render();
      botTurn();
    } else request({ action: "move", ...data });
  }
  function tap(square) {
    if (
      confirm ||
      promotion ||
      board.turn() !== side ||
      (practice ? outcome(board) : state.game.result)
    )
      return;
    const target =
      selected &&
      board
        .moves({ square: selected, verbose: true })
        .find((m) => m.to === square);
    if (target?.promotion) promotion = square;
    else if (target) return move(square);
    else
      selected =
        selected !== square && board.get(square)?.color === side
          ? square
          : null;
    render();
  }
  function back() {
    if (channel.chat.back()) return;
    if (review) {
      review.close();
      review = null;
      if (!practice && !state?.game) historyPage(pages);
      else {
        if (!practice && state?.game?.result) return request();
        render();
        if (practice) botTurn();
      }
      return;
    }
    if (busy && state) return;
    if (state?.game?.phase === "lobby") return request("leaveLobby");
    if (confirm || promotion) {
      confirm = false;
      promotion = null;
      render();
    } else if (!practice && state?.outgoing) {
      request({ action: "cancelInvite", token: state.outgoing.token });
    } else if (
      !practice &&
      (state?.profile || state?.visitor || state?.preview)
    ) {
      window.scrollTo(0, 0);
      request();
    } else if (!practice && state?.key === "queue") request("cancel");
    else if (practice || state?.game) {
      if (practice ? outcome(board) : state.game.result) leaveGame();
      else {
        confirm = true;
        render();
      }
    } else {
      closed = true;
      stopNetwork();
      clearInterval(clock);
      channel.close();
      app.removeEventListener("keydown", key);
      app.removeEventListener("click", click);
      window.removeEventListener("online", syncHistory);
      exit();
    }
  }
  function click(e) {
    const id = e.target.closest("button")?.dataset.chess;
    if (!id) return;
    if (id === "back") return back();
    if (review) return review.action(id);
    if (busy && state) return;
    if (panel.action(id, app, request, state?.game)) return;
    if (id === "myRank") return request({ action: "profile" });
    if (friends.action(id, app, state, request) !== false) return;
    if (id.startsWith("stats-"))
      return request({ action: "profile", mode: id.slice(6) });
    if (id === "inspect" && practice) return showReview(record);
    if (id === "older") return historyPage([...pages, state.history.next]);
    if (id === "newer") return historyPage(pages.slice(0, -1));
    if (id === "syncHistory") return historyPage(pages);
    if (id.startsWith("recent-"))
      return showReview(historyRows[Number(id.slice(7))]);
    if (id === "review") {
      if (practice && !outcome(board)) {
        stopBot();
        confirm = practice = false;
        selected = promotion = null;
      }
      return showReview(record);
    }
    if (/^[a-h][1-8]$/.test(id)) return tap(id);
    if (id.startsWith("promote")) return move(promotion, id.at(-1));
    if (id.startsWith("level")) level = Number(id.at(-1));
    else if (id === "w" || id === "b") side = id;
    else if (id === "practice" || id === "again") return start();
    else if (id === "lobby") return leaveGame();
    else if (id === "yes") {
      confirm = false;
      return practice ? leaveGame() : request("resign");
    } else if (id === "no") {
      confirm = false;
      promotion = null;
    } else if (id === "end") confirm = true;
    else if (id === "undo") {
      stopBot();
      board.undo();
      if (board.turn() !== side) board.undo();
      snapshot();
      selected = null;
    } else return request(id);
    render();
  }
  function syncHistory() {
    if (!store?.pending().length) return;
    if (!practice && !review && !busy && state?.history) historyPage(pages);
    else store.sync();
  }
  function key(e) {
    if (e.key === "Enter" && e.target.matches(".cf-search input"))
      app.querySelector('[data-chess="find"]').click();
  }
  app.addEventListener("keydown", key);
  window.addEventListener("online", syncHistory);
  app.addEventListener("click", click);
  request(invite ? { action: "openLink", token: invite } : "status");
  return {
    back,
    openInvite(token) {
      if (!practice && !busy && !review && state?.key === "lobby")
        request({ action: "openLink", token });
    },
  };
}
