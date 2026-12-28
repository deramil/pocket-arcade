import {
  initialMs,
  remainingTime,
  settingsFor,
} from "./public/match-settings.js";

export function deadline(g) {
  if (g.phase === "interval") return g.nextAt;
  return g.phase === "playing" ? g.at + g[g.turn].ms : null;
}

export function prepare(g, settings = settingsFor(g.kind)) {
  g.settings = settings;
  g.phase = "lobby";
  g.ready = { w: false, b: false };
  g.w.ms = g.b.ms = initialMs(settings);
}

// A consent applies only to the exact settings shown. Simultaneous ready
// clicks can cross on the wire, but a proposal always invalidates both.
export function lobbyAction(g, side, body, now, adapter) {
  const other = side === "w" ? "b" : "w";
  const concurrent =
    body.action === "ready" && g.ready[other] && body.version === g.version - 1;
  if (g.version !== body.version && !concurrent) return false;
  if (body.action === "settings") {
    const { seconds, target, increment } = body;
    if (
      seconds === undefined ||
      target === undefined ||
      increment !== undefined
    )
      return false;
    const settings = settingsFor(g.kind, seconds, target);
    if (!settings) return false;
    if (g.settings.seconds === seconds && g.settings.target === target)
      return false;
    prepare(g, settings);
    g.proposedBy = side;
    return true;
  }
  if (
    !["ready", "unready"].includes(body.action) ||
    g.ready[side] === (body.action === "ready")
  )
    return false;
  g.ready[side] = body.action === "ready";
  if (g.ready.w && g.ready.b) {
    delete g.ready;
    delete g.proposedBy;
    startHand(g, adapter, now);
  }
  return true;
}

export function startHand(g, adapter, now) {
  Object.assign(g, adapter.start());
  g.phase = "playing";
  g.at = now;
  delete g.nextAt;
}

export function spend(g, side, now) {
  g[side].ms = remainingTime(g, side, now);
  g.at = now;
}
