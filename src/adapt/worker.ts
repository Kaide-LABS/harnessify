// The process that opens hostile files. pool.ts starts it with Node's permission switch: it may read, and may neither write nor start a program.
import { checkPiece } from "./check.ts";
import type { Piece } from "./types.ts";

process.on("message", (m: { readonly n: number; readonly piece: Piece }) => {
  const result = checkPiece(m.piece, (early) => process.send?.({ n: m.n, early }));
  process.send?.({ n: m.n, result });
});
process.on("disconnect", () => process.exit(0));
