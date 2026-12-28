import { languages, strings } from "./public/lang.js";
import { total } from "./public/game.js";
export async function respond(update, { api, profile, url }) {
  const callback = update.callback_query;
  const msg = callback?.message ?? update.message;
  if (msg?.chat?.type !== "private") return;
  let [cmd, arg] = (msg.text || "").trim().split(/\s+/);
  cmd = cmd.split("@")[0];
  const id = msg.chat.id;
  if (callback) {
    if (callback.from?.id !== id || !callback.data?.startsWith("language:"))
      return;
    arg = callback.data.slice(9);
    if (!Object.hasOwn(languages, arg)) return;
    cmd = "/language";
    await api("answerCallbackQuery", { callback_query_id: callback.id });
  } else if (!msg.text) return;
  const { lang, completed } = profile(
      id,
      cmd === "/language" ? arg : undefined,
    ),
    t = strings(lang);
  const inline_keyboard = [[{ text: t.open, web_app: { url } }]];
  let text = t.welcome;
  if (cmd === "/start" && /^(chess|backgammon|hokm|ludo)_[a-f0-9]{48}$/.test(arg)) {
    const [kind, token] = arg.split("_");
    const invite = new URL(url);
    invite.searchParams.set(kind + "Invite", token);
    inline_keyboard[0][0].web_app.url = invite.href;
    text =
      lang === "fa"
        ? "برای دیدن دعوت " +
          ({chess:"شطرنج", hokm:"حکم", ludo:"منچ", backgammon:"تخته‌نرد"})[kind] +
          "، بازی رو باز کن."
        : "Open the arcade to review your " + kind + " invitation.";
  }
  if (cmd === "/language") {
    text = t.language + " · " + t.name;
    inline_keyboard.unshift(
      Object.entries(languages).map(([code, locale]) => ({
        text: (code === lang ? "✓ " : "") + locale.name,
        callback_data: "language:" + code,
      })),
    );
  }
  if (cmd === "/stats")
    text =
      t.title +
      " · " +
      t.stats +
      " " +
      completed.toLocaleString(lang) +
      " / " +
      total.toLocaleString(lang);
  await api("sendMessage", {
    chat_id: id,
    text,
    reply_markup: { inline_keyboard },
  });
}
