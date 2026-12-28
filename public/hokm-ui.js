import {
  startHokm,
  moveHokm,
  advanceHokm,
  viewHokm,
  botHokm,
  pauseMs,
  dealPlan,
} from "./hokm.js";
import { dealCards, returnCards } from "./hokm-deal.js";
import { createMotion } from "./hokm-motion.js";
import { hokmViews } from "./hokm-views.js";
import { bindHand } from "./hokm-cards.js";
import { cardSounds } from "./hokm-sound.js";
import { clearInvite, clockText } from "./room-client.js";

export function openHokm(app, options) {
  const { lang, key, network, invite } = options;
  const views = hokmViews(lang),
    { t } = views;
  const sound = cardSounds(options.audioContext);
  const recentKey = key + ":friends";
  let recent = [];
  try {
    recent = JSON.parse(localStorage.getItem(recentKey) || "[]")
      .filter(Number.isSafeInteger)
      .slice(0, 3);
  } catch {}
  let n = 4,
    remote,
    preview,
    local,
    saved,
    timer,
    slot,
    skew = 0,
    dialog = "",
    issue = "",
    offline = false,
    pending = false,
    closed = false,
    selected = [];
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  const current = () =>
    local
      ? {
          seat: 0,
          n: local.n,
          seats: Array(local.n).fill(null),
          board: viewHokm(local, 0),
        }
      : remote?.game;
  const channel = network.open("hokm", lang, {
    update,
    refresh: () => call("status"),
    offline() {
      offline = true;
      if (!local) render();
    },
  });
  function tick() {
    const el = app.querySelector("time"),
      g = current();
    if (el && g)
      el.textContent = clockText(
        g.deadline - Math.max(Date.now() + skew, g.dealUntil || 0),
      );
  }
  const clock = setInterval(tick, 250);
  const motion = createMotion(app, sound);
  function render(plan) {
    const g = current();
    const clearing =
      g?.board?.phase === "interval" ||
      (g?.board?.phase === "finished" &&
        !!app.querySelector('[data-phase="collect"]'));
    const from = motion.before();
    if (app.querySelector(".hk-dealing,.hk-clearing")) sound.stop();
    let title = views.title,
      body;
    if (dialog === "help") body = views.rules(n);
    else if (dialog) body = views.confirm(local, dialog === "replace");
    else if (g?.board) {
      title += " · " + views.count(g.n);
      body = views.table(g, selected, plan?.opening, clearing);
    } else if (g) {
      title = t("اتاق دوستان", "Friends room");
      if (g.search) title = views.title + " · " + views.count(g.n);
      if (!slot || g.seats[slot] || slot >= g.n)
        slot = g.n === 4 && !g.seats[2] ? 2 : g.seats.indexOf(null);
      body = views.lobby(
        g,
        slot,
        remote.linkBase,
        recent.filter((id) => !g.seats.includes(id)),
      );
    } else body = views.menu({ n, remote, preview, saved, offline });
    const warning =
      offline && !local
        ? t("در حال اتصال مجدد…", "Reconnecting…")
        : views.errors[issue] || issue;
    const focused = document.activeElement?.dataset.hk;
    app.innerHTML =
      views.header(title, options.sound()) +
      body +
      (warning ? `<div class="hk-toast" role="alert">${warning}</div>` : "");
    if (!clearing)
      bindHand(
        app.querySelector(".hk-hand"),
        () => !!local || (!pending && !offline),
      );
    let wait = 0;
    const surface = app.querySelector(".hk-surface");
    if (surface && clearing) {
      const elapsed = g.deadline
        ? Math.max(0, Date.now() + skew + pauseMs(g.board) - g.deadline)
        : 0;
      returnCards(surface, g, sound, elapsed, () => render());
    } else if (surface && plan) {
      const elapsed = g.dealUntil
        ? Math.max(0, Date.now() + skew + plan.duration - g.dealUntil)
        : 0;
      wait = dealCards(surface, g, plan, from, sound, elapsed);
    } else motion.after(g, from, skew);
    if (focused)
      app
        .querySelector(`[data-hk="${focused}"]:enabled`)
        ?.focus({ preventScroll: true });
    tick();
    return wait;
  }
  function changed(old, v) {
    if (!v || old?.phase !== v.phase || v.turn !== old?.turn) selected = [];
    if (!v) return;
    if (
      (v.phase === "trump" && (!old || old.round !== v.round)) ||
      (old?.phase === "trump" && v.phase === "play")
    )
      return dealPlan(v);
    if (
      v.lastDraw?.kept !== undefined &&
      v.lastDraw.kept !== old?.lastDraw?.kept
    )
      sound.play("place");
  }
  function update(data) {
    if (closed) return;
    const old = remote?.game;
    remote = data;
    offline = false;
    skew = data.now - Date.now();
    if (local) return;
    if (old?.invite && data.game?.id === old.id) {
      const friend = data.game.seats[old.invite.seat];
      if (friend) {
        recent = [friend, ...recent.filter((id) => id !== friend)].slice(0, 3);
        localStorage.setItem(recentKey, JSON.stringify(recent));
      }
    }
    issue = data.issue || "";
    if (data.preview) preview = data.preview;
    if (data.game) {
      n = data.game.n;
      preview = null;
    }
    if (old && !data.game && !pending) issue = "expired";
    if ((!data.game && old) || (!old && data.game)) dialog = "";
    changed(old?.board, data.game?.board);
    if (dialog === "leave" && data.game && data.game.id === old?.id && !issue)
      return;
    render(data.game?.dealUntil ? dealPlan(data.game.board) : undefined);
  }
  async function call(action, args = {}) {
    if (pending || closed || (offline && action !== "status")) return;
    const g = remote?.game;
    pending = true;
    try {
      const data = await channel.request({
        action,
        game: g?.id,
        version: g?.version,
        ...args,
      });
      update(data);
    } catch {
      offline = true;
      if (!closed && !local) render();
    } finally {
      pending = false;
    }
  }
  function step(old) {
    clearTimeout(timer);
    const v = structuredClone(viewHokm(local, 0));
    const plan = changed(old, v);
    saved = v.phase === "finished" ? null : { ...local };
    if (saved) {
      // The public draw belongs to the opening only. A resumed game keeps
      // its original Hakem without running the draw a second time.
      delete saved.reveals;
      localStorage.setItem(key, JSON.stringify(saved));
    } else localStorage.removeItem(key);
    const wait = render(plan);
    if (!saved || dialog) return;
    const delay = pauseMs(v) ?? (v.turn ? (v.phase === "draw" ? 650 : 840) : 0);
    if (delay)
      timer = setTimeout(() => {
        if (!advanceHokm(local))
          moveHokm(local, v.turn, botHokm(viewHokm(local, v.turn)));
        step(v);
      }, delay + wait);
  }
  function move(action, args = {}) {
    if (!local) return call(action, args);
    const before = structuredClone(viewHokm(local, 0));
    if (moveHokm(local, 0, { action, ...args })) step(before);
  }
  function exit() {
    closed = true;
    motion.clear();
    clearInterval(clock);
    clearTimeout(timer);
    sound.stop();
    channel.close();
    app.removeEventListener("click", click);
    options.exit();
  }
  function back() {
    if (dialog) {
      dialog = "";
      if (local) return step(viewHokm(local, 0));
    } else if (current()) {
      if (current().board?.phase === "finished" || current().search)
        return leave();
      dialog = "leave";
      clearTimeout(timer);
    } else if (preview) preview = null;
    else return exit();
    render();
  }
  function leave() {
    dialog = "";
    issue = "";
    selected = [];
    slot = null;
    if (local) {
      clearTimeout(timer);
      local = null;
      render();
    } else if (offline) exit();
    else call("leave");
  }
  async function openInvite(token) {
    clearInvite("hokm");
    await call("openLink", { token });
  }
  function click(e) {
    const el = e.target.closest("[data-hk]");
    if (!el || el.disabled) return;
    const [a, value] = el.dataset.hk.split(":");
    const i = Number(value);
    options.audioContext();
    if (a === "sound") {
      options.toggleSound();
      sound.stop();
      if (options.sound()) sound.play("place");
      el.innerHTML = views.soundIcon(options.sound());
      el.setAttribute("aria-pressed", options.sound());
      return;
    }
    if (a === "back") return back();
    if (!local && pending && !["size", "local", "resume", "help"].includes(a))
      return;
    issue = "";
    switch (a) {
      case "size":
        n = i;
        break;
      case "slot":
        slot = i;
        break;
      case "help":
        dialog = "help";
        break;
      case "local":
        if (saved) {
          dialog = "replace";
          break;
        }
      case "again":
      case "resume":
        dialog = "";
        local = a === "resume" ? saved : startHokm(n);
        n = local.n;
        return step();
      case "leave":
        return leave();
      case "join":
      case "create":
        slot = null;
        return call(a, { n });
      case "link":
        return call(a, { seat: slot });
      case "friend": {
        const input = app.querySelector("input");
        input.value = String(i);
        return;
      }
      case "invite": {
        const raw = app
          .querySelector("input")
          .value.trim()
          .replace(/[۰-۹٠-٩]/g, (d) => d.charCodeAt(0) & 15);
        return call("invite", {
          seat: slot,
          target: /^\d+$/.test(raw) ? Number(raw) : 0,
        });
      }
      case "copy": {
        const field = app.querySelector("input");
        field.select();
        navigator.clipboard
          ?.writeText(field.value)
          .then(() => (el.textContent = t("کپی شد", "Copied")))
          .catch(() => field.select());
        return;
      }
      case "accept":
      case "decline":
        preview = null;
        return call(a, { token: value });
      case "dismiss":
        preview = null;
        break;
      case "cancelInvite":
      case "search":
      case "bots":
        return call(a);
      case "trump":
        return move(a, { suit: i });
      case "keep":
      case "burn":
        return move("draw", { keep: a === "keep" });
      case "card":
        if (current().board.phase === "play")
          return motion.select(el, () => move("play", { card: i }));
        selected = selected.includes(i)
          ? selected.filter((c) => c !== i)
          : [...selected, i];
        // Keep the live buttons so selecting and deselecting transition in place.
        views.markDiscards(app, current(), selected);
        return;
      case "discard":
        return move("discard", { cards: selected });
    }
    render();
  }
  app.addEventListener("click", click);
  render();
  if (invite) openInvite(invite);
  else call("status");
  return { back, openInvite };
}
