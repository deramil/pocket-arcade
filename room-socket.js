import { attachRoomSocket as attach } from "@deramil/nobat";

export function attachRoomSocket(server, rooms) {
  return attach(server, rooms, {
    chat: (kind) => kind === "chess" || kind === "backgammon",
  });
}
