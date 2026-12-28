import test from "node:test";
import assert from "node:assert/strict";
import { respond } from "./bot.js";
import { languages } from "./public/lang.js";
test("private Telegram commands, launch button and language selection offline", async () => {
  let calls = [],
    player = { lang: "en", completed: 7 };
  const url = "https://example.invalid/";
  const options = {
    url,
    api: (method, data) => calls.push({ method, data }),
    profile: (id, language) => {
      assert.equal(id, 83);
      if (language in languages) player.lang = language;
      return player;
    },
  };
  const chat = { type: "private", id: 83 };
  const send = (text) => respond({ message: { chat, text } }, options);
  await send("/start");
  assert.equal(calls.at(-1).data.text, languages.en.welcome);
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url,
  );
  await send("/language");
  const button = calls.at(-1).data.reply_markup.inline_keyboard[0][1];
  await respond(
    {
      callback_query: {
        id: "cb",
        message: { chat },
        from: { id: 83 },
        data: button.callback_data,
      },
    },
    options,
  );
  assert.equal(calls.at(-2).method, "answerCallbackQuery");
  assert.equal(player.lang, "fa");
  await send("/stats@DemoBot");
  assert.match(calls.at(-1).data.text, /۷ \/ ۴۰/);
  await send("/language en");
  assert.equal(player.lang, "en");
  const count = calls.length;
  await respond(
    { message: { chat: { type: "group" }, text: "/start" } },
    options,
  );
  assert.equal(calls.length, count);
  const token = "a".repeat(48);
  await send("/start chess_" + token);
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url + "?chessInvite=" + token,
  );
  await send("/start backgammon_" + token);
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url + "?backgammonInvite=" + token,
  );
  await send("/start hokm_" + token);
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url + "?hokmInvite=" + token,
  );
  await send("/start ludo_" + token);
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url + "?ludoInvite=" + token,
  );
  await send("/start chess_bad");
  assert.equal(
    calls.at(-1).data.reply_markup.inline_keyboard[0][0].web_app.url,
    url,
  );
});
