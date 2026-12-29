import { connect, guestKey } from "./nobat-client.js";
import { roomChat } from "./room-chat.js";
import { remainingTime } from "./match-settings.js";

export function connectRooms(auth, notice) {
  // Preserve old guest credentials and ratings.
  const login = auth
    ? { auth }
    : { guest: (localStorage.chessKey ||= guestKey()) };
  let current;
  const { request, send, audio, reconnect, cancelPending, disconnect } =
    connect({
      login,
      onSummary: notice,
      onReady(_, queued) {
        if (!queued) current?.refresh();
      },
      onChange(data) {
        if (current && data.kind === current.kind) current.update(data);
      },
      onDisconnect() {
        current?.chat.disconnect();
        current?.offline();
      },
      onEvent: (event) => current?.chat.event(event),
      onAudio: (buffer) => current?.chat.audio(buffer),
    });
  function open(kind, lang, callbacks) {
    current?.close();
    const chat = roomChat(lang, send, audio);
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
        cancelPending();
      },
    });
    return handle;
  }

  window.addEventListener("online", reconnect);
  window.addEventListener("pagehide", () => {
    current?.chat.disconnect();
    disconnect();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) reconnect();
  });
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
