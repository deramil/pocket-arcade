import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocket } from "ws";
import { createRooms } from "./room-service.js";
import { attachRoomSocket } from "./room-socket.js";

test(
  "chat and audio follow authenticated room membership and stop when the room ends",
  { timeout: 8000 },
  async (t) => {
    const db = new DatabaseSync(":memory:");
    const server = createServer();
    const wss = attachRoomSocket(
      server,
      createRooms(db, () => undefined),
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const sockets = [];
    t.after(async () => {
      const closed = once(wss, "close");
      for (const ws of sockets) ws.terminate();
      await new Promise((resolve) => server.close(resolve));
      await closed;
      db.close();
    });
    const url = "ws://127.0.0.1:" + server.address().port + "/ws";
    async function connect(guest) {
      const ws = new WebSocket(url);
      sockets.push(ws);
      const messages = [];
      ws.on("message", (bytes, binary) =>
        messages.push(binary ? bytes : JSON.parse(bytes)),
      );
      const take = async (predicate) => {
        while (!messages.some(predicate)) await once(ws, "message");
        return messages.splice(messages.findIndex(predicate), 1)[0];
      };
      await once(ws, "open");
      const send = (data) =>
        ws.send(Buffer.isBuffer(data) ? data : JSON.stringify(data));
      send({ type: "auth", guest: guest.repeat(64) });
      const { id } = await take((m) => m.type === "ready");
      let seq = 0;
      async function call(action, extra = {}, kind = "backgammon") {
        send({
          type: "call",
          kind,
          seq: ++seq,
          body: { action, ...extra },
        });
        return (await take((m) => m.type === "reply" && m.seq === seq)).data;
      }
      return { send, take, id, call, messages, close: () => ws.close() };
    }
    const [a, b, c, d] = await Promise.all(["a", "b", "c", "d"].map(connect));
    await a.call("join");
    const g = (await b.call("join")).game;
    await c.call("join");
    const other = (await d.call("join")).game;
    assert.notEqual(g.id, other.id);
    const readyInOther = await c.call("ready", {
      game: other.id,
      version: other.version,
    });
    c.close();
    const reset = await d.take(
      (m) =>
        m.type === "change" &&
        m.data?.game?.version > readyInOther.game.version,
    );
    assert.equal(reset.data.game.phase, "lobby");
    assert.deepEqual(reset.data.game.ready, { w: false, b: false });
    const reconnected = await connect("c");
    await reconnected.call("status");
    for (const p of [a, b, reconnected, d]) {
      const room = p === a || p === b ? g.id : other.id;
      p.send({ type: "voice", room, enabled: true });
      await p.call("status");
    }
    const frame = Buffer.alloc(1284);
    frame.writeUInt32LE(g.id);
    reconnected.send({ type: "chat", room: g.id, text: "outside" });
    reconnected.send(frame);
    await reconnected.call("status");
    a.send({ type: "chat", room: g.id, text: "inside", from: c.id });
    a.send(frame);
    const chat = await b.take((m) => m.type === "chat");
    assert.equal(chat.message.text, "inside");
    assert.equal(chat.message.from, a.id);
    assert.deepEqual(await b.take(Buffer.isBuffer), frame);
    const ready = { game: g.id, version: g.version };
    await a.call("ready", ready);
    const started = await b.call("ready", ready);
    await b.call("resign", { game: g.id, version: started.game.version });
    a.send({ type: "chat", room: g.id, text: "after" });
    a.send(frame);
    await a.call("status");
    for (const p of [b, reconnected, d]) {
      await p.call("status");
      assert.ok(
        !p.messages.some((m) => m.type === "chat" || Buffer.isBuffer(m)),
      );
    }
    // Both clients try to use the normal room transport in a private-card game.
    const [e, f] = await Promise.all(["e", "f"].map(connect));
    for (const p of [e, f]) await p.call("join", { n: 2 }, "hokm");
    const desk = (await e.call("status", {}, "hokm")).game;
    for (const p of [e, f]) {
      p.send({ type: "voice", room: desk.id, enabled: true });
      await p.call("status", {}, "hokm");
    }
    frame.writeUInt32LE(desk.id);
    e.send({ type: "chat", room: desk.id, text: "forbidden" });
    e.send(frame);
    for (const p of [e, f]) {
      await p.call("status", {}, "hokm");
      assert.ok(
        !p.messages.some(
          (m) =>
            ["chat", "presence", "messages"].includes(m.type) ||
            Buffer.isBuffer(m),
        ),
      );
    }
  },
);
