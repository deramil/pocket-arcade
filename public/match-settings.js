// The server and both clients use the same units and allowed match lengths.
export const matchRules = {
  chess: {
    seconds: 300,
    presets: [60, 120, 180, 300, 600, 900, 1800, 3600, 5400, 7200],
    targets: [1],
    increment: 0,
  },
  backgammon: {
    seconds: 180,
    presets: [60, 120, 180, 300, 420, 600, 900, 1200, 1800, 3600],
    targets: [1, 3, 5, 7],
    increment: 10,
  },
};
export const maxSeconds = 24 * 60 * 60;
export const minSeconds = 60;
export const initialMs = ({ seconds, target }) => seconds * target * 1000;

export function settingsFor(
  kind,
  seconds = matchRules[kind].seconds,
  target = 1,
) {
  const rules = matchRules[kind];
  if (
    !Number.isSafeInteger(seconds) ||
    seconds < minSeconds ||
    seconds > maxSeconds ||
    !rules.targets.includes(target)
  )
    return null;
  return { seconds, target, increment: rules.increment };
}

export function remainingTime(g, side, now) {
  const running = g.phase === "playing" && g.turn === side;
  return Math.max(0, g[side].ms - (running ? Math.max(0, now - g.at) : 0));
}
