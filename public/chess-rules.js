export const opposite = (side) => (side === "w" ? "b" : "w");

export function outcome(board) {
  if (board.isCheckmate())
    return { reason: "mate", winner: opposite(board.turn()) };
  if (board.isStalemate()) return { reason: "stalemate" };
  if (board.isInsufficientMaterial()) return { reason: "material" };
  if (board.isThreefoldRepetition()) return { reason: "repetition" };
  if (board.isDrawByFiftyMoves()) return { reason: "fifty" };
  return null;
}
