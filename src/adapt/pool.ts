// Runs our own checks in a separate process with a time limit per piece. Whatever a file does to a pattern (endless backtracking, memory, a crash), the
// process is ended, the piece is "incomplete", and the next piece gets a fresh process.

import { fork, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { OwnResult, Piece } from "./types.ts";

export const PIECE_LIMIT_MS = 30_000;
const WORKER = fileURLToPath(new URL("./worker.ts", import.meta.url));
// Installed, this code lies below node_modules, where Node does not strip types by itself, and hooks do not reach a child.
const HOOK = new URL("../../bin/hook.mjs", import.meta.url).href;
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
      execArgv: ["--no-warnings", "--permission", "--allow-fs-read=*", "--max-old-space-size=1024", "--import", HOOK],
      env: {},
      cwd: tmpdir(),
      // its error output could quote a hostile file, so it goes nowhere
      stdio: ["ignore", "pipe", "ignore", "ipc"],
    });
    const child = this.child;
    const n = ++this.n;
    return new Promise((resolve) => {
      /** The last early answer that came whole. It is only read when it is needed. */
      let last = "";
      let parts: Buffer[] = [];
      const finish = (r: OwnResult, broken: boolean): void => {
        clearTimeout(timer);
        child.removeAllListeners();
        child.stdout?.removeAllListeners("data");
        if (broken) {
          child.on("error", () => {});
          child.kill("SIGKILL");
          this.child = null;
        }
        resolve(r);
      };
      const fail = (why: string): void => {
        const early = last === "" ? NOTHING : ((JSON.parse(last) as Answer).early ?? NOTHING);
        finish({ ...early, unfinished: [...new Set([...early.unfinished, why])], cut: true }, true);
      };
      const timer = setTimeout(() => fail(`the checks took longer than ${Math.round(this.limitMs / 1000)} seconds`), this.limitMs);
      // the usual channel does for small answers
      child.on("message", (m: Answer) => {
        if (m.n !== n) return;
        if (m.early !== undefined) last = JSON.stringify(m);
        if (m.result !== undefined) finish(m.result, false);
      });
      child.stdout?.on("data", (b: Buffer) => {
        for (let at = b.indexOf(10); at !== -1; at = b.indexOf(10)) {
          const line = Buffer.concat([...parts, b.subarray(0, at)]).toString("utf8");
          [parts, b] = [[], b.subarray(at + 1)];
          // the number of the question and the kind stand at the start, so that a long early answer need not be read
          if (line.startsWith(`{"n":${n},"early":`)) last = line;
          else if (line.startsWith(`{"n":${n},"result":`)) return finish((JSON.parse(line) as Answer).result as OwnResult, false);
        }
        if (b.length > 0) parts.push(b);
      });
      child.on("close", () => fail("the checks broke off")); // after everything it wrote was read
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
