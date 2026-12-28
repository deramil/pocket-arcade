import { prize, glyph, duel } from "./arena-art.js";
const words = {
  en: {
    friends: "Play with friends",
    yourId: "Your ID",
    find: "View profile",
    number: "Player ID",
    profile: "Player profile",
    invite: "Challenge to a game",
    friendly: "Friendly · Agree on time in the lobby · No Elo change",
    create: "Create private link",
    sent: "Challenge sent",
    waiting: "Waiting for a player",
    incoming: "Game invitation",
    accept: "Enter lobby",
    decline: "Decline",
    cancel: "Cancel invitation",
    copy: "Copy link",
    share: "Share",
    copied: "Link copied",
    select: "Select and copy the link above.",
    expired: "Invitation declined or expired.",
    notFound: "Enter another player’s ID from your league.",
    unavailable: "Player unavailable. Try again later.",
    invalidLink: "This invitation is unavailable, expired or already used.",
    once: "The first friend to accept joins your game. Keep this page open.",
    local: "This local link only works on this computer.",
    time: "Expires in",
    dismiss: "Dismiss",
    waitingFor: "Waiting for",
  },
  fa: {
    friends: "بازی با دوستان",
    yourId: "شمارهٔ شما",
    find: "دیدن پروفایل",
    number: "شمارهٔ بازیکن",
    profile: "پروفایل بازیکن",
    invite: "درخواست بازی",
    friendly: "دوستانه · زمان توافقی · بدون تغییر الو",
    create: "ساخت لینک خصوصی",
    sent: "درخواست بازی ارسال شد",
    waiting: "منتظر دوستت هستی",
    incoming: "دعوت به بازی",
    accept: "قبول و ورود به لابی",
    decline: "رد درخواست",
    cancel: "لغو دعوت",
    copy: "کپی لینک",
    share: "اشتراک‌گذاری",
    copied: "لینک کپی شد",
    select: "لینک بالا رو انتخاب و کپی کن.",
    expired: "درخواست رد شد یا زمانش تموم شد.",
    notFound: "شمارهٔ بازیکن دیگه‌ای از لیگ خودت رو وارد کن.",
    unavailable: "بازیکن الان در دسترس نیست. بعداً دوباره امتحان کن.",
    invalidLink: "این دعوت معتبر نیست، منقضی شده یا قبلاً استفاده شده.",
    once: "اولین دوستی که دعوت رو قبول کنه وارد بازی می‌شه. این صفحه رو باز نگه دار.",
    local: "این لینک محلی فقط روی همین کامپیوتر باز می‌شه.",
    time: "زمان باقی‌مانده",
    dismiss: "بستن",
    waitingFor: "در انتظار پاسخ",
  },
};

export function friendsUI(kind, lang, t, num, button) {
  const l = { ...words[lang] };
  if (kind === "backgammon") {
    l.friendly =
      lang === "fa"
        ? "تخته‌نرد دوستانه · زمان و امتیاز توافقی"
        : "Friendly backgammon · Choose time and points together";
    l.find = l.invite;
  }
  const name = (id) => t.player + " <bdi>#" + num(id) + "</bdi>";
  const badge = () => `<p>${l.friendly}</p>`;
  function card(id) {
    return `<section class="cf"><article>
      <div class="ch-line"><h2>${prize("friends")}${l.friends}</h2><small>${l.yourId} <bdi>#${num(id)}</bdi></small></div>
      <div class="cf-search"><input type="text" inputmode="numeric" maxlength="16" autocomplete="off" aria-label="${l.number}" placeholder="${l.number}">${button("find", l.find)}</div>
      ${button("makeLink", glyph("link") + l.create, "cf-create")}</article></section>`;
  }
  function incoming(items) {
    return items
      .map(
        ({ host, token }) => `<section class="cf"><article>
      <div class="ch-line"><h2>${l.incoming}</h2>${kind === "chess" ? button("visit-" + host, name(host), "cf-visit") : name(host)}</div>
      ${badge()}<footer>${button("acceptInvite-" + token, l.accept, "primary")}${button("declineInvite-" + token, l.decline)}</footer></article></section>`,
      )
      .join("");
  }
  function preview({ host, token }) {
    return `<section class="cf cf-center"><article>${duel(kind)}<h2>${l.incoming}</h2><h3>${name(host)}</h3>
      ${badge()}<footer>${button("acceptInvite-" + token, l.accept, "primary")}${button("back", l.dismiss)}</footer></article></section>`;
  }
  function challenge(id) {
    return `<section class="cf cf-center"><article>${badge()}${button("challenge-" + id, l.invite, "primary")}</article></section>`;
  }
  function waiting(state) {
    const { target, token } = state.outgoing;
    const url =
      (state.linkBase || location.origin + "/#" + kind + "Invite=") + token;
    const local =
      !state.linkBase &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    const link = `<p>${l.once}</p><input dir="ltr" aria-label="${l.copy}" readonly value="${url}">
      <footer>${button("copyLink", l.copy, "primary")}${button("shareLink", l.share)}</footer>
      <p role="status" class="cf-status"></p>${local ? `<p>${l.local}</p>` : ""}`;
    return `<section class="cf cf-center"><article>${duel(kind)}<h2>${target ? l.sent : l.waiting}</h2>
      ${badge()}${target ? `<h3>${l.waitingFor} ${name(target)}</h3>` : link}
      <p>${l.time} <b class="cf-time" dir="ltr"></b></p>
      ${button("cancelInvite", l.cancel, "cf-cancel")}</article></section>`;
  }

  async function share(app, copy) {
    const input = app.querySelector(".cf input[readonly]");
    if (!input) return;
    const url = input.value;
    const message = app.querySelector(".cf-status");
    if (!copy) {
      const tg = window.Telegram?.WebApp;
      if (tg?.initData && tg.openTelegramLink) {
        tg.openTelegramLink(
          "https://t.me/share/url?url=" + encodeURIComponent(url),
        );
        return;
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: l.incoming, url });
          return;
        } catch (err) {
          if (err.name === "AbortError") return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      message.textContent = l.copied;
    } catch {
      input.focus();
      input.select();
      message.textContent = l.select;
    }
  }
  function busy(kind) {
    if (!kind) return "";
    const fa = lang === "fa";
    const name =
      kind === "chess"
        ? fa
          ? "شطرنج"
          : "Chess"
        : fa
          ? "تخته‌نرد"
          : "Backgammon";
    return `<p class="ch-note">${fa ? "ابتدا از اتاق قبلی خارج شو" : "Leave the other room first"} · ${name}</p>`;
  }
  function action(id, app, state, request) {
    if (id === "find") {
      const target = playerNumber(app.querySelector(".cf-search input").value);
      return request(
        kind === "chess"
          ? target === state.id
            ? { action: "profile" }
            : { action: "visit", target }
          : { action: "challenge", target },
      );
    }
    if (id === "makeLink") return request({ action: id });
    if (id === "copyLink" || id === "shareLink")
      return share(app, id === "copyLink");
    if (id === "cancelInvite")
      return request({ action: id, token: state.outgoing.token });
    const [action, value] = id.split("-");
    if (["visit", "challenge"].includes(action))
      return request({ action, target: Number(value) });
    if (["acceptInvite", "declineInvite"].includes(action))
      return request({ action, token: value });
    return false;
  }
  function updateInbox(app, state, data) {
    if (state?.key !== "lobby" || data.key !== "lobby") return false;
    state.incoming = data.incoming;
    state.other = data.other;
    const el = app.querySelector(".cf-inbox");
    if (el) el.innerHTML = incoming(data.incoming) + busy(data.other);
    return true;
  }
  let searchStart;
  function queue(disabled) {
    searchStart ??= Date.now();
    const fa = lang === "fa";
    return `<section class="room-queue"><article><h2>${fa ? "در جست‌وجوی حریف" : "Finding an opponent"}</h2><p>${fa ? "بعد از پیدا شدن حریف، زمان را در لابی انتخاب کنید." : "Choose the time together in the lobby."}</p><div class="room-radar">${prize(kind === "chess" ? "pawn" : "dice")}</div><div class="search-time">${glyph("timer")} ${fa ? "زمان جست‌وجو" : "Searching"} <b dir="ltr" data-search-start="${searchStart}">0:00</b></div>${button("cancel", fa ? "خروج از صف" : "Leave queue", "", disabled)}</article></section>`;
  }
  return {
    l,
    card,
    incoming,
    preview,
    challenge,
    waiting,
    action,
    busy,
    queue,
    updateInbox,
    resetQueue() {
      searchStart = undefined;
    },
  };
}

function playerNumber(value) {
  const digits = value
    .trim()
    .replace(/^#/, "")
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
  return /^\d+$/.test(digits) ? Number(digits) : 0;
}
