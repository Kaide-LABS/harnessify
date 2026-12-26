// How a checking process hands its answers to pool.ts: one line of JSON each on its standard output, written at once and to the end. A message of the usual kind (`process.send`) that is larger than the
// buffer of the system waits until this process is idle, and a process that is busy with a slow file never is: all that was found before would be lost with it.
import { writeSync } from "node:fs";

const pause = new Int32Array(new SharedArrayBuffer(4));
export function tell<T>(answer: { readonly n: number; readonly early?: T; readonly result?: T }): void {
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
