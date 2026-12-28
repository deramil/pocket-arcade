import { prize, glyph, award } from "./arena-art.js";
import { icon } from "./art.js";
import { onlineBackgammon } from "./backgammon-live.js";
import { boardSounds } from "./backgammon-sound.js";
import {
  initialBoard,
  advance,
  turns,
  forcedMove,
  checkerPaths,
  botTurn,
  rollDice,
  bar,
  borneOff,
  pipCount,
  score,
  without,
} from "./backgammon.js";

const copy = {
  en: {
    title: "Backgammon",
    bot: "Play against bot",
    local: "Two players",
    localHint: "Take turns on this device",
    botHint: "You play white",
    help: "How to play",
    back: "Back",
    resume: "Resume game",
    replace: "Replace the saved game?",
    cancel: "Cancel",
    start: "New game",
    opening: "Roll one die each. Higher roll starts.",
    roll: "Roll dice",
    autoRoll: "Auto-roll",
    rolling: "Rolling automatically…",
    pick: "Tap or drag a glowing checker.",
    target: "Choose a marked destination.",
    enter: "Bring your hit checker back first.",
    blocked: "No legal moves. Passing…",
    passing: "Forced moves complete. Passing…",
    end: "End turn",
    undo: "Undo",
    off: "Bear off",
    tray: "Tap the glowing tray or drag the checker there.",
    forced: "Playing the only legal move…",
    point: "Point",
    hit: "Bar",
    black: "Black",
    white: "White",
    you: "You",
    cpu: "Bot",
    active: "Playing",
    pips: "Pips",
    out: "Off",
    thinking: "Bot is playing…",
    ready: "Roll to start your turn.",
    wins: "wins!",
    result: ["", "Single", "Gammon", "Backgammon"],
    again: "Play again",
    menu: "Game menu",
    done: "All moves played.",
    first: "starts",
    rules: [
      "Be first to bear off all 15 checkers. White moves from 24 down to 1. Black moves from 1 up to 24.",
      "Each side rolls one die to start. Ties reroll automatically. The higher roll goes first using both numbers. Doubles on later turns give four moves.",
      "Tap a checker and then a marked point, or drag it there. To play several dice with one checker, choose the final point or move step by step.",
      "Use as many dice as possible. If only one can be played, use the higher one when possible.",
      "Two opposing checkers block a point. Landing on a lone opponent sends it to the bar. Re-enter from the bar before moving any other checker.",
      "Once all your checkers are home, tap a checker and its glowing tray or drag it there. An oversized die can remove only the farthest checker.",
      "Forced moves play automatically. A blocked or fully forced turn ends on its own. If you move a checker yourself, you can undo moves until you tap End turn. Undo pauses automatic play until your next move.",
    ],
  },
  fa: {
    title: "تخته‌نرد",
    bot: "بازی با ربات",
    local: "بازی دونفره",
    localHint: "نوبتی روی همین دستگاه",
    botHint: "مهره‌های سفید برای توست",
    help: "راهنمای بازی",
    back: "بازگشت",
    resume: "ادامهٔ بازی",
    replace: "بازی جدید جایگزین بازی ذخیره‌شده شود؟",
    cancel: "لغو",
    start: "بازی جدید",
    opening: "هر نفر یک تاس می‌ریزد. تاس بزرگ‌تر شروع می‌کند.",
    roll: "تاس بریز",
    autoRoll: "تاس خودکار",
    rolling: "تاس خودکار ریخته می‌شود…",
    pick: "مهرهٔ روشن را لمس کن یا بکش.",
    target: "یکی از مقصدهای مشخص‌شده را انتخاب کن.",
    enter: "اول مهرهٔ زده‌شده را به بازی برگردان.",
    blocked: "حرکتی نداری. نوبت رد می‌شود…",
    passing: "حرکت‌های اجباری تمام شد. پایان نوبت…",
    end: "پایان نوبت",
    undo: "برگشت",
    off: "خروج مهره",
    tray: "روی سینی روشن بزن یا مهره را داخلش بکش.",
    forced: "در حال انجام حرکت اجباری…",
    point: "خانه",
    hit: "مهرهٔ زده‌شده",
    black: "مشکی",
    white: "سفید",
    you: "شما",
    cpu: "ربات",
    active: "نوبت",
    pips: "فاصله",
    out: "خارج",
    thinking: "ربات در حال بازی است…",
    ready: "برای شروع نوبت تاس بریز.",
    wins: "برنده شد!",
    result: ["", "برد عادی", "مارس", "سگ‌مارس"],
    again: "بازی دوباره",
    menu: "منوی بازی",
    done: "حرکت‌ها تمام شد.",
    first: "شروع می‌کند",
    rules: [
      "هر کس زودتر هر ۱۵ مهره‌اش را خارج کند برنده است. سفید از خانهٔ ۲۴ به سمت ۱ و مشکی از ۱ به سمت ۲۴ حرکت می‌کند.",
      "برای شروع، هر نفر یک تاس می‌ریزد. تاس مساوی خودکار تکرار می‌شود. کسی که عدد بزرگ‌تری آورده با هر دو عدد بازی می‌کند. در نوبت‌های بعد جفت آوردن یعنی چهار حرکت.",
      "روی مهره و بعد روی مقصد روشن بزن یا مهره را تا آنجا بکش. برای بازی کردن چند تاس با همان مهره، مقصد آخر را انتخاب کن یا قدم‌به‌قدم پیش برو.",
      "باید بیشترین تعداد تاس ممکن را بازی کنی. اگر فقط یکی قابل استفاده باشد، در صورت امکان تاس بزرگ‌تر را بازی کن.",
      "خانه‌ای با دو مهره یا بیشتر از حریف بسته است. با رفتن روی تک‌مهرهٔ حریف آن را می‌زنی. مهرهٔ زده‌شده باید پیش از حرکت بقیه از وسط تخته به بازی برگردد.",
      "وقتی همهٔ مهره‌ها در شش خانهٔ آخر باشند، مهره و سپس سینی روشن را بزن یا مهره را داخل سینی بکش. با عدد بزرگ‌تر فقط دورترین مهره را می‌توان خارج کرد.",
      "اگر حرکتی نداشته باشی یا همهٔ حرکت‌ها اجباری باشند، نوبت خودکار تمام می‌شود. اگر خودت مهره‌ای جابه‌جا کنی، تا زدن «پایان نوبت» می‌توانی حرکت‌ها را برگردانی. «برگشت» اجرای خودکار را تا حرکت بعدی تو متوقف می‌کند.",
    ],
  },
};

function fresh(mode) {
  return { mode, turn: 0, board: initialBoard(), dice: [], moves: [] };
}

function readGame(key) {
  try {
    const game = JSON.parse(localStorage.getItem(key));
    if (!game) return null;
    const { board, turn, mode, dice, moves } = game;
    if (
      !["bot", "local"].includes(mode) ||
      ![0, 1, -1].includes(turn) ||
      !Array.isArray(board) ||
      board.length !== 26 ||
      !board.every(Number.isInteger) ||
      board[0] > 0 ||
      board[25] < 0 ||
      [1, -1].some((s) => borneOff(board, s) < 0 || borneOff(board, s) >= 15) ||
      !Array.isArray(dice) ||
      ![0, 2, 4].includes(dice.length) ||
      !dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6) ||
      (dice.length === 4 && !dice.every((d) => d === dice[0])) ||
      (dice.length === 2 && dice[0] === dice[1]) ||
      !Array.isArray(moves) ||
      moves.length > dice.length ||
      (!turn && dice.length)
    )
      return null;
    let position = board,
      left = dice;
    for (const move of moves) {
      const valid = turns(position, turn, left).some(
        ([m]) => m.from === move.from && m.to === move.to && m.die === move.die,
      );
      if (!valid) return null;
      position = advance(position, turn, move);
      if (borneOff(position, turn) === 15) return null;
      left = without(left, move.die);
    }
    return game;
  } catch {
    return null;
  }
}

const checker = (side, count = "") =>
  `<i class="bg-stone ${side === 1 ? "ivory" : "onyx"}">${count}</i>`;
const pips = [
  [],
  [5],
  [1, 9],
  [1, 5, 9],
  [1, 3, 7, 9],
  [1, 3, 5, 7, 9],
  [1, 3, 4, 6, 7, 9],
];
function die(n, used, rolling = false) {
  const side = n === 1 || n === 6 ? 2 : 1;
  const top = 6 - side - Math.min(n, 7 - n);
  const faces = rolling ? [n, 7 - n, side, 7 - side, top, 7 - top] : [n];
  return `<span class="bg-die ${used ? "spent" : ""}" role="img" aria-label="${n}"><span class="bg-cube">${faces
    .map(
      (face) =>
        `<span class="bg-face">${pips[face].map((p) => `<i style="grid-area:${1 + Math.floor((p - 1) / 3)}/${1 + ((p - 1) % 3)}"></i>`).join("")}</span>`,
    )
    .join("")}</span></span>`;
}

export function openBackgammon(
  app,
  { lang, key, tone, audioContext, feedback, exit, network, invite, online },
) {
  const t = copy[lang],
    num = (n) => n.toLocaleString(lang);
  const controls = new AbortController();
  const { signal } = controls;
  const sound = boardSounds(audioContext, signal);
  const rollKey = key + ":auto-roll";
  let autoRoll = localStorage.getItem(rollKey) === "on";
  let drag,
    handledPointer,
    dropped = false;
  let live,
    remote,
    game = readGame(key),
    screen = game ? "play" : "menu",
    previous,
    pending,
    selected = null,
    timer,
    manual = false,
    sources = new Set(),
    paths = new Map(),
    justRolled = false;
  const name = (side) =>
    game.mode === "online"
      ? remote.side === (side === 1 ? "w" : "b")
        ? t.you
        : "#" + gameId(side)
      : game.mode === "local"
        ? side === 1
          ? t.white
          : t.black
        : side === 1
          ? t.you
          : t.cpu;
  const automatic = () => game.mode === "bot" && game.turn === -1;
  const gameId = (side) =>
    remote.game[side === 1 ? "w" : "b"].id.toLocaleString(lang, {
      useGrouping: false,
    });
  function enterOnline(token) {
    clearTimeout(timer);
    manual = false;
    selected = null;
    screen = "online";
    live = onlineBackgammon(app, {
      lang,
      t,
      network,
      invite: token,
      tone,
      board(state, labels, offline) {
        const changed =
          remote?.game.id !== state.game.id ||
          remote?.game.version !== state.game.version;
        justRolled =
          changed &&
          state.game.phase === "playing" &&
          state.game.position.dice.length > 0 &&
          (!remote?.game.position.dice.length ||
            remote?.game.id !== state.game.id ||
            remote.game.hands.length !== state.game.hands.length);
        if (changed || offline) selected = null;
        if (changed)
          manual =
            !justRolled &&
            state.game.position.dice.length > 0 &&
            remote?.game.id === state.game.id &&
            state.game.position.moves.length <
              remote.game.position.moves.length;
        const path =
          changed &&
          remote?.game.id === state.game.id &&
          state.game.version === remote.game.version + 1
            ? state.game.position.moves.slice(remote.game.position.moves.length)
            : [];
        const animate =
          path.length && app.querySelector(".bg-field") ? movement(path) : null;
        if (animate) queueMicrotask(animate);
        remote = state;
        game = state.game.position;
        const html = match(labels, offline);
        justRolled = false;
        return html;
      },
      leave() {
        clearTimeout(timer);
        manual = false;
        live = remote = null;
        game = readGame(key);
        selected = null;
        screen = "menu";
        render();
      },
    });
  }
  const current = () =>
    game.moves.reduce((b, m) => advance(b, game.turn, m), game.board);
  const remaining = () =>
    game.moves.reduce((d, m) => without(d, m.die), game.dice);
  const button = (id, label, cls = "", disabled = false) =>
    `<button data-bg="${id}" class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
  function back() {
    if (screen === "settling") return;
    cancelDrag();
    if (live) return live.back();
    clearTimeout(timer);
    if (screen === "menu") {
      controls.abort();
      exit();
      return;
    }
    if (screen === "won") game = null;
    screen = screen === "help" ? previous : "menu";
    selected = null;
    render();
  }

  function play(mode) {
    manual = false;
    game = fresh(mode);
    screen = "play";
    selected = null;
    save();
  }
  function save() {
    if (game.turn && borneOff(current(), game.turn) === 15) {
      localStorage.removeItem(key);
      screen = "settling";
      feedback(true);
      render();
      timer = setTimeout(() => {
        screen = "won";
        tone(780);
        render();
      }, 520);
      return;
    } else localStorage.setItem(key, JSON.stringify(game));
    render();
  }
  function roll() {
    manual = false;
    game.opening = !game.turn;
    game.dice = rollDice(!game.turn);
    if (!game.turn) game.turn = game.dice[0] > game.dice[1] ? 1 : -1;
    justRolled = true;
    feedback();
    save();
  }
  function changeRollMode(e) {
    if (!e.target.matches(".bg-auto-roll input")) return;
    autoRoll = e.target.checked;
    localStorage.setItem(rollKey, autoRoll ? "on" : "off");
    // Leave animations, forced moves and the bot's timer alone.
    if (game.dice.length || automatic() || (live && !live.canMove())) return;
    selectPoint(null);
    app.querySelector(".bg-auto-roll input")?.focus({ preventScroll: true });
  }
  function movement(path) {
    const stones = (i) => app.querySelectorAll(`[data-bg="${i}"] .bg-stone`);
    const last = (i) => Array.from(stones(i)).at(-1);
    const board = current(),
      opponentBar = bar(-game.turn);
    const side = game.turn;
    // The local player already carried this checker to its destination.
    const origin = dropped ? null : last(path[0].from)?.getBoundingClientRect();
    const hits = [];
    path.forEach(({ to }, index) => {
      if (to !== null && board[to] === -game.turn)
        hits.push({ from: last(to)?.getBoundingClientRect(), index });
    });
    const duration = path.length === 1 ? 280 : Math.min(175, 420 / path.length);
    const instant =
      dropped || matchMedia("(prefers-reduced-motion: reduce)").matches;
    path.forEach(({ to }, i) =>
      sound(
        to === null ? "tray" : board[to] === -side ? "hit" : "place",
        instant ? i * 75 : duration * (i + 1) - 65,
      ),
    );
    return () => {
      if (
        !app.querySelector(".bg-field") ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      function fly(el, from, via = [], delay = 0) {
        if (!el || !from) return;
        const end = el.getBoundingClientRect();
        const frame = (x, y, scale = 1) => ({
          transform: `translate(${x - end.left}px,${y - end.top}px) scale(${scale})`,
          zIndex: 6,
        });
        const frames = [frame(from.left, from.top)];
        for (const to of [...via, end]) {
          frames.push(
            frame(
              (from.left + to.left) / 2,
              (from.top + to.top) / 2 - 12,
              1.13,
            ),
            frame(to.left, to.top),
          );
          from = to;
        }
        el.animate(frames, {
          duration: duration * (via.length + 1),
          delay,
          fill: "backwards",
          easing: "ease-in-out",
        });
      }
      if (origin) {
        const via = path.slice(0, -1).map(({ to }) => {
          const point = app.querySelector(`[data-bg="${to}"]`);
          return (
            last(to) || point.querySelector("span")
          ).getBoundingClientRect();
        });
        const to = path.at(-1).to;
        const destination =
          to === null
            ? Array.from(
                app.querySelectorAll(`[data-tray="${side}"] .bg-stone`),
              ).at(-1)
            : last(to);
        fly(destination, origin, via);
      }
      if (!hits.length) return;
      const captured = Array.from(stones(opponentBar)).slice(-hits.length);
      hits.forEach(({ from, index }, i) => {
        fly(captured[i], from, [], index * duration);
      });
    };
  }
  function move(path) {
    manual = false;
    const animate = movement(path);
    game.moves.push(...path);
    selected = null;
    if (!automatic()) feedback();
    save();
    animate();
  }
  function finish() {
    game.board = current();
    game.turn *= -1;
    game.opening = false;
    game.dice = [];
    game.moves = [];
    selected = null;
    save();
  }
  async function playPath(path, byDrag = false) {
    dropped = byDrag;
    try {
      if (!live) return move(path);
      await live.request(
        path.length === 1
          ? { action: "move", ...path[0] }
          : { action: "movePath", from: path[0].from, to: path.at(-1).to },
      );
    } finally {
      dropped = false;
    }
  }
  function selectPoint(point) {
    selected = point;
    if (live) live.render();
    else render();
  }
  const targetOf = (id) => (id === "off" ? null : Number(id));
  function choose(id) {
    const target = targetOf(id);
    const path = paths.get(target);
    if (path) return playPath(path);
    if (sources.has(target)) selectPoint(selected === target ? null : target);
  }

  function grab(e) {
    if (e.isPrimary) handledPointer = null;
    if (drag || !e.isPrimary || e.button !== 0 || (live && !live.canMove()))
      return;
    const point = e.target.closest(".bg-point");
    if (!point) return;
    const from = Number(point.dataset.bg);
    if (!sources.has(from)) return;
    handledPointer = e.pointerId;
    e.preventDefault();
    // Selecting a checker replaces the board, so capture on the stable parent.
    app.setPointerCapture(e.pointerId);
    const previous = selected;
    // An occupied destination can also be the start of a new drag.
    const tapPath = paths.get(from);
    if (from !== selected) selectPoint(from);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      previous,
      tapPath,
      stone: app.querySelector(".bg-point.picked .bg-stone:last-child"),
    };
  }
  function follow(e) {
    if (drag?.id !== e.pointerId) return;
    if (!drag.stone.isConnected) return clearDrag();
    const { clientX: x, clientY: y } = e;
    if (!drag.ghost) {
      if (Math.hypot(x - drag.x, y - drag.y) < 5) return;
      const ghost = (drag.ghost = drag.stone.cloneNode(false));
      ghost.classList.add("bg-carried");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.width = drag.stone.offsetWidth + "px";
      drag.stone.classList.add("bg-lifted");
      app.append(ghost);
    }
    const offset = e.pointerType === "touch" ? "-135%" : "-50%";
    drag.ghost.style.transform = `translate(${x}px,${y}px) translate(-50%,${offset}) scale(1.2)`;
    const over = document
      .elementFromPoint(x, y)
      ?.closest(".bg-point.dest, .bg-tray:enabled");
    if (over !== drag.over) {
      drag.over?.classList.remove("bg-drop");
      drag.over = over;
      over?.classList.add("bg-drop");
    }
  }
  function clearDrag() {
    const held = drag;
    drag = null;
    held.ghost?.remove();
    held.stone.classList.remove("bg-lifted");
    held.over?.classList.remove("bg-drop");
    return held;
  }
  function cancelDrag(e) {
    if (!drag || (e?.pointerId != null && drag.id !== e.pointerId)) return;
    const held = clearDrag();
    if (app.hasPointerCapture(held.id)) app.releasePointerCapture(held.id);
    if (held.stone.isConnected) selectPoint(held.previous);
  }
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    follow(e);
    if (!drag) return;
    const held = clearDrag();
    if (live && !live.canMove()) return;
    if (!held.ghost) {
      if (held.tapPath) return playPath(held.tapPath);
      if (held.previous === selected) selectPoint(null);
      return;
    }
    const path = held.over && paths.get(targetOf(held.over.dataset.bg));
    if (path) return playPath(path, true);
    selectPoint(held.previous);
  }
  function click(e) {
    if (drag || screen === "settling") return;
    // Touch can retarget its compatibility click to a newly rendered button.
    // A real second tap has its own pointerdown. Keyboard clicks have detail 0.
    if (
      e.detail &&
      handledPointer != null &&
      (e.pointerId == null || e.pointerId === handledPointer)
    ) {
      handledPointer = null;
      return;
    }
    const id = e.target.closest("[data-bg]")?.dataset.bg;
    if (live) {
      if (!id) return live.click(e);
      if (!live.canMove()) return;
      if (["roll", "undo", "end"].includes(id))
        return live.request({ action: id });
      return choose(id);
    }
    if (!id) return;
    if (id === "online") return enterOnline();
    if (id === "back") return back();
    if (id === "help") {
      previous = screen;
      screen = "help";
      render();
      return;
    }
    if (id === "bot" || id === "local") {
      if (!game) return play(id);
      pending = id;
      screen = "replace";
    } else if (id === "confirm") return play(pending);
    else if (id === "resume") screen = "play";
    else if (id === "again") return play(game.mode);
    else if (screen === "play" && !automatic()) {
      if (id === "roll") return roll();
      if (id === "end") return finish();
      if (id === "undo") {
        manual = true;
        game.moves.pop();
        selected = null;
        return save();
      }
      return choose(id);
    }
    render();
  }
  function menu() {
    const mode = (id, title, hint, art) =>
      button(
        id,
        `<span class="bg-mode-icon">${art}</span><span>${title}<small>${hint}</small></span>${icon("back")}`,
        "bg-mode",
      );
    return `<div class="bg-cover" aria-hidden="true"></div><h1 class="bg-choose">${lang === "fa" ? "شیوهٔ بازی را انتخاب کن" : "Choose a mode"}</h1>
      ${game ? button("resume", icon("play") + t.resume + " · " + (game.mode === "bot" ? t.cpu : t.local), "bg-primary") : ""}
      ${mode("online", lang === "fa" ? "بازی آنلاین" : "Play online", lang === "fa" ? "پیدا کردن حریف یا دعوت دوستان" : "Find a match or invite a friend", prize("world"))}
      ${mode("bot", t.bot, t.botHint, prize("bot"))}
      ${mode("local", t.local, t.localHint, prize("friends"))}
      ${button("help", glyph("book") + t.help, "bg-guide")}`;
  }
  function seat(board, side) {
    return `<div class="bg-seat ${game.turn === side ? "on" : ""}">${checker(side)}<b>${name(side)}</b>
    ${game.mode === "online" ? `<b dir="ltr" data-clock="${side === 1 ? "w" : "b"}"></b>` : game.turn === side ? `<small>${t.active}</small>` : ""}
    <div class="bg-metrics"><span>${t.pips} <b>${num(pipCount(board, side))}</b></span></div></div>`;
  }
  function tray(board, side) {
    const count = borneOff(board, side);
    const active = side === game.turn && paths.has(null);
    const total = num(count) + "/" + num(15);
    const slots = Array.from(
      { length: 15 },
      (_, i) =>
        `<span class="bg-slot">${i < count ? checker(side) : ""}</span>`,
    ).join("");
    return `<button class="bg-tray" data-tray="${side}" dir="ltr"
      aria-label="${name(side)} · ${active ? t.off : t.out} · ${total}"
      ${active ? 'data-bg="off"' : "disabled"}>
      <b>${total}</b><span class="bg-slots" aria-hidden="true">${slots}</span></button>`;
  }

  function table(board, left) {
    const point = (i) => {
      const side = Math.sign(board[i]),
        n = Math.abs(board[i]);
      const center = i === 0 || i === 25,
        top = i === 0 || (i >= 13 && i <= 24);
      const isFrom = sources.has(i);
      const path = paths.get(i);
      const cls = [
        "bg-point",
        top ? "top" : "bottom",
        center ? "bar" : i % 2 ? "dark" : "light",
        selected === i ? "picked" : path ? "dest" : isFrom ? "source" : "",
      ].join(" ");
      const stack = Array.from(
        { length: Math.min(n, center ? 3 : 5) },
        (_, k) =>
          checker(
            side,
            n > (center ? 3 : 5) && k === (center ? 2 : 4) ? num(n) : "",
          ),
      ).join("");
      const label =
        (center ? t.hit : t.point + " " + num(i)) +
        (n ? " · " + name(side) + " " + num(n) : "") +
        (path ? " · " + path.map((m) => num(m.die)).join(" + ") : "");
      return `<button class="${cls}" aria-label="${label}" data-bg="${i}" data-steps="${path?.length ?? 0}" ${isFrom ? "data-movable" : ""} ${isFrom || path ? "" : "disabled"}>
        ${center ? "" : `<span>${num(i)}</span>`}${stack}</button>`;
    };
    const cells = [
      13, 14, 15, 16, 17, 18, 0, 19, 20, 21, 22, 23, 24, 12, 11, 10, 9, 8, 7,
      25, 6, 5, 4, 3, 2, 1,
    ];
    let unused = left;
    const dice = game.dice
      .map((d) => {
        const spent = !unused.includes(d);
        if (!spent) unused = without(unused, d);
        return die(d, spent, justRolled);
      })
      .join("");
    return `<div class="bg-table" dir="ltr"><div class="bg-field">${cells.map(point).join("")}
      <div class="bg-dice ${game.opening ? "first-roll" : ""} ${justRolled ? "toss" : ""}">${dice}</div></div></div>`;
  }
  function match(labels, offline) {
    clearTimeout(timer);
    if (justRolled) sound("throw");
    const board = current(),
      left = remaining(),
      bot = automatic();
    const lines = turns(board, game.turn, left);
    const closing =
      screen === "settling" || (labels && remote.game.phase !== "playing");
    const waiting =
      closing || (labels && (offline || remote.side !== remote.game.turn));
    const forced = !bot && !waiting && !manual && forcedMove(lines);
    sources = new Set(
      bot || waiting || forced ? [] : lines.map(([m]) => m.from),
    );
    paths = sources.has(selected) ? checkerPaths(lines, selected) : new Map();
    const off = paths.has(null);
    const rolled = game.dice.length > 0,
      moved = game.moves.length > 0;
    // Keep the origin of each step through undo, reload and room updates.
    // An empty move list after a blocked roll also passes automatically.
    const allAutomatic = game.moves.every((m) => m.auto === true);
    const autoEnd = !waiting && !bot && rolled && !lines.length && allAutomatic;
    const shouldRoll = autoRoll && !bot && !waiting && !rolled;
    const canUndo =
      !waiting && !bot && moved && !autoEnd && !(forced && allAutomatic);
    function message() {
      if (closing) return t.done;
      if (waiting) return labels.other;
      if (shouldRoll) return t.rolling;
      if (!game.turn) return t.opening;
      if (forced) return t.forced;
      if (!rolled) return bot ? t.thinking : t.ready;
      if (autoEnd && moved) return t.passing;
      if (!lines.length) return moved ? t.done : t.blocked;
      if (bot) return t.thinking;
      if (selected !== null) return off ? t.tray : t.target;
      return board[bar(game.turn)] ? t.enter : t.pick;
    }
    if (forced || autoEnd || shouldRoll) {
      // Re-evaluate after each accepted step. A forced entry may open a choice.
      const position = game;
      timer = setTimeout(
        () => {
          if (game !== position || (live ? !live.canMove() : screen !== "play"))
            return;
          if (shouldRoll) {
            if (!autoRoll || game.dice.length) return;
            if (live) return live.request({ action: "roll" });
            return roll();
          }
          if (forced) return playPath([{ ...forced, auto: true }]);
          if (live) return live.request({ action: "end" });
          finish();
        },
        shouldRoll ? 650 : autoEnd && !moved ? 1100 : justRolled ? 820 : 450,
      );
    } else if (bot && !closing) {
      if (!rolled) timer = setTimeout(roll, 650);
      else if (!lines.length) timer = setTimeout(finish, moved ? 650 : 1400);
      else
        timer = setTimeout(
          () => move([botTurn(board, game.turn, lines)[0]]),
          justRolled ? 1050 : 700,
        );
    }
    const primary =
      waiting || autoEnd
        ? ""
        : !rolled
          ? button(
              "roll",
              die(5, false) + t.roll,
              "bg-primary",
              bot || shouldRoll,
            )
          : !lines.length && !bot
            ? button("end", t.end, "bg-primary")
            : "";
    const toggle = closing
      ? ""
      : `<label class="bg-auto-roll">
      <input type="checkbox" ${autoRoll ? "checked" : ""}>${t.autoRoll}
    </label>`;
    return (
      seat(board, -1) +
      tray(board, -1) +
      table(board, left) +
      tray(board, 1) +
      seat(board, 1) +
      `<div class="bg-message" role="status">${game.opening && !moved && selected === null ? (game.turn === 1 ? t.white : t.black) + " " + t.first + " · " : ""}${message()}</div>
      <div class="bg-actions">${canUndo ? button("undo", icon("undo") + t.undo, "bg-undo") : ""}${primary}${toggle}</div>`
    );
  }
  function render() {
    clearTimeout(timer);
    let html = "";
    if (screen === "menu") html = menu();
    if (screen === "play" || screen === "settling") html = match();
    if (screen === "help")
      html = `<article class="bg-panel bg-rules"><h2>${t.help}</h2>${t.rules.map((r) => `<p>${r}</p>`).join("")}${button("back", t.back, "bg-primary")}</article>`;
    if (screen === "replace")
      html = `<article class="bg-panel bg-replace">${prize("dice")}<h2>${t.replace}</h2>${button("confirm", t.start, "bg-primary")}${button("back", t.cancel, "bg-guide")}</article>`;
    if (screen === "won") {
      const result = score(current(), game.turn);
      const winner =
        game.mode === "bot" && game.turn === 1
          ? lang === "fa"
            ? "برنده شدی!"
            : "You win!"
          : name(game.turn) + " " + t.wins;
      html = `<article class="final-card bg-winner">${award(game.mode === "bot" && game.turn !== 1 ? "loss" : "medal", winner, t.result[result] + ` <bdi dir="ltr">×${num(result)}</bdi>`)}${button("again", glyph("return") + t.again, "bg-primary")}${button("back", t.menu, "bg-guide")}</article>`;
    }
    app.innerHTML = `<header><button class="back" data-bg="back" aria-label="${t.back}">${icon("back")}</button><h2>${t.title}</h2>
      ${screen === "play" ? `<button data-bg="help" aria-label="${t.help}">?</button>` : "<span></span>"}</header>${html}`;
    justRolled = false;
  }
  app.addEventListener("click", click, { signal });
  app.addEventListener("change", changeRollMode, { signal });
  app.addEventListener("pointerdown", grab, { signal });
  app.addEventListener("pointermove", follow, { signal });
  app.addEventListener("pointerup", release, { signal });
  app.addEventListener("pointercancel", cancelDrag, { signal });
  app.addEventListener("lostpointercapture", cancelDrag, { signal });
  window.addEventListener("blur", cancelDrag, { signal });
  if (invite || online) enterOnline(invite);
  else render();
  return {
    back,
    openInvite(token) {
      if (live) live.openInvite(token);
      else enterOnline(token);
    },
  };
}
