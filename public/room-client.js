import { roomChat } from "./room-chat.js";
import { remainingTime } from "./match-settings.js";

// Reuse the old guest credential so existing ratings and player numbers carry over.
function guestKey() {
  if (!localStorage.chessKey)
    localStorage.chessKey = Array.from(
      crypto.getRandomValues(new Uint8Array(32)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
  return localStorage.chessKey;
}

export function connectRooms(auth, notice) {
  const login = auth ? { auth } : { guest: guestKey() };
  let socket,
    seq = 0,
    ready = false,
    current,
    retry,
    delay = 800;
  const pending = new Map();
  function send(data) {
    if (ready && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(data));
      return true;
    }
    return false;
  }
  function connect() {
    clearTimeout(retry);
    const url = new URL("/ws", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = (socket = new WebSocket(url));
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", ...login }));
    ws.onmessage = (e) => {
      if (ws !== socket) return;
      if (e.data instanceof ArrayBuffer) return current?.chat.audio(e.data);
      const event = JSON.parse(e.data);
      if (event.summary) notice(event.summary);
      if (event.type === "ready") {
        ready = true;
        delay = 800;
        const queued = [...pending.values()];
        for (const call of queued) send(call.packet);
        if (!queued.length) current?.refresh();
      } else if (event.type === "reply") {
        pending.get(event.seq)?.finish(event.data);
      } else if (event.type === "change") {
        if (current && event.data?.kind === current.kind)
          current.update(event.data);
      } else current?.chat.event(event);
    };
    ws.onclose = () => {
      if (ws !== socket) return;
      ready = false;
      for (const call of pending.values()) call.finish();
      current?.chat.disconnect();
      current?.offline();
      retry = setTimeout(connect, delay);
      delay = Math.min(8000, delay * 2);
    };
  }
  function request(kind, body, signal) {
    return new Promise((resolve, reject) => {
      const packet = { type: "call", kind, seq: ++seq, body };
      const abort = () => finish();
      function finish(data) {
        pending.delete(packet.seq);
        clearTimeout(timeout);
        signal?.removeEventListener("abort", abort);
        if (data) resolve(data);
        else reject(Error("Disconnected"));
      }
      const timeout = setTimeout(() => {
        finish();
        socket.close();
      }, 12000);
      if (signal?.aborted) return abort();
      signal?.addEventListener("abort", abort, { once: true });
      pending.set(packet.seq, { packet, finish });
      if (ready && !send(packet)) abort();
    });
  }
  function open(kind, lang, callbacks) {
    current?.close();
    const chat = roomChat(lang, send, (buffer) => {
      if (ready && socket.readyState === 1 && socket.bufferedAmount < 16384)
        socket.send(buffer);
    });
    const handle = (current = {
      ...callbacks,
      kind,
      chat,
      login,
      request: (body, signal) => request(kind, body, signal),
      close() {
        if (current !== handle) return;
        current = null;
        chat.close();
        send({ type: "leave" });
        for (const call of pending.values()) call.finish();
      },
    });
    return handle;
  }
  window.addEventListener("online", () => {
    if (socket.readyState === 3) connect();
  });
  window.addEventListener("pagehide", () => {
    current?.chat.disconnect();
    socket.close();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && socket.readyState === 3) connect();
  });
  connect();
  return { open };
}

export function clearInvite(kind) {
  const url = new URL(location.href),
    key = kind + "Invite";
  url.searchParams.delete(key);
  if (url.hash.startsWith("#" + key + "=")) url.hash = "";
  history.replaceState(history.state, "", url);
}

export function clockText(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function tickRoom(app, state, skew) {
  const search = app.querySelector("[data-search-start]");
  if (search)
    search.textContent = clockText(
      Math.floor((Date.now() - Number(search.dataset.searchStart)) / 1000) *
        1000,
    );
  const time = Date.now() + skew;
  const countdown = app.querySelector(".cf-time");
  if (countdown && state?.outgoing)
    countdown.textContent = clockText(state.outgoing.expires - time);
  const g = state?.game;
  if (!g) return;
  const next = app.querySelector("[data-next-hand]");
  if (next) next.textContent = clockText(g.nextAt - time);
  for (const side of ["w", "b"]) {
    const el = app.querySelector('[data-clock="' + side + '"]');
    if (!el) continue;
    const ms = remainingTime(g, side, time);
    el.textContent = clockText(ms).padStart(5, "0");
    el.classList.toggle("low", ms <= 30000);
  }
}
