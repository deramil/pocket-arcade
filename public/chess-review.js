import { Chess } from "./chess.js";
import { analyze, grade, terminalScore, whiteShare } from "./chess-analysis.js";
import { icon } from "./art.js";

const labels = {
  en: {
    reply: "Best reply",
    best: "Best",
    good: "Good",
    inaccuracy: "Inaccuracy",
    mistake: "Mistake",
    blunder: "Blunder",
    analyzing: "Analyzing",
    done: "Analysis complete",
    depth: "Depth",
    start: "Initial position",
    accuracy: "Estimated accuracy",
    missed: "Missed a forced mate",
    allows: "Allows a forced mate",
    loss: "Evaluation loss",
    bestMove: "Recommended",
    line: "View line",
    played: "Game",
    flip: "Flip",
    summary: "Game summary",
    moves: "All moves",
    advantage: "Evaluation · + favors White",
    error: "Engine unavailable. Replay still works.",
    deep: "Deeper analysis",
    key: "Biggest swing",
    guide:
      "Accuracy is an estimate based on how much each move reduced the player’s chances. The engine’s first choice gets full credit.",
    pgn: "Download PGN",
    mate: "Mate",
    source: "Source",
    next: "Next",
    prev: "Previous",
    first: "Start",
    last: "End",
  },
  fa: {
    reply: "بهترین پاسخ حریف",
    best: "بهترین",
    good: "خوب",
    inaccuracy: "بی‌دقتی",
    mistake: "اشتباه",
    blunder: "اشتباه بزرگ",
    analyzing: "در حال تحلیل",
    done: "تحلیل کامل شد",
    depth: "عمق",
    start: "وضعیت شروع",
    accuracy: "دقت تخمینی",
    missed: "فرصت مات اجباری از دست رفت",
    allows: "حریف راه قطعی برای مات کردن دارد",
    loss: "افت ارزیابی",
    bestMove: "پیشنهاد موتور",
    line: "نمایش ادامه",
    played: "بازگشت به بازی",
    flip: "چرخش",
    summary: "خلاصهٔ بازی",
    moves: "همهٔ حرکت‌ها",
    advantage: "ارزیابی · مثبت به سود سفید",
    error: "موتور در دسترس نیست. مرور حرکت‌ها فعاله.",
    deep: "تحلیل عمیق‌تر",
    key: "بیشترین افت",
    guide:
      "دقت برآوردی از تأثیر حرکت‌ها روی شانس بازیکنه. انتخاب اول موتور امتیاز کامل می‌گیره.",
    pgn: "دانلود PGN",
    mate: "مات",
    source: "کد منبع",
    next: "بعدی",
    prev: "قبلی",
    first: "شروع",
    last: "پایان",
  },
};

export function readGames(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    return list.filter(
      (g) =>
        g &&
        Number.isFinite(g.date) &&
        [0, 1, 2, 3].includes(g.level) &&
        ["w", "b"].includes(g.side) &&
        Array.isArray(g.moves) &&
        g.moves.length &&
        g.moves.every((m) => typeof m === "string"),
    );
  } catch {
    return [];
  }
}

function title(g, t) {
  const result = !g.result
    ? t.stopped
    : !g.result.winner
      ? t.draw
      : g.result.winner === g.side
        ? t.won
        : t.lost;
  return `${g.level ? t.bot + " · " + (t.levels[g.level - 1] || "") : g.friendly ? t.friendly : t.live} · ${result}`;
}

export function recentGames(games, lang, t, button, newer, older, pending) {
  if (!games.length && !newer) return "";
  const controls =
    newer || older
      ? `<footer>${newer ? button("newer", t.newer) : ""}${older ? button("older", t.older) : ""}</footer>`
      : "";
  function info(g) {
    const date = new Date(g.date).toLocaleString(lang, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const delta = (g.side === "w" ? 1 : -1) * g.result?.delta;
    const rating = Number.isFinite(delta)
      ? ` · <bdi dir="ltr">Elo ${delta > 0 ? "+" : ""}${delta}</bdi>`
      : "";
    const reason = g.result?.reason;
    const end = reason ? (reason === "resign" ? t.resigned : t[reason]) : "";
    return `<span>${title(g, t)}${rating}<small>${date}</small><small>${t[g.side]} · ${g.moves.length.toLocaleString(lang)} ${t.ply}${end ? " · " + end : ""}${pending.has(g.id) ? " · " + t.pending : ""}</small></span>`;
  }
  return `<section class="rv-recent"><article><h2>${t.recent}</h2>${games
    .map((g, i) =>
      button(
        "recent-" + i,
        info(g) + `<b>${g.moves.length ? t.review : t.noMoves}</b>`,
        !g.result
          ? "pending"
          : !g.result.winner
            ? "draw"
            : g.result.winner === g.side
              ? "won"
              : "lost",
        !g.moves.length,
      ),
    )
    .join(
      "",
    )}${controls}${pending.size ? button("syncHistory", t.retry) : ""}</article></section>`;
}

const moveNumber = (i) => Math.ceil(i / 2) + (i % 2 ? ". " : "... ");
function arrow(move, orientation) {
  if (!move) return "";
  const xy = (square) => {
    const x = square.charCodeAt(0) - 97 + 0.5,
      y = 8.5 - Number(square[1]);
    return orientation === "w" ? [x, y] : [8 - x, 8 - y];
  };
  const [x, y] = xy(move.from),
    [a, b] = xy(move.to);
  const length = Math.hypot(a - x, b - y);
  const angle = (Math.atan2(b - y, a - x) * 180) / Math.PI;
  return `<svg aria-hidden="true" class="rv-arrow" viewBox="0 0 8 8">
    <g transform="translate(${x} ${y}) rotate(${angle})" opacity=".85" fill="#1e986a">
    <path d="M.18 -.075 H${length - 0.44} V-.2 L${length - 0.09} 0 L${length - 0.44} .2 V.075 H.18Z"/></g></svg>`;
}
function evaluation(score, l) {
  if (!score) return "…";
  if (score.mate === 0) return l.mate;
  const sign = score.cp > 0 ? "+" : score.cp < 0 ? "−" : "";
  return (
    sign +
    (score.mate ? "M" + score.mate : (Math.abs(score.cp) / 100).toFixed(2))
  );
}

function exportGame(game, board) {
  const name = game.level ? "Bot " + game.level : "Opponent";
  const result = !game.result
    ? "*"
    : game.result.winner === "w"
      ? "1-0"
      : game.result.winner === "b"
        ? "0-1"
        : "1/2-1/2";
  board.header(
    "Event",
    game.level ? "Practice" : game.friendly ? "Friendly" : "Ranked",
    "Site",
    "Pocket Arcade",
    "Date",
    new Date(game.date).toISOString().slice(0, 10).replaceAll("-", "."),
    "White",
    game.side === "w" ? "You" : name,
    "Black",
    game.side === "b" ? "You" : name,
    "Result",
    result,
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([board.pgn()], { type: "application/x-chess-pgn" }),
  );
  a.download = "chess-" + game.date + ".pgn";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export function openReview({ app, game, lang, t, num, button, grid, cache }) {
  const l = labels[lang],
    board = new Chess();
  let moves;
  try {
    moves = game.moves.map((san) => board.move(san, { strict: true }));
  } catch {
    app.innerHTML =
      button("back", icon("back") + t.back, "back") +
      "<p>" +
      (lang === "fa"
        ? "سابقهٔ حرکت‌ها قابل خواندن نیست."
        : "Could not read this game.") +
      "</p>";
    return { close() {}, action() {} };
  }
  const terminal = terminalScore(board);
  let ply = 1,
    orientation = game.side,
    variation = null,
    reply = false,
    stop,
    failed = false,
    refresh;
  const $ = (s) => app.querySelector(s);
  app.innerHTML = `<header>${button("back", icon("back") + '<span class="sr-only">' + t.back + "</span>", "back")}<strong>${t.review}</strong></header>
    <div class="rv">
      <div class="rv-top"><b>${title(game, t)}</b>${button("flip", "↻ " + l.flip)}</div>
      <div class="rv-progress"></div>
      <div class="rv-board"></div>
      <div class="rv-nav" dir="ltr"></div>
      <div class="rv-mark"></div>
      <div class="rv-plot"></div>
      <div class="rv-summary"></div>
      <div class="rv-list" dir="ltr"></div>
      <footer>${button("pgn", l.pgn)}<span class="rv-deep"></span></footer>
      <div class="rv-credits" dir="ltr">Stockfish 17.1 Lite · <a href="/stockfish-license.txt" target="_blank" rel="noopener">GPLv3</a> · <a href="https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f" target="_blank" rel="noopener">${l.source}</a></div>
    </div>`;
  window.scrollTo(0, 0);
  const fen = (i) => (i ? moves[i - 1].after : moves[0].before);
  const rating = (i) =>
    i && grade(cache.scores[i - 1], cache.scores[i], moves[i - 1]);
  const lineStart = () => (reply ? ply : Math.max(0, ply - 1));
  const line = (start = lineStart()) => {
    const pos = new Chess(fen(start));
    return (cache.scores[start]?.pv || []).map((uci) =>
      pos.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4],
      }),
    );
  };

  function showBoard() {
    const alt = variation !== null,
      index = alt ? variation : ply;
    const steps = alt ? line() : moves;
    const move = steps[index - 1];
    const pos = new Chess(alt ? move?.after || fen(lineStart()) : fen(ply));
    $(".rv-board").innerHTML =
      grid({ moves: move ? [move] : [] }, pos, orientation, true) +
      (alt ? arrow(move, orientation) : "");
    const nav = (id, sign, label, disabled) =>
      `<button data-chess="${id}" aria-label="${label}" ${disabled ? "disabled" : ""}>${sign}</button>`;
    $(".rv-nav").innerHTML =
      nav("first", "«", l.first, !index) +
      nav("prev", "‹", l.prev, !index) +
      `<b>${num(index)} / ${num(steps.length)}</b>` +
      nav("next", "›", l.next, index === steps.length) +
      nav("last", "»", l.last, index === steps.length);
  }

  function detail() {
    const m = moves[ply - 1],
      score = cache.scores[ply],
      before = cache.scores[Math.max(0, ply - 1)],
      mark = rating(ply);
    const sequence = line();
    const response =
      mark && !["best", "good"].includes(mark.label) && score.pv.length
        ? line(ply)[0]
        : null;
    const loss =
      mark &&
      !mark.allows &&
      !mark.missed &&
      before.mate == null &&
      score.mate == null &&
      mark.loss > 0
        ? (Math.abs(before.cp - score.cp) / 100).toFixed(2)
        : null;
    const note = mark?.allows
      ? l.allows
      : mark?.missed
        ? l.missed
        : loss
          ? l.loss + " " + loss
          : "";
    const tag = mark ? `<b class="rv-${mark.label}">${l[mark.label]}</b>` : "";
    const played = `<div class="ch-line"><strong dir="ltr">${m ? moveNumber(ply) + m.san : l.start}</strong>${tag}
      <bdi dir="ltr">${ply ? evaluation(before, l) + " → " : ""}${evaluation(score, l)}</bdi></div>`;
    $(".rv-mark").innerHTML =
      variation !== null
        ? `<div class="ch-line"><b>${reply ? l.reply : l.bestMove}</b>${button("line", l.played)}</div><div class="rv-pv" dir="ltr">${sequence.map((m, i) => button("pv-" + (i + 1), m.san, i + 1 === variation ? "active" : "")).join("")}</div>`
        : played +
          (note ? `<small>${note}</small>` : "") +
          (sequence.length
            ? `<div class="ch-line"><span>${l.bestMove} <bdi dir="ltr">${sequence[0].san}</bdi></span><small>${l.depth} ${num(before.depth)}</small>${button("line", l.line)}</div>`
            : "") +
          (response
            ? button(
                "reply",
                l.reply + " · <bdi dir='ltr'>" + response.san + "</bdi>",
                "rv-reply",
              )
            : "");
  }

  function plot() {
    const x = (i) => (i / moves.length) * 300;
    const points = cache.scores.map(
      (s, i) => x(i) + "," + (60 - 56 * whiteShare(s.cp)),
    );
    const curve = points.length
      ? `<polygon points="0,64 ${points.join(" ")} ${x(points.length - 1)},64" fill="#efe9ff"/>
      <polyline points="${points.join(" ")}" fill="none" stroke="#ad8aff" stroke-width="2"/>`
      : "";
    $(".rv-plot").innerHTML = `<small>${l.advantage}</small>
      <svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-label="${l.advantage}">
      ${curve}<path d="M0 32H300" stroke="#968dad" stroke-dasharray="3 3"/>
      <path d="M${x(ply)} 0V64" stroke="#fc8656" stroke-width="3"/></svg>`;
  }
  $(".rv-plot").onclick = (e) => {
    const rect = $(".rv-plot svg").getBoundingClientRect();
    if (e.clientY >= rect.top)
      go(Math.round(((e.clientX - rect.left) / rect.width) * moves.length));
  };

  function report() {
    const scores = cache.scores;
    const done = scores.length > moves.length;
    const progress = Math.max(0, scores.length - 1);
    $(".rv-progress").innerHTML =
      `<div class="ch-line"><span>${failed ? l.error : done ? l.done : l.analyzing}</span>
      ${failed ? button("retryReview", t.retry) : `<b dir="ltr">${num(progress)} / ${num(moves.length)}</b>`}</div>
      <progress max="${moves.length}" value="${progress}"></progress>`;
    const marks = moves.map((_, i) => rating(i + 1));
    const groups = ["w", "b"].map((c) =>
      marks.filter((g, i) => g && moves[i].color === c),
    );
    const average = (gs) =>
      gs.length
        ? num(Math.round(gs.reduce((n, g) => n + g.accuracy, 0) / gs.length)) +
          "%"
        : "—";
    const row = (name, values, cls = "") =>
      `<div class="rv-row"><span class="${cls}">${name}</span>${values.map((v) => `<b>${v}</b>`).join("")}</div>`;
    const worst = marks.reduce(
      (k, g, i) => (g && g.loss > (marks[k]?.loss ?? 0) ? i : k),
      -1,
    );
    const jump =
      worst >= 0
        ? button(
            "at-" + (worst + 1),
            l.key +
              " · <bdi>" +
              moveNumber(worst + 1) +
              moves[worst].san +
              "</bdi>",
            "rv-jump",
          )
        : "";
    $(".rv-summary").innerHTML =
      row(
        l.summary,
        ["w", "b"].map(
          (c) => t[c] + (c === game.side ? " (" + t.you + ")" : ""),
        ),
      ) +
      row(l.accuracy, groups.map(average), "rv-best") +
      ["best", "good", "inaccuracy", "mistake", "blunder"]
        .map((key) =>
          row(
            l[key],
            groups.map((gs) => num(gs.filter((g) => g.label === key).length)),
            "rv-" + key,
          ),
        )
        .join("") +
      jump +
      `<p>${l.guide}</p>`;
    $(".rv-list").innerHTML =
      `<h3 dir="auto">${l.moves}</h3>` +
      moves
        .map((m, i) => {
          const label = marks[i]?.label;
          const name = `<b>${m.san}</b><small class="rv-${label || ""}">${label ? l[label] : "…"}</small>`;
          return (
            (i % 2 ? "" : `<small>${Math.floor(i / 2) + 1}.</small>`) +
            button("at-" + (i + 1), name, ply === i + 1 ? "current" : "")
          );
        })
        .join("");
    $(".rv-deep").innerHTML = cache.deep
      ? ""
      : button("deeper", l.deep, "", !done);
    detail();
    plot();
  }

  function go(i, alt = false) {
    if (alt) variation = i;
    else {
      variation = null;
      reply = false;
      ply = Math.max(0, Math.min(moves.length, i));
    }
    showBoard();
    detail();
    plot();
    $(".rv-list .current")?.classList.remove("current");
    $('.rv-list [data-chess="at-' + ply + '"]')?.classList.add("current");
  }
  function run() {
    failed = false;
    report();
    if (cache.scores.length > moves.length) return;
    stop = analyze(
      moves,
      cache.scores,
      terminal,
      cache.deep,
      () => {
        if (cache.scores.length > moves.length) {
          clearTimeout(refresh);
          refresh = null;
          report();
        } else if (!refresh) {
          refresh = setTimeout(() => {
            refresh = null;
            report();
          }, 250);
        }
      },
      () => {
        failed = true;
        report();
      },
    );
  }
  function close() {
    clearTimeout(refresh);
    stop?.();
    window.scrollTo(0, 0);
  }
  function action(id) {
    if (id === "flip") {
      orientation = orientation === "w" ? "b" : "w";
      showBoard();
    } else if (id === "line") variation === null ? go(1, true) : go(ply);
    else if (id === "reply") {
      reply = true;
      go(1, true);
    } else if (id.startsWith("pv-")) go(Number(id.slice(3)), true);
    else if (id.startsWith("at-")) {
      go(Number(id.slice(3)));
      $(".rv-board").scrollIntoView({ block: "start" });
    } else if (id === "retryReview") run();
    else if (id === "deeper") {
      cache.deep = true;
      cache.scores = [];
      go(ply);
      window.scrollTo(0, 0);
      run();
    } else if (id === "pgn") exportGame(game, board);
    else {
      const current = variation ?? ply;
      const limit = variation === null ? moves.length : line().length;
      const to = {
        first: 0,
        last: limit,
        prev: current - 1,
        next: current + 1,
      }[id];
      if (Number.isInteger(to)) go(to, variation !== null);
    }
  }
  showBoard();
  run();
  return { close, action };
}
