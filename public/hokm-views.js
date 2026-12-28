import {
  suits,
  suit,
  face,
  rank,
  team,
  legal,
  collector,
  nextHakem,
} from "./hokm.js";
import {
  card,
  handFan,
  backs,
  position as seatPosition,
} from "./hokm-cards.js";
import { glyph, prize } from "./arena-art.js";
import { icon } from "./art.js";
import { symbol } from "./lobby.js";
const goldCrown = `<svg class="hk-flying-crown" viewBox="0 0 80 62" aria-hidden="true">
  <defs>
    <linearGradient id="hk-gilt">
      <stop stop-color="#ad5910"/><stop offset=".18" stop-color="#ffd46a"/><stop offset=".36" stop-color="#fff5aa"/>
      <stop offset=".6" stop-color="#e7951f"/><stop offset=".84" stop-color="#ffe087"/><stop offset="1" stop-color="#a24b05"/>
    </linearGradient>
    <linearGradient id="hk-velvet" x2="0" y2="1">
      <stop stop-color="#ef5240"/><stop offset=".52" stop-color="#9d1623"/><stop offset="1" stop-color="#400717"/>
    </linearGradient>
  </defs>
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M14 46 7 28Q10 10 40 14Q70 10 73 28L66 46Z" fill="url(#hk-velvet)" stroke="#ffcb56" stroke-width="2"/>
    <path d="M17 44C-11 20 13 10 25 19M63 44C91 20 67 10 55 19M28 42Q5 10 40 13Q75 10 52 42M40 11V39" stroke="url(#hk-gilt)" stroke-width="5" fill="none"/>
    <path d="M40 3V14M35 7H45" stroke="#ffe78c" stroke-width="4"/>
    <path d="M8 32Q28 44 40 24Q52 44 72 32L65 54Q40 61 15 54Z" fill="url(#hk-gilt)" stroke="#fff4a8" stroke-width="2"/>
    <path d="M15 49Q40 43 65 49" stroke="#9e4709" stroke-width="3" fill="none"/>
    <path d="M40 28 46 36 40 43 34 36Z" fill="#c9222f" stroke="#fff3ba" stroke-width="2"/>
    <g fill="#006956" stroke="#fff0a1" stroke-width="2"><circle cx="19" cy="41" r="4"/><circle cx="61" cy="41" r="4"/></g>
    <ellipse cx="40" cy="55" rx="25" ry="4" fill="#582600" stroke="url(#hk-gilt)" stroke-width="3"/>
  </g>
</svg>`;

export function hokmViews(lang) {
  const t = (fa, en) => (lang === "fa" ? fa : en);
  const num = (n) => n.toLocaleString(lang, { useGrouping: false });
  const name = (id) => `<bdi dir="ltr">#${num(id)}</bdi>`;
  const title = t("حکم", "Hokm"),
    partner = t("یار", "Partner"),
    rival = t("حریف", "Opponent"),
    you = t("شما", "You");
  const names = t(
    ["پیک", "دل", "خشت", "گشنیز"],
    ["Spades", "Hearts", "Diamonds", "Clubs"],
  );
  const count = (n) => t(`${num(n)} نفره`, `${num(n)} players`);
  const button = (a, label, cls = "", disabled = false, extra = "") =>
    `<button data-hk="${a}" class="${cls}" ${disabled ? "disabled" : ""} ${extra}>${label}</button>`;
  const pressed = (x) => `aria-pressed="${!!x}"`;
  const status = (s) => `<div class="hk-status" role="status">${s}</div>`;
  const cancel = t("لغو", "Cancel");
  const hero = `<img class="hk-hero" src="/hokm.webp" alt="">`;
  const suitMark = (i) =>
    `<span class="hk-s${i}" aria-hidden="true">${suits[i]}</span>`;
  const label = (c) => `${face(c)} ${names[suit(c)]}`;
  const role = (n, i) => (n === 4 && i === 2 ? partner : rival);
  const errors = {
    busy: t(
      "ابتدا از بازی آنلاین قبلی خارج شوید.",
      "Leave your other online room first.",
    ),
    notFound: t("شمارهٔ بازیکن معتبر نیست.", "Check the player ID."),
    invalidLink: t(
      "این دعوت دیگر معتبر نیست.",
      "This invitation is no longer available.",
    ),
    unavailable: t("بازیکن در دسترس نیست.", "Player unavailable."),
    stale: t("وضعیت بازی تغییر کرد.", "Game updated. Check your turn."),
    expired: t("اتاق بسته شد.", "The room has closed."),
    invalid: t("این حرکت مجاز نیست.", "That action is unavailable."),
  };
  function header(text, sound) {
    return `<header>${button("back", icon("back"), "", false, `aria-label="${t("بازگشت", "Back")}"`)}<h2>${text}</h2>${button("sound", symbol(sound ? "sound" : "mute"), "", false, `aria-label="${t("صدا", "Sound")}" ${pressed(sound)}`)}</header>`;
  }
  function invitation(i, preview) {
    return `<section class="hk-panel"><h3>${t("دعوت به حکم", "Hokm invitation")} · ${count(i.n)}</h3>
   <div>${name(i.host)} · ${role(i.n, i.seat)}</div><footer>${button("accept:" + i.token, t("پذیرش", "Accept"), "hk-green")}${button(preview ? "dismiss" : "decline:" + i.token, t("رد کردن", "Decline"))}</footer></section>`;
  }
  function menu({ n, remote, preview, saved, offline }) {
    const disabled = !remote || offline || !!remote.other;
    const mode = (a, p, l, d = false) =>
      button(
        a,
        prize(p) + `<span>${l}</span><b aria-hidden="true">›</b>`,
        "hk-mode",
        d,
      );
    return `<div class="hk-menu">${preview ? invitation(preview, true) : (remote?.incoming?.map((i) => invitation(i, false)).join("") ?? "")}
   ${hero}
   <section class="hk-panel"><h3>${t("تعداد بازیکنان", "Players")}</h3>
   <footer>${[2, 3, 4].map((i) => button("size:" + i, count(i), "", false, pressed(i === n))).join("")}</footer></section>
   ${saved ? button("resume", t("ادامهٔ بازی با ربات", "Resume bot game") + " · " + count(saved.n), "hk-green") : ""}
   ${mode("local", "bot", t("بازی با ربات", "Play with bots"))}
   ${mode("join", "world", t("بازی تصادفی آنلاین", "Random online match"), disabled)}
   ${mode("create", "friends", t("ساخت اتاق دوستان", "Create friends room"), disabled)}
   ${button("help", glyph("book") + t("قوانین بازی", "How to play"), "hk-quiet")}
   ${remote?.other ? status(errors.busy) : !remote ? status(t("اتصال به سرور…", "Connecting…")) : `<small>${t("شمارهٔ شما", "Your ID")} ${name(remote.id)}</small>`}
   </div>`;
  }
  function lobby(g, slot, linkBase, recent) {
    const { n, seats, seat, search, invite } = g;
    const slots = n === 4 ? [0, 2, 1, 3] : [...seats.keys()];
    const open = slots.filter((i) => !seats[i]);
    const rows = slots
      .map(
        (i) =>
          `<div><small>${i === 0 ? t("میزبان", "Host") : role(n, i)}</small><b>${i === seat ? you : seats[i] ? name(seats[i]) : "—"}</b></div>`,
      )
      .join("");
    if (search)
      return `<div class="hk-center"><div class="hk-radar">${prize("friends")}</div><h2>${t("در جست‌وجوی حریف…", "Finding players…")}</h2>
   <p>${count(n)} · ${t("بازیکنان گروه شما", "Your party")} ${num(n - open.length)}</p>
   ${button("leave", cancel)}</div>`;
    let tools = "";
    if (seat === 0 && invite) {
      const url =
        (linkBase || location.origin + "/#hokmInvite=") + invite.token;
      tools = `<section class="hk-panel">${status(t("منتظر پذیرش دعوت", "Waiting for") + " · " + role(n, invite.seat))}
     ${invite.target ? name(invite.target) : `<input readonly dir="ltr" aria-label="${t("لینک اتاق", "Room link")}" value="${url}">${button("copy", glyph("link") + t("کپی لینک", "Copy link"), "hk-green")}`}
     ${button("cancelInvite", t("لغو دعوت", "Cancel invitation"))}</section>`;
    } else if (seat === 0) {
      const canSearch =
        n !== 4 || seats.filter(Boolean).length !== 2 || seats[2];
      tools = `<section class="hk-panel">
       ${open.length > 1 ? `<footer>${open.map((i) => button("slot:" + i, role(n, i) + (n === 4 && i === 2 ? "" : " " + num(i === 3 ? 2 : i)), "", false, pressed(i === slot))).join("")}</footer>` : role(n, slot)}
       <footer><input inputmode="numeric" autocomplete="off" maxlength="16" placeholder="${t("شمارهٔ بازیکن", "Player ID")}" aria-label="${t("شمارهٔ بازیکن", "Player ID")}">${button("invite", t("دعوت", "Invite"), "hk-purple")}</footer>
       ${recent.length ? `<div class="hk-recent"><small>${t("دوستان اخیر", "Recent friends")}</small>${recent.map((id) => button("friend:" + id, name(id))).join("")}</div>` : ""}
       ${button("link", glyph("link") + t("ساخت لینک خصوصی", "Create private link"))}
     </section>
     ${button("search", t("تکمیل با حریف تصادفی", "Find random players"), "hk-green", !canSearch)}
     ${!canSearch ? status(t("ابتدا یار خود را دعوت کنید.", "Invite your partner first.")) : ""}
     ${button("bots", t("تکمیل با ربات", "Fill with bots"))}`;
    } else
      tools = status(
        t(
          "منتظر تکمیل اتاق توسط میزبان…",
          "Waiting for the host to fill the room…",
        ),
      );
    return `<div class="hk-menu hk-friends"><h3>${count(n)} · ${t("شمارهٔ شما", "Your ID")} ${name(seats[seat])}</h3>
     <section class="hk-panel hk-seats">${rows}</section>
     ${tools}
     <small>${t("با تکمیل اتاق بازی شروع می‌شود.", "Play starts when the room fills.")} <time dir="ltr"></time></small></div>`;
  }

  function rules(n) {
    const special = {
      2: t(
        "از ۵ برگ اول، حاکم ۳ برگ و حریف ۲ برگ می‌سوزاند. از حاکم شروع کنید. هر بار برگ اول را نگه دارید و دومی را بسوزانید، یا اولی را بسوزانید و دومی را حتماً بگیرید. در پایان هر نفر ۱۳ برگ دارد.",
        "From the first five, the Hakem discards three and the other player two. Starting with the Hakem, take turns keeping the first card and burning the second, or burning the first and taking the unseen second. Each player ends up with 13 cards.",
      ),
      3: t(
        "۲ گشنیز حذف می‌شود. هر نفر ۱۷ برگ دارد و مستقل بازی می‌کند. دور وقتی تمام می‌شود که دیگر کسی به نفر اول نرسد. اگر دو نفر در پایان اول شوند، نفر سوم برنده است.",
        "Remove the two of clubs. Each plays alone with 17 cards. Win when no opponent can catch up. If the leaders tie after 17 tricks, the third player wins.",
      ),
      4: t(
        "یارها روبه‌روی هم هستند. پس از تعیین حکم، پخش در بسته‌های ۵، ۴ و ۴ برگی کامل می‌شود. دست‌های دو یار با هم شمرده می‌شود.",
        "Partners sit opposite and share tricks. Once trump is chosen, complete the deal in packets of 5, 4 and 4.",
      ),
    };
    return `<section class="hk-panel hk-rules"><h3>${title} · ${count(n)}</h3>
   <p>${t("اولین آس حاکم را مشخص می‌کند. حاکم با دیدن ۵ برگ، حکم را انتخاب می‌کند و بازی را شروع می‌کند. نوبت پادساعت‌گرد است.", "The first ace decides the Hakem. They choose trump from five cards and lead. Play counterclockwise.")}</p>
   <p>${special[n]}</p>
   <p>${t("اگر از خالِ شروع دارید، همان خال را بازی کنید. وگرنه هر برگ آزاد است. بالاترین حکم، یا در نبود آن بالاترین برگ خال شروع، می‌برد و دست بعد را آغاز می‌کند.", "Follow the led suit if possible. Otherwise play any card. Highest trump wins, or highest of the led suit if no trump was played. The winner leads next.")}</p>
   <bdi dir="ltr">A K Q J 10 9 8 7 6 5 4 3 2</bdi>
   <p>${n === 3 ? "" : t("برای برد دور ۷ دست بگیرید. ", "Take 7 tricks to win a hand. ")}${t("برد عادی ۱ امتیاز دارد. برد ۷ دست اول برای حاکم ۲ امتیاز (کُت) و برای رقیب ۳ امتیاز (حاکم‌کُتی) دارد. با باخت حاکم، نفر سمت راست او حاکم می‌شود. اولین نفر یا تیم با ۷ امتیاز برنده است.", "A hand is worth 1 point. Sweeping the first 7 tricks earns the Hakem’s side 2 points or their opponents 3. If the Hakem loses, the player to their right takes over. First to 7 points wins.")}</p>
   <p>${t("آنلاین برای هر حرکت ۳۵ ثانیه فرصت دارید. بعد از یک نوبت بی‌پاسخ ربات به‌جای شما بازی می‌کند و بار دومِ پیاپی جای شما را می‌گیرد.", "Online turns last 35 seconds. A bot plays a missed turn and takes your seat after two consecutive misses.")}</p>${button("back", t("بازگشت", "Back"))}</section>`;
  }
  const discardLabel = (count) =>
    t("سوزاندن", "Discard") + " (" + num(count) + ")";
  function markDiscards(app, g, selected) {
    const need = g.board.hakem === g.seat ? 3 : 2;
    for (const pick of app.querySelectorAll(".hk-pick")) {
      const active = selected.includes(Number(pick.dataset.hk.split(":")[1]));
      pick.setAttribute("aria-pressed", active);
      pick.disabled = !active && selected.length >= need;
    }
    const confirm = app.querySelector('[data-hk="discard"]');
    confirm.textContent = discardLabel(selected.length);
    confirm.disabled = selected.length !== need;
  }
  function table(g, selected, openingDraw, clearing = false) {
    const { seat: me, seats, board: v } = g;
    const { phase, n, turn, trick, hand, hakem, trump, outcome } = v;
    const mine = turn === me,
      side = team(v, me),
      our = (i) => team(v, i) === side;
    const position = (i) => seatPosition(n, me, i);
    const player = (i) =>
      i === me
        ? you
        : seats[i]
          ? name(seats[i])
          : t("ربات ", "Bot ") + num((i - me + n) % n);
    const teamName = (i) =>
      n === 4 ? (i === side ? t("ما", "Us") : t("آن‌ها", "Them")) : player(i);
    const scores = `<div class="hk-scores"><small>${t("امتیاز", "Score")}<br>${t("دست", "Tricks")}</small>${v.scores.map((s, i) => `<div class="${i === side ? "hk-us" : ""}"><small>${teamName(i)}</small><b>${num(s)}</b><span>${num(v.tricks[i])}</span></div>`).join("")}</div>`;
    let summary = "";
    if (outcome) {
      const won = side === outcome.winner,
        done = phase === "finished";
      const result = won
        ? t("برنده شدید", "You won")
        : t("برنده", "Winner") + " · " + teamName(outcome.winner);
      const type =
        outcome.points === 3
          ? t("حاکم‌کُتی", "Hakem koti")
          : outcome.points === 2
            ? t("کُت", "Kot")
            : t("برد دور", "Hand won");
      if (!clearing)
        return `<div class="hk-center">${prize(won ? "cup" : "medal")}<h2>${done ? result : teamName(outcome.winner)}</h2>
     <p>${type} · ${teamName(outcome.winner)} <bdi dir="ltr">+${num(outcome.points)}</bdi></p>${scores}
     ${done ? `${!g.id ? button("again", t("دوباره بازی کن", "Play again"), "hk-green") : ""}${button("leave", t("بازگشت به منو", "Back to menu"))}` : status(t("دور بعد…", "Next hand…"))}</div>`;
      if (!done) {
        const next = nextHakem(v);
        summary = `<div class="hk-round-summary" role="status" data-hakem="${next}">
      <strong>${type} · ${teamName(outcome.winner)} <bdi dir="ltr">+${num(outcome.points)}</bdi></strong>
      <span><i aria-hidden="true">♛</i> ${t("حاکم دور بعد", "Next Hakem")} · ${player(next)}</span></div>`;
        if (next !== hakem)
          summary += `<div class="hk-crown-transfer" aria-hidden="true">
            <div class="hk-crown-seat hk-${position(hakem)}" data-seat="${hakem}">${goldCrown}<span>${player(hakem)}</span></div>
            <div class="hk-crown-seat hk-${position(next)}" data-seat="${next}"><span>${player(next)}</span></div>
          </div>`;
      }
    }
    const need = hakem === me ? 3 : 2;
    const allowed = legal(hand, trick);
    const discard = phase === "discard" && mine;
    const ordered = hand.toSorted(
      (a, b) => suit(a) - suit(b) || rank(b) - rank(a),
    );
    const rack = handFan(ordered, (c, pose) => {
      const chosen = selected.includes(c);
      const disabled = discard
        ? !chosen && selected.length >= need
        : phase !== "play" || !mine || !allowed.includes(c);
      return button(
        "card:" + c,
        card(c),
        `hk-pick ${disabled && phase === "play" && mine ? "hk-dim" : ""}`,
        disabled,
        `${pose} aria-label="${label(c)}" ${discard ? pressed(chosen) : ""}`,
      );
    });
    const bar = `<div class="hk-bar"><span>${t("دور", "Hand")} ${num(v.round)}</span>
    ${trump !== null ? `<b>${t("حکم", "Trump")} ${suitMark(trump)} ${names[trump]}</b>` : ""}
    ${g.id ? `<time dir="ltr"></time>` : ""}</div>`;
    let content,
      action = "";
    if (phase === "play" || phase === "collect" || clearing) {
      const people = seats
        .map((_, i) =>
          i === me
            ? ""
            : `<div class="hk-seat hk-${position(i)}" data-seat="${i}">
        ${backs(v.counts[i])}
        ${i === hakem && !clearing ? "" : `<div class="hk-player ${i === turn ? "hk-active" : ""}">${player(i)}${our(i) ? ` <em>${partner}</em>` : ""}</div>`}</div>`,
        )
        .join("");
      const pile = (clearing ? [] : trick)
        .map(
          ({ seat, card: c }, i) =>
            `<div class="hk-played hk-${position(seat)} ${i === 0 ? "hk-lead" : ""}" data-seat="${seat}" data-card="${c}" aria-label="${label(c)}">${card(c)}<i class="hk-reverse" aria-hidden="true"></i></div>`,
        )
        .join("");
      const stacks = v.tricks
        .map((wins, side) => {
          if (!wins) return "";
          const i = collector(v, side);
          const incoming = phase === "collect" && team(v, turn) === side;
          const layers = (count) =>
            count
              ? `<span class="hk-layers">${"<i></i>".repeat(Math.min(4, count))}<b>${num(count)}</b></span>`
              : "";
          const owner =
            n !== 4 && i !== me && seats[i]
              ? "#" + num(seats[i])
              : teamName(side);
          return `<div class="hk-stack hk-${position(i)}" data-seat="${i}" data-team="${side}" data-count="${wins}" aria-label="${owner} · ${t("دست‌های برده", "Tricks won")} · ${num(wins)}">
        ${incoming ? layers(wins - 1) : ""}${layers(wins)}</div>`;
        })
        .join("");
      content = `<div class="hk-felt">${people}${stacks}<div class="hk-pile">${pile}</div></div>`;
      action =
        phase === "collect" || clearing
          ? t("برندهٔ دست", "Trick winner") + " · " + player(turn)
          : mine
            ? t("نوبت شماست", "Your turn")
            : t("نوبت", "Turn") + " · " + player(turn);
      if (phase === "play" && trick.length)
        action += " · " + t("زمینه ", "Lead ") + names[suit(trick[0].card)];
    } else {
      let controls = "";
      const waiting =
        player(turn) +
        " · " +
        {
          trump: t("انتخاب حکم", "Choosing trump"),
          draw: t("برداشتن برگ", "Drawing"),
          discard: t("سوزاندن برگ", "Discarding"),
        }[phase];
      if (!mine) controls = `${prize("sand")}<h3>${waiting}</h3>`;
      else if (phase === "trump") {
        controls = `<h2>${t("حکم را انتخاب کنید", "Choose trump")}</h2><footer class="hk-trump">${suits.map((_, i) => button("trump:" + i, suitMark(i) + names[i])).join("")}</footer>`;
      } else if (discard) {
        controls = `<h2>${t(`${num(need)} برگ برای سوزاندن انتخاب کنید`, `Select ${need} cards to discard`)}</h2>
        ${button("discard", discardLabel(selected.length), "hk-green", need !== selected.length)}`;
      } else {
        controls = `<div class="hk-draw" data-offer="${v.offer}">${card(v.offer)}<div class="hk-deck"><b>${num(v.remaining)}</b></div></div>
        <footer>${button("keep", t("نگه دار", "Keep"), "hk-green")}${button("burn", t("برگ بعدی را بگیر", "Take next"))}</footer>`;
      }
      const opening =
        phase === "trump"
          ? v.counts
              .map((count, i) =>
                i === me || !count
                  ? ""
                  : `<div class="hk-seat hk-${position(i)}" data-seat="${i}">${backs(count)}</div>`,
              )
              .join("")
          : "";
      content = `<div class="hk-choice">${opening}${controls}</div>`;
    }
    if (v.lastDraw)
      action =
        (phase === "play" ? action + " · " : "") +
        t("گرفتید ", "Kept ") +
        `<bdi>${face(v.lastDraw.kept)}${suits[suit(v.lastDraw.kept)]}</bdi> · ` +
        t("سوخت ", "Burned ") +
        `<bdi>${face(v.lastDraw.burned)}${suits[suit(v.lastDraw.burned)]}</bdi>`;
    const draw = openingDraw
      ? `<div class="hk-ace-draw" aria-hidden="true">${seats
          .map(
            (_, i) =>
              `<div class="hk-ace-spot hk-${position(i)}" data-seat="${i}"><span class="hk-ace-name">${player(i)}</span></div>`,
          )
          .join("")}</div>`
      : "";
    const marker = clearing
      ? ""
      : `<div class="hk-hakem hk-${position(hakem)}" data-seat="${hakem}" role="group" aria-label="${t("حاکم", "Hakem")}">
      ${goldCrown}<div class="hk-player ${hakem === turn && phase === "play" ? "hk-active" : ""}">${player(hakem)}${hakem !== me && our(hakem) ? ` <em>${partner}</em>` : ""}</div>
    </div>`;
    return `<div class="hk-table" data-phase="${phase}" data-seats="${n}">${scores}${bar}<div class="hk-surface">${content}${status(action)}${rack}${draw}${summary}${marker}</div></div>`;
  }
  function confirm(local, restart) {
    const msg = restart
      ? t("بازی ذخیره‌شده جایگزین شود؟", "Replace your saved game?")
      : local
        ? t("بازی ذخیره شود؟", "Save and leave?")
        : t("از اتاق خارج می‌شوید؟", "Leave the room?");
    return `<div class="hk-center"><h2>${msg}</h2>${!restart && !local ? `<p>${t("در بازی فعال، ربات جای شما را می‌گیرد.", "A bot takes over if play has started.")}</p>` : ""}
   ${button("back", cancel)}${button(restart ? "again" : "leave", restart ? t("بازی جدید", "New game") : local ? t("ذخیره و خروج", "Save and leave") : t("خروج", "Leave"), "hk-purple")}</div>`;
  }
  return {
    menu,
    lobby,
    table,
    markDiscards,
    soundIcon: (on) => symbol(on ? "sound" : "mute"),
    title,
    header,
    errors,
    count,
    t,
    rules,
    confirm,
  };
}
