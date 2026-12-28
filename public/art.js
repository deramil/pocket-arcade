const paths = {
  pad: "M8 6h8q4 0 5 5l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-5 5-5M6 11h4M8 9v4m7-1h.1M18 10h.1",
  back: "M20 12H4m7-7-7 7 7 7",
  undo: "M9 4l-6 6 6 6M3 10h12a5 5 0 0 1 0 10h-4",
  restart: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  hint: "M9 18q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4ZM10 22h4",
  play: "M6 4v16l14-8Z",
  levels: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4",
  world: "M2 12h20M12 2a10 10 0 1 1-.01 0M12 2q-9 10 0 20 9-10 0-20",
};
export const icon = (k) =>
  `<svg width="21" height="21" viewBox="0 0 24 24" fill="${k === "play" ? "currentColor" : "none"}" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="${paths[k]}"/></svg>`;

export const toolsArt = {
  undo: '<path fill="#fff4cc" d="M22 5 4 22l18 13v-9h9c14 0 12 18-1 16l-8-2-4 9C54 67 68 13 32 14H22Z"/>',
  organize:
    '<path fill="#a5ef59" d="M35 3 55 17 35 32v-8Q18 22 7 34 8 13 35 12Z"/><path fill="#ffdb4f" d="M25 57 5 43l20-15v8Q42 38 53 26 52 47 25 48Z"/>',
  extra:
    '<rect x="11" y="12" width="31" height="34" rx="6" fill="#edb46f"/><ellipse cx="26" cy="45" rx="21" ry="7" fill="#ffe4ae"/><ellipse cx="26" cy="12" rx="21" ry="8" fill="#fff0c7"/><ellipse cx="26" cy="12" rx="8" ry="3" fill="#996040"/><path d="M12 25q12 6 29 0M12 32q12 6 29 0" fill="none"/><path fill="#c6ff78" d="M40 30h10v8h8v10h-8v8H40v-8h-8V38h8Z"/>',
};
export function toolIcon(key) {
  return (
    '<svg viewBox="0 0 60 60" aria-hidden="true" stroke="#673817" stroke-width="2.4" stroke-linejoin="round">' +
    toolsArt[key] +
    "</svg>"
  );
}
