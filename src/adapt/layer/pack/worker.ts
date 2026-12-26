// The process that opens the files of a pack. pool.ts starts it with Node's permission switch: it may read, and may neither write nor start a program.
import { tell } from "../../tell.ts";
import { lookAtPack, type Asked } from "./look.ts";

process.on("message", (m: { readonly n: number; readonly piece: Asked }) => {
  const result = lookAtPack(m.piece, (early) => tell({ n: m.n, early }));
  tell({ n: m.n, result });
});
process.on("disconnect", () => process.exit(0));
