// Runs our own checks in a separate process with a time limit per piece. Whatever a file does to a pattern (endless backtracking, memory, a crash), the
// process is ended, the piece is "incomplete", and the next piece gets a fresh process.

import { fork, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { OwnResult, Piece } from "./types.ts";

export const PIECE_LIMIT_MS = 30_000;
const WORKER = fileURLToPath(new URL("./worker.ts", import.meta.url));
const NOTHING: OwnResult = { hash: null, files: [], started: [], mentions: [], autoRuns: [], findings: [], unfinished: [] };

type Answer = { readonly n: number; readonly early?: OwnResult; readonly result?: OwnResult };

export class Checker {
  private child: ChildProcess | null = null;
  private n = 0;
  private readonly limitMs: number;
  private readonly workerFile: string;

  constructor(limitMs = PIECE_LIMIT_MS, workerFile = WORKER) {
    this.limitMs = limitMs;
    this.workerFile = workerFile;
  }

  check(piece: Piece): Promise<OwnResult> {
    this.child ??= fork(this.workerFile, [], {
      execArgv: ["--no-warnings", "--permission", "--allow-fs-read=*", "--max-old-space-size=1024"],
      env: {},
      cwd: tmpdir(),
      // its error output could quote a hostile file, so it goes nowhere
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    const child = this.child;
    const n = ++this.n;
    return new Promise((resolve) => {
      let early: OwnResult = NOTHING;
      const finish = (r: OwnResult, broken: boolean): void => {
        clearTimeout(timer);
        child.removeAllListeners();
        if (broken) {
          child.on("error", () => {});
          child.kill("SIGKILL");
          this.child = null;
        }
        resolve(r);
      };
      const fail = (why: string): void => finish({ ...early, unfinished: [...new Set([...early.unfinished, why])], cut: true }, true);
      const timer = setTimeout(() => fail(`the checks took longer than ${Math.round(this.limitMs / 1000)} seconds`), this.limitMs);
      child.on("message", (m: Answer) => {
        if (m.n !== n) return;
        if (m.early !== undefined) early = m.early;
        if (m.result !== undefined) finish(m.result, false);
      });
      child.on("exit", () => fail("the checks broke off"));
      child.on("error", () => fail("the checks could not be started"));
      child.send({ n, piece }, (e) => {
        if (e !== null) fail("the checks could not be started");
      });
    });
  }

  close(): void {
    this.child?.removeAllListeners();
    this.child?.kill("SIGKILL");
    this.child = null;
  }
}
