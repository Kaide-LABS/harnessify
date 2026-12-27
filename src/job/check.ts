// The person's check: one command line, run by the system's shell as npm runs its scripts (sh, on Windows cmd.exe). Its exit code is the verdict.
import { spawn, spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { running } from "./stop.ts";

export const TAIL = 4000;
export interface Checked { passed: boolean; why: string; tail: string; minutes: number; missing: boolean }

const WINDOWS = process.platform === "win32";
const BUILT_IN = /^(assoc|break|call|cd|chdir|cls|color|copy|date|del|dir|echo|endlocal|erase|exit|for|ftype|goto|if|md|mkdir|mklink|move|path|pause|popd|prompt|pushd|rd|rem|ren|rename|rmdir|set|setlocal|shift|start|time|title|type|ver|verify|vol)$/i;

/** Is there a program for the first word of the command? Only a sure "no" is a no: a word that the shell would first change counts as found. */
export function found(command: string): boolean {
  const first = WINDOWS ? /^\s*(?:"([^"%]+)"|([^\s"|&<>()%^@=,;]+)(?=[\s|&<>)]|$))/ : /^\s*(?:[A-Za-z_]\w*=[^\s"'\\$`]*\s+)*(?:"([^"$`\\]+)"|'([^']+)'|([^\s"'|&;<>()$`*?~\\{}[\]#!=]+)(?=[\s|&;<>)]|$))/;
  const word = first.exec(command)?.slice(1).find((w) => w !== undefined);
  if (word === undefined) return true;
  if (!WINDOWS) return spawnSync("/bin/sh", ["-c", 'command -v "$1" >/dev/null 2>&1', "sh", word]).status === 0;
  if (BUILT_IN.test(word)) return true;
  const ends = ["", ...(process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";")];
  const folders = /[\\/]/.test(word) || isAbsolute(word) ? [""] : ["", ...(process.env.PATH ?? "").replaceAll('"', "").split(delimiter)];
  return folders.some((f) => ends.some((e) => statSync(resolve(f, word + e), { throwIfNoEntry: false })?.isFile() === true));
}

/** The last bytes of an output, without colours and without half a letter at the front. */
export function tailOf(output: Buffer): string {
  const plain = Buffer.from(output.toString("utf8").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replaceAll("\r\n", "\n").trimEnd());
  let from = Math.max(0, plain.length - TAIL);
  while (from > 0 && ((plain[from] ?? 0) & 0xc0) === 0x80) from++;
  return plain.subarray(from).toString("utf8");
}

export async function runCheck(command: string, limit: number): Promise<Checked> {
  const began = Date.now();
  // a group of its own, so that all of it can be ended
  const child = spawn(command, { shell: true, detached: !WINDOWS, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const end = (): void => {
    if (child.pid === undefined) return;
    try {
      // by its full path: Windows looks for a bare name in the project folder first
      if (WINDOWS) spawn(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe"), ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }).on("error", () => {});
      else process.kill(-child.pid, "SIGKILL");
    } catch {
      // it has ended by itself
    }
  };
  let late = false;
  const timer = setTimeout(() => ((late = true), end()), limit * 60_000);
  running(end);
  let output: Buffer = Buffer.alloc(0);
  const take = (b: Buffer): void => {
    output = Buffer.concat([output, b]);
    if (output.length > 1 << 20) output = output.subarray(-(1 << 16));
  };
  child.stdout.on("data", take);
  child.stderr.on("data", take);
  const code = await new Promise<number | null>((done) => {
    child.on("error", () => done(127));
    // a program that the check left running can hold the pipes open for ever
    child.on("exit", (c) => setTimeout(() => (end(), child.stdout.destroy(), child.stderr.destroy(), done(c)), 2000).unref());
    child.on("close", (c) => done(c));
  });
  clearTimeout(timer);
  running(null);
  const passed = code === 0 && !late;
  return {
    passed,
    why: late ? `not finished after ${limit} ${limit === 1 ? "minute" : "minutes"}` : code === null ? "it was ended from outside" : `exit code ${code}`,
    tail: tailOf(output),
    minutes: (Date.now() - began) / 60_000,
    // Windows says 1, in the language of the computer; elsewhere 127 can also come from a program that the check itself calls
    missing: !passed && !late && (WINDOWS || code === 127) && !found(command),
  };
}
