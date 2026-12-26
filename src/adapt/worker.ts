// The process that opens hostile files. pool.ts starts it with Node's permission switch: it may read, and may neither write nor start a program. How it answers: tell.ts.
import { checkPiece } from "./check.ts";
import { tell } from "./tell.ts";
import type { Piece } from "./types.ts";

process.on("message", (m: { readonly n: number; readonly piece: Piece }) => {
  const result = checkPiece(m.piece, (early) => tell({ n: m.n, early }));
  tell({ n: m.n, result });
});
process.on("disconnect", () => process.exit(0));
