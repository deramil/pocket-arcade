import { createRooms as createNobatRooms } from "@deramil/nobat";
import { createHokmRooms } from "./hokm-rooms.js";
import { createLudoRooms } from "./ludo-rooms.js";
import { chessAdapter } from "./chess-online.js";
import { backgammonAdapter } from "./backgammon-online.js";
import { settingsFor } from "./public/match-settings.js";

function migrate(db) {
  db.exec("BEGIN");
  try {
    const exists = (name) =>
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
        .get(name);
    if (exists("chess_players"))
      db.exec("ALTER TABLE chess_players RENAME TO room_players");
    if (exists("chess_games"))
      db.exec("ALTER TABLE chess_games RENAME TO rooms");
    if (exists("chess_invites"))
      db.exec(`
      ALTER TABLE chess_invites RENAME TO room_invites;
      ALTER TABLE room_invites ADD COLUMN kind TEXT NOT NULL DEFAULT 'chess';
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS room_players(
        id INTEGER PRIMARY KEY, account TEXT UNIQUE NOT NULL, pool TEXT NOT NULL,
        elo INTEGER DEFAULT 1200, played INTEGER DEFAULT 0, game INTEGER
      );
      CREATE INDEX IF NOT EXISTS chess_ranks ON room_players(pool,elo DESC);
      CREATE TABLE IF NOT EXISTS rooms(
        id INTEGER PRIMARY KEY, deadline INTEGER, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS room_deadline ON rooms(deadline);
      COMMIT;
    `);
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function createRooms(
  db,
  identity,
  now = Date.now,
  telegramLink = () => null,
) {
  migrate(db);
  const games = new Map([
    ["chess", chessAdapter(db)],
    ["backgammon", backgammonAdapter],
  ]);

  const decode = (data) => {
    const g = { kind: "chess", ...JSON.parse(data) };
    // Games already in progress before lobbies existed keep their original clocks.
    if (!g.phase) {
      g.phase = g.result ? "finished" : "playing";
      g.settings = { seconds: 300, target: 1, increment: 0 };
      if (g.kind === "backgammon") {
        g.scores = { w: 0, b: 0 };
        g.hands = [];
        if (g.result?.reason === "off") {
          g.scores[g.result.winner] = g.result.points;
          g.hands.push({ ...g.result, at: g.endedAt ?? g.at });
        }
      }
    }
    return g;
  };

  const rooms = createNobatRooms({
    storage: { type: "sqlite", client: db },
    now,
    games,
    decode,
    settingsFor,
    extensions: {
      hokm: (context) => createHokmRooms({ ...context, telegramLink }),
      ludo: (context) => createLudoRooms({ ...context, telegramLink }),
    },
    authenticate(auth) {
      const id = identity(auth);
      if (Number.isSafeInteger(id))
        return { pool: "telegram", account: "tg:" + id };
    },
    linkBase: (kind, pool) => (pool === "telegram" ? telegramLink(kind) : null),
  });
  // HTTP compatibility for existing chess clients and offline practice uploads.
  function handle(body, res) {
    const id = rooms.login(body);
    if (!id) return res.writeHead(401).end();
    const data = rooms.command(id, "chess", body);
    res
      .writeHead(data.saved === false ? 422 : 200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(data));
  }

  return { ...rooms, handle };
}
