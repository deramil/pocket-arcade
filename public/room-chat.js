const icons = {
  chat: "M4 4h16v13H9l-5 4ZM8 9h8M8 13h5",
  mic: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4",
  mute: "M3 3l18 18M9 5a3 3 0 0 1 6 0v6M5 11a7 7 0 0 0 11 6M12 18v4",
  close: "M6 6l12 12M6 18 18 6",
  send: "M3 3l18 9-18 9 4-9ZM7 12h14",
};
const icon = (k) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;

export function roomChat(lang, send, transmit) {
  const fa = lang === "fa";
  const t = fa
    ? {
        chat: "گفت‌وگو",
        voice: "چت صوتی",
        mute: "قطع میکروفون",
        unmute: "وصل میکروفون",
        leave: "خروج از چت صوتی",
        online: "حریف آنلاین",
        away: "حریف آفلاین",
        speaking: "حریف در تماس",
        empty: "پیام‌های این دست را فقط شما و حریفتان می‌بینید.",
        placeholder: "پیام بنویس…",
        send: "ارسال",
        close: "بستن",
        slow: "کمی صبر کن و دوباره بفرست.",
        unavailable:
          "میکروفون در دسترس نیست. اتصال امن و اجازهٔ میکروفون را بررسی کن.",
      }
    : {
        chat: "Chat",
        voice: "Voice chat",
        mute: "Mute mic",
        unmute: "Unmute mic",
        leave: "Leave voice chat",
        online: "Opponent online",
        away: "Opponent offline",
        speaking: "Opponent in voice",
        empty: "Only you and your opponent can see this game’s messages.",
        placeholder: "Write a message…",
        send: "Send",
        close: "Close",
        slow: "Slow down and try again.",
        unavailable:
          "Microphone unavailable. Check your secure connection and microphone permission.",
      };
  const bar = document.createElement("div");
  bar.className = "room-tools";
  bar.innerHTML = `<small></small><button data-room="chat">${icon("chat")}${t.chat}<b hidden></b></button>
    <button data-room="voice"></button><button data-room="hangup" aria-label="${t.leave}" title="${t.leave}" hidden>${icon("close")}</button><span role="alert"></span>`;
  const dialog = document.createElement("dialog");
  dialog.className = "room-dialog";
  dialog.innerHTML = `<header><h2>${t.chat}</h2><button aria-label="${t.close}">${icon("close")}</button></header>
    <div role="log"></div><small role="alert"></small><form><input autocomplete="off" dir="auto" maxlength="500" aria-label="${t.placeholder}" placeholder="${t.placeholder}"><button aria-label="${t.send}">${icon("send")}</button></form>`;
  const input = dialog.querySelector("input"),
    log = dialog.querySelector('[role="log"]'),
    unread = bar.querySelector("b"),
    voice = bar.querySelector('[data-room="voice"]');
  let room,
    id,
    context,
    stream,
    mic,
    next = 0,
    muted = false,
    connecting = false,
    epoch = 0,
    count = 0,
    online = false,
    peerVoice = false,
    connected = false;
  function paint() {
    const peer = bar.querySelector("small");
    peer.textContent = !online
      ? "…"
      : stream
        ? peerVoice
          ? fa
            ? "در تماس"
            : "In voice"
          : fa
            ? "منتظر حریف"
            : "Waiting"
        : peerVoice
          ? t.speaking
          : connected
            ? t.online
            : t.away;
    peer.classList.toggle("here", stream ? peerVoice : connected);
    voice.disabled = connecting || !online;
    voice.innerHTML = connecting
      ? "…"
      : !stream
        ? icon("mic") + t.voice
        : icon(muted ? "mute" : "mic") + (muted ? t.unmute : t.mute);
    voice.classList.toggle("live", !!stream && !muted);
    bar.querySelector('[data-room="hangup"]').hidden = !stream;
    unread.hidden = !count;
    unread.textContent = count.toLocaleString(lang);
  }
  function stop() {
    epoch++;
    if (stream) send({ type: "voice", room, enabled: false });
    mic?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    context?.close().catch(() => {});
    context = stream = mic = null;
    connecting = muted = false;
    next = 0;
    paint();
  }
  async function toggle() {
    if (stream) {
      muted = !muted;
      stream.getAudioTracks()[0].enabled = !muted;
      paint();
      return;
    }
    const token = ++epoch;
    connecting = true;
    paint();
    bar.querySelector("[role=alert]").textContent = "";
    try {
      context = new AudioContext();
      await context.resume();
      if (token !== epoch) return;
      await context.audioWorklet.addModule("/room-audio.js");
      if (token !== epoch) return;
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (token !== epoch) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      stream.getAudioTracks()[0].onended = () => {
        if (token === epoch) stop();
      };
      mic = new AudioWorkletNode(context, "room-mic", {
        processorOptions: { room },
      });
      mic.port.onmessage = (e) => {
        if (token === epoch && peerVoice && !muted) transmit(e.data);
      };
      context.createMediaStreamSource(stream).connect(mic);
      mic.connect(context.destination);
      if (!send({ type: "voice", room, enabled: true })) throw Error();
      connecting = false;
      paint();
    } catch {
      if (token !== epoch) return;
      stop();
      bar.querySelector("[role=alert]").textContent = t.unavailable;
    }
  }
  function audio(buffer) {
    if (!stream || buffer.byteLength !== 1284) return;
    const frame = new DataView(buffer);
    if (frame.getUint32(0, true) !== room) return;
    const at = context.currentTime;
    if (next > at + 0.25) return;
    const source = context.createBufferSource();
    source.buffer = context.createBuffer(1, 640, 16000);
    const samples = source.buffer.getChannelData(0);
    for (let i = 0; i < 640; i++)
      samples[i] = frame.getInt16(4 + i * 2, true) / 32768;
    source.connect(context.destination);
    if (next < at) next = at + 0.055;
    source.start(next);
    next += 0.04;
  }
  function append(message) {
    const el = document.createElement("div");
    el.dir = "auto";
    el.textContent = message.text;
    el.dataset.time = new Date(message.at).toLocaleTimeString(lang, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    el.className = message.from === id ? "mine" : "theirs";
    log.append(el);
    if (log.children.length > 50) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  // An initial snapshot may arrive immediately before the board is rendered.
  let backlog = [];
  function event(packet) {
    if (!room || packet.room !== room) {
      if (packet.type === "messages") backlog = [packet];
      else if (backlog[0]?.room === packet.room && backlog.length < 55)
        backlog.push(packet);
      return;
    }
    if (packet.type === "messages") {
      online = true;
      log.replaceChildren();
      packet.messages.forEach(append);
      if (!log.childElementCount) log.textContent = t.empty;
    } else if (packet.type === "chat") {
      if (!log.childElementCount) log.textContent = "";
      append(packet.message);
      if (!dialog.open && packet.message.from !== id) count++;
    } else if (packet.type === "presence") {
      peerVoice = packet.voice;
      connected = packet.connected;
    } else if (packet.type === "slow")
      dialog.querySelector("small").textContent = t.slow;
    paint();
  }
  function disconnect() {
    online = peerVoice = connected = false;
    stop();
    dialog.close();
  }
  function hide() {
    if (document.hidden) stop();
  }
  document.addEventListener("visibilitychange", hide);
  let phase;
  function mount(app, state) {
    const game = state?.game;
    const target = game && !game.result ? game.id : null;
    if (game?.phase === "playing" && phase !== "playing") dialog.close();
    phase = game?.phase;
    if (room !== target) {
      disconnect();
      room = target;
      id = state?.id;
      count = 0;
      input.value = "";
      log.replaceChildren();
      bar.querySelector("[role=alert]").textContent = "";
      const queued = backlog;
      backlog = [];
      if (room) queued.filter((p) => p.room === room).forEach(event);
    }
    if (room) app.querySelector("header")?.after(bar);
    else bar.remove();
  }
  bar.querySelector('[data-room="chat"]').onclick = () => {
    if (!online) return;
    if (!dialog.isConnected) document.body.append(dialog);
    dialog.showModal();
    log.scrollTop = log.scrollHeight;
    count = 0;
    paint();
  };
  voice.onclick = toggle;
  bar.querySelector('[data-room="hangup"]').onclick = stop;
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    dialog.querySelector("small").textContent = "";
    if (input.value.trim() && send({ type: "chat", room, text: input.value }))
      input.value = "";
    input.focus();
  };
  return {
    mount,
    event,
    audio,
    disconnect,
    back() {
      if (dialog.open) {
        dialog.close();
        return true;
      }
      return false;
    },
    close() {
      disconnect();
      bar.remove();
      dialog.remove();
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
