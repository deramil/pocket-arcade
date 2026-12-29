# Pocket Arcade

Play a four-player hand of **Hokm**, challenge a friend to **Chess** or work through **40 Cat Sort puzzles**. Pocket Arcade runs in a browser and as a Telegram Mini App, with English and right-to-left Persian interfaces.

[راهنمای فارسی](docs/README.fa.md) · [Quick start](#quick-start) · [Game guide](docs/guide.md) · [Telegram setup](#telegram-mini-app) · [Development](#development)

| Ludo | Hokm | Backgammon |
| :---: | :---: | :---: |
| ![Ludo board with four players and highlighted moves](docs/screenshots/ludo.png) | ![Four-player Hokm trick won with the ace of spades](docs/screenshots/hokm.png) | ![Backgammon board with the opening roll controls](docs/screenshots/backgammon.png) |

## Quick start

Use **Node.js 24 LTS** and npm. The server serves the game files directly and creates a local SQLite database on first launch. Guest play works without a Telegram account or bot token.

```sh
git clone https://github.com/deramil/pocket-arcade.git
cd pocket-arcade
npm ci
npm start
```

Open [localhost on port 3000](http://127.0.0.1:3000). On Windows PowerShell, use `npm.cmd` if script execution is restricted.

**Try a match on one computer.** Open the arcade in a normal window and a private window. In each, open Chess and select **Find a match**. Two tabs in the same profile share a guest identity. For a private game across devices, host the server at a URL both players can reach and share an invitation link.

## Games

| Game | Players | What to try |
| --- | :---: | --- |
| [Ludo](docs/guide.md#ludo) | 2–4 | Race in teams, play against bots or pass one device around. Local play works offline after the first visit to Ludo on localhost or HTTPS. |
| [Hokm](docs/guide.md#hokm) | 2–4 | Choose trump, play solo variants or invite a partner and find another pair. |
| [Backgammon](docs/guide.md#backgammon) | 2 | Play a local game, face a bot or set up a timed online match to 1, 3, 5 or 7 points. |
| [Chess](docs/guide.md#chess) | 2 | Play ranked or friendly games, practice against three bot levels, review moves with Stockfish and export PGN. |
| [Cat Sort](docs/guide.md#cat-sort) | 1 | Group six matching kittens, unlock their houses and resume an unfinished level with its undo history. |

| Chess | Game analysis | Cat Sort |
| :---: | :---: | :---: |
| ![Persian chess practice with legal pawn moves highlighted](docs/screenshots/chess.png) | ![Stockfish review with move navigation in Persian](docs/screenshots/review.png) | ![Persian Cat Sort tutorial with kittens on perches](docs/screenshots/cat-sort.png) |

Chess and Backgammon rooms include text chat and optional two-way voice. Guests and Telegram players have separate matchmaking pools. Clearing browser storage resets the guest identity and local saves.

## Telegram Mini App

1. Create a bot with [BotFather](https://t.me/BotFather) using `/newbot`.
2. Run one Node.js process behind an HTTPS reverse proxy. Forward the site root and WebSocket upgrades for `/ws` to that process and preserve the public Host header.
3. Copy [`.env.example`](.env.example) to `.env`. Set `BOT_TOKEN` to the bot token and `APP_URL` to the public HTTPS root, such as `https://games.example.org/`. The default address is `127.0.0.1:3000`.
4. Restart the server and send `/start` to the bot in a private chat. Try `/language fa`, `/language en` or `/stats`.

The bot uses long polling. Remove any existing webhook and stop other pollers for this token. Keep `.env` private and store `arcade.sqlite` on a persistent writable volume. Back up the database before upgrades. See [running the service](docs/guide.md#running-the-service) for details.

## Development

The browser client uses HTML, CSS and JavaScript modules. [Nobat.js v0.2.0](https://github.com/deramil/nobat.js/tree/v0.2.0) provides the room service, clocks and WebSocket transport. The server keeps game rules and Telegram identities here. The browser loads the client from the same installed package at `/nobat-client.js`. `npm ci` installs the pinned GitHub dependency. Pocket Arcade passes its SQLite connection to Nobat so ratings, game history and room changes share the same database.

```sh
npm test
```

For the optional browser checks, install Google Chrome and run the following from the project root.

```sh
npm install --no-save --package-lock=false playwright-core
node checks/browser.mjs
```

The checks start an isolated server with a temporary database, test players and simulated microphone input. See [screenshot options](docs/guide.md#local-checks) and [adding a game](docs/guide.md#adding-a-game).

For contributions, include a test for rule changes. For interface changes, check both languages at 320px and 390px and include screenshots with test data.

## License and credits

Pocket Arcade is licensed under the [GNU General Public License v3.0](LICENSE). Third-party components retain their own licenses.

- Chess uses [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause) and [Stockfish.js 17.1 Lite](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f) (GPLv3). The review screen links to the engine source and license.
- Online rooms use [ws](https://github.com/websockets/ws) (MIT).
- [Outfit](public/outfit-license.txt) and [Vazirmatn](public/vazirmatn-license.txt) are distributed under the SIL Open Font License 1.1.
- Backgammon sound effects are adapted from [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) (CC0).
