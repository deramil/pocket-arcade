// Kenney Casino Audio (CC0), converted to mono MP3 for mobile browsers.
const samples = new Map();
export function boardSounds(audioContext, signal) {
  const context = audioContext();
  if (!context) return () => {};
  for (const name of [
    "throw-a",
    "throw-b",
    "place-a",
    "place-b",
    "hit",
    "tray",
  ]) {
    if (samples.has(name)) continue;
    samples.set(
      name,
      fetch(`/bg-${name}.mp3`)
        .then((response) => response.arrayBuffer())
        .then((bytes) => context.decodeAudioData(bytes))
        .catch(() => {
          samples.delete(name);
        }),
    );
  }
  const next = { throw: false, place: false };
  return async (kind, delay = 0) => {
    if (signal.aborted || document.hidden) return;
    if (context.state === "suspended") audioContext();
    const name = Object.hasOwn(next, kind)
      ? kind + ((next[kind] = !next[kind]) ? "-a" : "-b")
      : kind;
    const buffer = await samples.get(name);
    if (!buffer || signal.aborted || context.state !== "running") return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = kind === "throw" ? 1 : 0.88;
    gain.gain.value = name === "throw-b" ? 0.95 : 0.61;
    source.connect(gain).connect(context.destination);
    source.start(context.currentTime + delay / 1000);
  };
}
