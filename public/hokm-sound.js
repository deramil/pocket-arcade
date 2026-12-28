// The three isolated throws share a file with a soft felt slide.
export function cardSounds(context) {
  const sources = new Set();
  const clips = new Map();
  let last = -1,
    epoch = 0;
  function load(ctx, name) {
    if (!clips.has(name)) {
      clips.set(
        name,
        fetch("/hokm-" + name + ".mp3")
          .then((r) => r.arrayBuffer())
          .then((bytes) => ctx.decodeAudioData(bytes))
          .catch(() => {
            clips.delete(name);
            return null;
          }),
      );
    }
    return clips.get(name);
  }
  const initial = context();
  if (initial) for (const name of ["riffle", "toss"]) load(initial, name);
  function stop() {
    epoch++;
    for (const node of sources) node.stop();
    sources.clear();
  }
  function play(kind, times = [0, 85, 170, 255, 340], delay = 0) {
    if (document.hidden) return;
    const ctx = context();
    if (!ctx || ctx.state === "closed") return;
    if (kind === "place" || kind === "riffle" || kind === "sweep") {
      const start = ctx.currentTime + delay / 1000,
        token = epoch;
      if (kind === "place")
        last = (last + 1 + Math.floor(Math.random() * 2)) % 3;
      const index = kind === "sweep" ? 3 : last;
      const riffle = kind === "riffle";
      load(ctx, riffle ? "riffle" : "toss").then((buffer) => {
        if (
          !buffer ||
          token !== epoch ||
          ctx.state === "closed" ||
          document.hidden
        )
          return;
        const late = Math.max(0, ctx.currentTime - start);
        const length = (riffle ? buffer.duration : 0.49) - late;
        if (length <= 0) return;
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(ctx.destination);
        sources.add(node);
        node.onended = () => sources.delete(node);
        node.start(
          Math.max(start, ctx.currentTime),
          (riffle ? 0 : index * 0.5) + late,
          length,
        );
      });
      return;
    }
    function stroke(offset, duration, frequency, level) {
      const size = Math.ceil(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) {
        const t = i / size;
        samples[i] =
          (Math.random() * 2 - 1) *
          Math.min(1, t * 20) *
          Math.exp(-4 * t) *
          level;
      }
      const node = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      node.buffer = buffer;
      filter.type = "bandpass";
      filter.Q.value = 0.85;
      const at = ctx.currentTime + offset + delay / 1000;
      filter.frequency.setValueAtTime(frequency, at);
      filter.frequency.exponentialRampToValueAtTime(
        frequency * 0.42,
        at + duration,
      );
      node.connect(filter).connect(ctx.destination);
      sources.add(node);
      node.onended = () => sources.delete(node);
      node.start(at);
    }
    if (kind === "deal") {
      for (const ms of times) {
        stroke(ms / 1000, 0.105, 2900 + Math.random() * 920, 0.21);
        stroke(ms / 1000 + 0.049, 0.055, 720, 0.26);
      }
    }
  }
  return { play, stop };
}
