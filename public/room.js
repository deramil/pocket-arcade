import { coat } from "./cats.js";
import { items, themes, gifts } from "./rewards.js";
export const words = {
  en: {
    shop: "Shop",
    daily: "Daily gifts",
    album: "Album",
    bank: "Kitty bank",
    claim: "Claim",
    day: "Day",
    themes: "Playrooms",
    avatars: "Avatars",
    classic: "Peach",
    mint: "Mint",
    berry: "Berry",
    sky: "Sky",
    ginger: "Ginger",
    rose: "Calico",
    ocean: "Slate",
    plum: "Lilac",
    wear: "Use",
    used: "Equipped",
    wait: "Next gift",
    more: "Earn fish by clearing new levels or collecting daily gifts.",
    fill: "Each new level adds 200 fish. Collect at 1,000 or more.",
    ok: "Continue",
    settings: "Settings",
    room: "Cat Sort",
    helpTitle: "How to play",
    sound: "Sound",
    buy: "Buy & equip",
    cancel: "Cancel",
    reward: "Fish earned",
    close: "Close",
  },
  fa: {
    shop: "فروشگاه",
    daily: "هدیه روزانه",
    album: "آلبوم",
    bank: "قلک گربه",
    claim: "دریافت",
    day: "روز",
    themes: "اتاق‌های بازی",
    avatars: "تصویر بازیکن",
    classic: "هلویی",
    mint: "نعنایی",
    berry: "تمشکی",
    sky: "آسمانی",
    ginger: "نارنجی",
    rose: "سه‌رنگ",
    ocean: "دودی",
    plum: "یاسی",
    wear: "انتخاب",
    used: "فعال",
    wait: "هدیه بعدی",
    more: "با برد در مراحل جدید و دریافت هدیه روزانه سکه بگیر.",
    fill: "هر مرحله‌ی جدید ۲۰۰ سکه به قلک اضافه می‌کنه. از ۱۰۰۰ به بالا می‌تونی برداشت کنی.",
    ok: "ادامه",
    settings: "تنظیمات",
    room: "گربه‌چین",
    helpTitle: "روش بازی",
    sound: "صدا",
    buy: "خرید و استفاده",
    cancel: "انصراف",
    reward: "سکه دریافتی",
    close: "بستن",
  },
};
export const kitten = (i) =>
  '<i aria-hidden="true" class="kit" style="' + coat(i) + '"></i>';
export const fish = '<i class="fish">◉</i>';
export function room({
  t,
  num,
  w,
  btn,
  total,
  completed,
  now,
  modal,
  pending,
  earned,
  sound,
  music,
  haptics,
  resume,
  page,
  languagePicker,
}) {
  let ready = w.last < Math.floor(now / 86400000),
    d = w.days % 7;
  let avatar = (id) => kitten([1, 7, 0, 4][Object.keys(items).indexOf(id) - 4]);
  let balance = '<b class="cash">' + fish + num(w.coins) + "</b>";
  let link = (key, text, cl = "") =>
    btn(key, "<b>" + text + "</b>", "roomAction " + cl);
  let html = `<div class="lounge">
<video poster="/room.jpg" ${matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : "autoplay"} muted loop playsinline disablepictureinpicture src="/room.mp4"></video>
${btn("shop", avatar(w.avatar), "portrait", false, t.avatars)}${balance}
${btn("settings", "⚙", "gear", false, t.settings)}
${link("bank", num(w.bank) + " / " + num(1500), "pig")}
${link("album", t.album, "book")}
${link("home", t.home, "lobby")}
${link("levels", t.levels, "chest")}
${link("shop", t.shop, "shop")}
${link("daily", t.daily, "daily" + (ready ? " alert" : ""))}
${btn("level-" + Math.min(total, completed + 1), (resume ? t.resume : t.level) + " " + num(Math.min(total, completed + 1)), "go")}
</div>`;
  if (!modal) return html;
  let body = "",
    title = t[modal];
  let preview = (id) =>
    themes.includes(id) ? '<div class="sample ' + id + '"></div>' : avatar(id);
  if (modal === "shop") {
    body = balance + "<p>" + t.more + "</p>";
    for (let category of ["themes", "avatars"]) {
      body +=
        "<h3>" +
        t[category] +
        '</h3><div class="goods">' +
        Object.keys(items)
          .filter((id) => themes.includes(id) === (category === "themes"))
          .map((id) => {
            let used = [w.theme, w.avatar].includes(id),
              owned = w.owned.includes(id);
            return btn(
              (owned ? "equip-" : "offer-") + id,
              preview(id) +
                t[id] +
                "<b>" +
                (used
                  ? "✓ " + t.used
                  : owned
                    ? t.wear
                    : fish + num(items[id])) +
                "</b>",
              "product",
              used,
            );
          })
          .join("") +
        "</div>";
    }
  }
  if (modal === "offer") {
    title = t[pending];
    body =
      preview(pending) +
      balance +
      btn(
        "equip-" + pending,
        t.buy + " " + fish + num(items[pending]),
        "go",
        w.coins < items[pending],
      ) +
      (w.coins < items[pending] ? "<p>" + t.more + "</p>" : "") +
      btn("shop", t.cancel);
  }
  if (modal === "daily") {
    let index = ready ? d : d || 7;
    body =
      '<div class="calendar">' +
      gifts
        .map(
          (amount, i) =>
            '<div class="' +
            (i < index ? "taken" : i === index && ready ? "today" : "") +
            '">' +
            t.day +
            " " +
            num(i + 1) +
            "<strong>" +
            (i < index ? "✓" : fish + num(amount)) +
            "</strong></div>",
        )
        .join("") +
      "</div>" +
      (ready
        ? btn("claim", t.claim, "go")
        : "<h3>" + t.wait + ' <time dir="ltr"></time></h3>');
  }
  if (modal === "reward")
    body =
      "<h2>" +
      fish +
      " +" +
      num(earned) +
      "</h2>" +
      balance +
      btn("close", t.ok, "go");
  if (modal === "bank")
    body =
      '<div class="gold">' +
      kitten(1) +
      "</div><b>" +
      num(w.bank) +
      " / " +
      num(1500) +
      '</b><progress max="1500" value="' +
      w.bank +
      '"></progress><p>' +
      t.fill +
      "</p>" +
      btn("collect", t.claim, "go", w.bank < 1000);
  if (modal === "album")
    body =
      '<div class="calendar">' +
      [1, 1, 2, 6, 10, 14, 18, 22]
        .map(
          (l, i) =>
            "<div>" +
            (completed + 1 >= l ? kitten(i) : "🔒") +
            t.level +
            " " +
            num(l) +
            "</div>",
        )
        .join("") +
      "</div>";
  if (modal === "settings")
    body =
      languagePicker +
      (page === "board"
        ? btn("restart", t.restart) + btn("hint", t.hint)
        : "") +
      '<div class="preferences">' +
      [
        ["sound", sound],
        ["music", music],
        ["haptics", haptics],
      ]
        .map(([key, on]) =>
          btn(key, t[key] + " · " + (on ? t.on : t.off), on ? "enabled" : ""),
        )
        .join("") +
      "</div>" +
      "<h3>" +
      t.helpTitle +
      "</h3><p>" +
      t.help +
      "</p>" +
      btn("home", t.home);
  return (
    (page === "room" ? html : "") +
    '<div class="veil"><article class="popup ' +
    modal +
    '"><div class="popup-head"><h2>' +
    title +
    "</h2>" +
    btn("close", "×", "close", false, t.close) +
    "</div>" +
    (["daily", "shop", "reward"].includes(modal)
      ? '<div class="mascot">' + kitten(modal === "shop" ? 3 : 1) + "</div>"
      : "") +
    body +
    "</article></div>"
  );
}
