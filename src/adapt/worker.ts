// The process that opens hostile files. pool.ts starts it with Node's permission switch: it may read, and may neither write nor start a program.
// Its answers go out on its standard output, one line of JSON each, written at once and to the end. A message of the usual kind (`process.send`) that is larger than the buffer of the system waits until this
// process is idle, and a process that is busy with a slow file never is: all that was found before would be lost with it.
import { writeSync } from "node:fs";
import { checkPiece } from "./check.ts";
import type { OwnResult, Piece } from "./types.ts";

const pause = new Int32Array(new SharedArrayBuffer(4));
function tell(answer: { readonly n: number; readonly early?: OwnResult; readonly result?: OwnResult }): void {
  const line = Buffer.from(`${JSON.stringify(answer)}\n`);
  for (let at = 0; at < line.length; ) {
    try {
      at += writeSync(1, line, at);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EAGAIN") throw e;
      Atomics.wait(pause, 0, 0, 2); // the reader has to catch up
    }
  }
}

process.on("message", (m: { readonly n: number; readonly piece: Piece }) => {
  const result = checkPiece(m.piece, (early) => tell({ n: m.n, early }));
  tell({ n: m.n, result });
});
process.on("disconnect", () => process.exit(0));
