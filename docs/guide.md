# Pocket Arcade guide

[Project overview](../README.md) · [Ludo](#ludo) · [Hokm](#hokm) · [Rooms](#online-rooms) · [Backgammon](#backgammon) · [Chess](#chess) · [Cat Sort](#cat-sort) · [Telegram](#telegram)

## Game center

Open http://127.0.0.1:3000 for guest play. Guest Cat Sort progress stays in this browser. Unfinished Cat Sort stages and undo history are stored per player and level in this browser. Restart clears the current attempt. Telegram users sync language, completed levels, cosmetics, coins and daily rewards through SQLite. The gift calendar advances on claim and resets eligibility at midnight UTC.

Tap the heart on a game to add it to Favorites. Favorites stay in this browser, separately for guests and each Telegram account. The game center has a sound toggle and a language selector for English and Persian. The grid button on Cat Sort opens its level list.

## Ludo

Roll the die and tap a highlighted piece to move it. Your colour stays at the bottom left in online and bot games. In pass & play, the board turns to face the next player after each turn.

Choose 2, 3 or 4 players. **Pass & play** lets everyone take turns on one device. **Play with bots** gives you the red pieces. Both save after every roll and move, including a pending piece selection. On HTTPS or localhost, open Ludo once online so a supported browser can store its offline files. Reloading the arcade without a connection then opens Ludo. Reconnect and reload to return to the full arcade. When changing the offline bundle, bump the cache version in `public/ludo-sw.js`.

**Classic** uses four pieces per player. Roll six to enter a piece, or move an active piece. A move on six earns another roll. Up to four pieces may share your start square. In both rulesets, only the matching colour can land on a start. Count other starts as steps and pass over them, even when empty. Land on an unprotected rival to send it back to the yard. Travel clockwise and bring all four pieces home by exact count.

**Teams** is available for four players in either ruleset. Red and Yellow play against Green and Blue. Partners can share a square without capturing each other. Rivals may pass over a pair but cannot land on it. Finished players skip their turns. The first team to bring all eight pieces home wins. In a private team room, invite your partner first. The first guest takes the seat opposite the host. Random matches keep teams and free-for-all players separate.

The only available move plays automatically after the roll. Pieces sharing a start or waiting in the yard count as one choice. **Advanced** adds safe stars, a bonus roll for a capture, and one optional +2 per player. If the sole move can be boosted, tap +2 during the short pause to use it. If only a boosted move is possible, choose whether to spend the boost or pass. A capture on six grants one bonus roll.

**Random online match** groups players by account type, player count and rules. **Play with friends** creates a private room. Send everyone the same invitation link. The game starts when full, or the host can fill vacancies with bots. Guests and Telegram users play in separate pools. The server rolls the die, validates moves, and stores each turn in SQLite. A bot plays a missed action after 30 seconds and takes the seat after two consecutive misses. Private rooms expire after ten minutes if play has not started.

## Hokm

Choose 2, 3 or 4 players, then play bots, find a random match or create a friends room. Bot matches save automatically per player in this browser. The sound toggle controls both the deal and card placement effects.

To play as a pair, create a four-player room, select **Partner**, and invite a friend by player number or single-use link. When they accept, select **Find random players**. The server seats you opposite each other and fills the two remaining places with two singles or another pair. You can also invite opponents or choose **Fill with bots**. Private invitations reserve one seat at a time. The room starts when full. The last three friends who accepted your invitations are available as shortcuts in this browser.

See [Pagat’s guide to Hokm](https://www.pagat.com/whist/hokm.html) for background on the game. Play counterclockwise, follow suit when possible, and play to seven points. Sweeping the first seven tricks earns two for the Hakem’s side or three for its opponents.

- Two players each get five cards. After declaring trump, the Hakem discards three and the opponent two. Starting with the Hakem, each player privately chooses the first card or commits to the unseen second card until both have thirteen.
- Three players play individually without the two of clubs. A hand ends on a sweep, an uncatchable lead or after all seventeen tricks. If the leaders tie, the third player wins.
- Four players sit in fixed opposite pairs. Only the Hakem sees five cards before declaring trump. The team that takes seven tricks wins the hand.

Hokm shares player numbers, the one-room account lock and WebSocket authentication. Its server in hokm-rooms.js sends a separate view per seat and never attaches clients to text or voice channels. The same rules engine validates online moves and local practice. A private lobby expires after ten minutes. Search requires every party member to maintain a thirty-second connection lease. An online turn lasts 35 seconds. A bot plays a missed turn, takes over after two consecutive misses, and replaces players who leave during play. Reopen an active room from the game center to resume before takeover.

The [browser checks](#local-checks) cover invitations, pairing, replay, reload, sound, touch input, long labels and both text directions.

## Online rooms

Chess and Backgammon share player numbers, a matchmaking service, invitations, room chat and a single WebSocket per open app. Open two independent browser profiles to try a match. Tabs in the same profile share a guest identity. Select **Find a match** in the same game on both devices. Back cancels the queue. An account can wait for or play one online match at a time. Guests match guests and Telegram players match Telegram players.

**Play with friends** shows your player number. Enter a friend's number to challenge them or create a private link. A direct invitation appears in the recipient's game center and in the matching game lobby. A link needs explicit acceptance and can open one room. Both expire after ten minutes. Chess uses the player's public profile for the challenge step. Backgammon sends it directly.

Matchmaking and accepted invitations open a two-player lobby. Either player can propose a preset or a custom time from 1 minute to 24 hours, in whole seconds. A change to the time or target clears both ready flags. Choose **Ready** to confirm the displayed settings. When both players agree, the server sets up the board and starts the first player's clock. Losing the last connection to a lobby clears that player's readiness. Leaving the lobby releases both seats without recording a game.

At the result screen either player can request a rematch. The sender can cancel it. The opponent can decline or accept. Acceptance opens a fresh lobby with the same settings, the same ranked or friendly status, swapped colors and both players unready. Leaving the result screen ends the rematch option.

In the pre-game lobby, during play and between hands, **Chat** opens the room's text conversation. Each message can contain up to 500 characters. The last 50 messages stay in server memory while the room has a connected participant. They disappear when the game ends, everyone disconnects or the server restarts. Only participants receive messages.

Both players must choose **Voice chat** and grant microphone access to talk. The microphone button mutes and unmutes. The adjacent close button leaves voice. Hiding the app, losing the connection or ending the game releases the microphone. Audio travels through the game server in 40 ms frames of 16 kHz mono PCM16. The application does not record it. Use HTTPS with WSS for remote play. Voice requires a browser or Telegram WebView with microphone access and AudioWorklet support.

### Running the service

Use one Node process. Pocket Arcade uses Nobat with `storage: { type: "sqlite", client: db }`. Its custom rooms, profiles and ratings also use SQLite directly. Changing the library storage alone does not migrate the app. Forward WebSocket upgrades for `/ws` to the same server as the site, preserving the public Host header. WebSocket pings run every 10 seconds. Queue seats expire after 25 seconds without renewal. The queue lives in process memory. SQLite retains rooms, lobby settings, readiness, scores, deadlines and invitations. Matches already in progress at upgrade keep their existing clocks until completion. Back up the database before upgrading. The first run renames the legacy chess tables in a transaction, preserving player numbers, game IDs and ratings. The legacy `/api/chess` endpoint serves compatibility requests and offline practice uploads.

### Adding a game

Register a two-seat adapter in `room-service.js` and provide its presets, targets and increment in `public/match-settings.js`. [Nobat.js](https://github.com/deramil/Nobat.js/tree/v0.2.0/src) validates proposals, starts hands and accounts for time. The adapter's `start()` returns an initial turn and game state. Its `act(room, side, command)` checks the rules and updates that state. Return `false` for invalid commands, a result object for a completed game or no result to continue. The shared layer owns membership, room revisions, timers, resignation, persistence and notifications. For multi-hand matches, use `initial()` to create the scores, `bonus()` to return earned milliseconds and `continueMatch()` to settle the hand and schedule an interval. Optional hooks also support results, player stats and matchmaking priorities. See `chess-online.js` and `backgammon-online.js`. Enable chat explicitly in `room-socket.js` for games where players may communicate. The browser imports the installed Nobat client from `/nobat-client.js` through `public/room-client.js`. Keep that asset in the offline Ludo cache when upgrading the client.

The client uses `network.open` in `public/room-client.js`. Reuse `roomPanel` from `public/match-lobby.js`, `friendsUI`, `tickRoom` and `channel.chat.mount` for the room controls. Register the game's view and link routing in `public/ui.js`, the Telegram invitation prefix in `bot.js`, and static files in `server.js`. The app uses one authenticated socket for lobby notifications, game commands, board updates, text and audio.

## Backgammon

Choose **Play online** to enter a public queue or play with a friend. The server assigns colors, rolls the opening dice and validates each move. Both players see moves and undos as they happen. Play to 1, 3, 5 or 7 points. The first player to reach or exceed the target wins. A single earns 1 point, a gammon earns 2 and a backgammon earns 3. Between hands, both clocks pause for six seconds and the next hand opens automatically.

The selected time per point defaults to three minutes. Each player starts with that time multiplied by the target. For example, 1 minute and a target of 3 starts each player at 3:00. A balance of 1:30 carries into the next hand as 1:30. Add ten seconds once per completed turn, including a forced pass or the last bear-off. Rolls, individual checker moves, doubles and undos earn no extra increments. Timeout or resignation loses the entire match. Backgammon leaves chess ratings and history unchanged.

Play against the bot as White or take turns on one device. Each player rolls one die to open. Ties reroll automatically. The higher roll goes first and plays both dice. The board remains fixed in both languages. White moves from 24 to 1 and Black from 1 to 24.

**Auto-roll** starts off. Check it to roll automatically when your turn starts, including a turn already waiting for a roll. The setting is saved per player in this browser. Two players sharing one device share the checkbox. Online it affects only your own rolls. The server still handles the opening dice for both players when a hand starts.

Press a glowing checker to reveal legal destinations. Drag it with a mouse or finger to a marked point or tap the checker and then the destination. Releasing outside a legal destination cancels the drag. The upper tray collects black checkers and the lower tray collects white. When a checker can bear off, tap its highlighted tray or drag it there.

The game plays forced steps automatically, including forced bar entries and consecutive bear-offs. It stops at the next choice. A blocked roll or a turn played entirely by automatic moves passes to the opponent automatically. If you make even one move yourself, **End turn** stays manual even when the remaining steps are forced. Undo pauses automatic moves until you move again. Bearing off the final checker still wins the hand immediately. Online, the active client submits forced moves and the end of the turn through the same versioned, server-validated channel as manual play.

The dice and checker effects use [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)), converted to mono MP3 from diceThrow2/3, chipLay1/3, chipsCollide1 and chipsStack2. They follow the arcade sound setting. Reduced motion skips the 3D dice tumble and checker flights.

Marked destinations include legal combinations for the same checker. For a 2 and a 1, tap three points away to play both dice if either intermediate point is legal. Doubles can chain up to four steps. The first legal dice order is used when both work. To choose a particular route, tap the intermediate point first. Undo reverses one die at a time.

The game enforces bar entry, hits, blocks, doubles, the maximum number of playable dice, higher-die priority and bearing off. A win is scored as a single, gammon or backgammon. Local games are single hands. There is no doubling cube.

Use **Undo** during the current turn. After **End turn**, moves are final. For local games, Back opens the game menu. One unfinished local game, including its dice and current moves, is saved per player. **Resume** opens the saved position. Starting a new local game asks before replacing it. An online match is saved separately on the server and can be reopened from **Return to room**.

## Chess

Choose Chess in the game center. To test a live game locally, use a regular browser window and a private window, then choose **Find a match** in each. Tabs sharing local storage share one player. Telegram players and guests use separate queues and leaderboards. The guest key stays in local storage. Clearing it loses access to the corresponding server-side rating.

Live matches use the agreed time per player, defaulting to five minutes, with no increment. Colors are random for the first game. The server validates moves using chess.js, tracks clocks, and saves games and Elo in SQLite. Return to Chess after reconnecting to resume. Clocks keep running during disconnections. Checkmate, resignation and timeout decide wins. Running out of time loses the game even against a lone king. Stalemate, insufficient material, threefold repetition and the 50-move rule automatically draw the game. Players can also agree to draw. Elo starts at 1200 with K = 32. The leaderboard includes players with at least one completed live game.

Bot practice is untimed and unrated. Choose either color and play against random legal moves, one-ply evaluation, or a time-limited alpha-beta search up to three plies. The bot runs on the device. Undo takes you back to your previous turn.

### Player profiles

Open **My profile** in the chess lobby. Choose All, Online or Bot to filter wins, draws, losses, win rate and game history. Unfinished practice sessions are shown separately and excluded from completed games and win rate. Other players in your league can see your arcade player number, Elo, rank, online results and rating chart. Your account identifiers, move history and bot statistics stay private.

The rating chart follows ranked matches from the initial rating through every recorded Elo change. Drag along the chart or use the arrow keys to inspect the rating, date and change for a particular game. Practice has no effect on the chart or leaderboard.

### Play with friends

Select someone on the leaderboard or enter their player number in **Play with friends**. Choose **Challenge to a game** on their profile. The recipient can accept or decline in the chess lobby. The server does not send unsolicited Telegram messages.

Alternatively, choose **Create private link** and share or copy it. Anyone in the same league with that link can preview it. Only the first acceptance opens a lobby. Keep the waiting screen open. Back cancels the invitation. Direct and link invitations expire after ten minutes and survive server restarts. Friendly games use the same time options. They count toward online results and history, but leave Elo and ranked game totals unchanged.

Guest links use the current browser origin. A loopback link works only on the same computer. Use a public HTTPS deployment for remote friends. For Telegram players, the server discovers the bot username via getMe and uses [Mini App start links](https://core.telegram.org/bots/webapps#launching-the-main-mini-app) when enabled, or a private bot start link with a launch button otherwise.

### Game history

The chess lobby shows your history in pages of ten, newest first. SQLite retains every game without a count limit. Keep the database on persistent storage and include it in your backups. Telegram history follows the signed account. Guests need the original browser key to access their history.

Finished online games are indexed for both players in the same transaction as the Elo update. The first startup with history support also indexes previous matches, using their last recorded clock timestamp when the exact finish time is unavailable. A game without moves still has a history entry.

Practice sessions save on start, every move and every undo. The latest revision replaces the previous position for that session. Interrupted practice sessions remain available for review. Local pending records retry on reconnection or when reopening Chess. Opening Chess also imports practice games still present in the previous device history. Previously evicted local-only practice records cannot be recovered.

### Game analysis

Choose **Game analysis** on a result screen, or **End & analyze** when leaving practice. During practice, **Game analysis** pauses play so you can review the current position and return to the same board. Ranked matches only offer review after the result. **Bot history & analysis** opens your profile with the bot filter selected. Open any history entry with moves to start a review without changing the game or rating. The PGN download includes moves and the result. A stopped practice game has an unfinished result.

Analysis runs on demand in a browser worker using the single-threaded [Stockfish.js 17.1 Lite source](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f) (GPLv3, license served at /stockfish-license.txt). The first review loads about 7 MB of WebAssembly from this server. Normal analysis targets depth 12 with a 30,000 node limit per position. Deeper analysis targets depth 16 with a 180,000 node limit. The actual depth and suggested moves can vary. Closing the review terminates the worker. The board and move list remain available if the engine fails.

Scores favor White when positive. M indicates a forced mate. For grading, the app converts centipawns to a relative advantage using 1 / (1 + exp(-cp / 260)). Loss is the decrease from the mover's perspective, floored at zero. The engine's first choice has zero loss. Inaccuracy, mistake and blunder start at losses of 0.05, 0.10 and 0.20 respectively. Allowing a forced mate is also marked as a blunder. Estimated accuracy averages 100 × exp(-4 × loss) for each side. These are app-specific estimates.

## Telegram

1. Create a bot with [BotFather](https://t.me/BotFather) using `/newbot`.
2. Run a single instance behind an HTTPS reverse proxy forwarding the domain root to port 3000. Keep arcade.sqlite on a persistent writable volume. Use HOST=0.0.0.0 inside containers when needed.
3. Copy .env.example to .env and fill in BOT_TOKEN and APP_URL (public HTTPS root). Keep the token private. Restart the server after changes.
4. The server uses long polling. Use a bot without an active webhook or another polling process. On startup it sets the menu button and commands. To also display a profile launch button, configure the Main Mini App in BotFather with the same URL.
5. Send `/start` in a private chat. Choose a language with `/language` or try `/language fa`, finish a level, then check `/stats`. Use `/language en` for English.

The server checks signed Telegram init data for up to 24 hours and replays winning moves. Reopen Telegram Mini Apps after expiry. Guest progress is independent.

## Local checks

Run `node --test` for game rules, bot replies with a mock transport, wallet and local API tests. No Telegram credentials are needed.

The optional browser suite uses an existing Chrome and Playwright Core. See [setup instructions](../README.md#development). Set PLAYWRIGHT_CORE to the absolute directory of an existing playwright-core module if it isn't on the module path. Run `node checks/browser.mjs` from the project root. It uses a temporary database, a mock Telegram bridge, synthetic microphone devices and a local loopback server. No live bot is started.

Set any of these environment variables to separate, existing output directories to capture screenshots during a run. Keep local captures under `.preview/`.

| Variable | Captures |
| --- | --- |
| `LAYOUT_PREVIEW` | Enables English and Persian layout checks at compact mobile and desktop widths |
| `UI_PREVIEW` | Cat Sort, Hokm and Backgammon |
| `CHESS_PREVIEW` | Chess, profiles and game review |
| `ROOM_PREVIEW` | Matchmaking and room controls |
| `LUDO_PREVIEW` | Ludo setup, boards and team play |

## Cat Sort

Cat Sort has 40 levels. Tap a perch and then an empty perch or one with the same color at its inner edge. Matching kittens travel together up to the available capacity. Each of the two beds holds just one kitten. Six matching kittens go home when their house is active. Until then they sleep on their perch and cannot move. Sending them home removes their perch and opens the next house. A box marked ×1 opens after the first group goes home.

The first three layouts were modeled on an Android version of the puzzle. Levels 4–40 were designed for Pocket Arcade. Each layout in `public/cat-levels.js` includes a tested route without tools. Rows read from the wall toward the center. Each move contains two base-14 digits indicating its source and destination. The first twelve slots are perches and the last two are beds. The third field lists the house queue, including repeated colors. The first two boards default to ascending order.

Undo restores tools, removed rows, sleeping groups and boxes. Players can organize twice and add a perch once if the starting board has fewer than twelve perches. Hints follow a tested solution or run a bounded search after a detour. The v3 layout uses a fresh save key for all unfinished attempts. Completed levels, wallets, purchases and preferences carry over.
