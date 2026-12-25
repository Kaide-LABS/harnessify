// "Readable only by the owner." On Linux and macOS the modes of files and folders say it. On Windows they do not: there the folder gets a list of its own that names the person alone.

import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync } from "node:fs";
import { join, win32 } from "node:path";

export function onlyMine(folder: string): void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") return chmodSync(folder, 0o700);
  const root = process.env.SystemRoot ?? "";
  if (!/^[a-z]:\\windows$/i.test(root)) throw new Error("the Windows folder was not found where it belongs");
  const run = (name: string, args: string[]): string => {
    const r = spawnSync(join(root, "System32", name), args, { cwd: root, encoding: "utf8", timeout: 15_000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    if (r.status !== 0) throw new Error(`Windows did not let us make the folder private (${name})`);
    return r.stdout;
  };
  const me = /S-1-[\d-]+/.exec(run("whoami.exe", ["/user", "/fo", "csv", "/nh"]))?.[0];
  if (me === undefined) throw new Error("Windows did not say who you are");
  run("icacls.exe", [win32.normalize(folder), "/inheritance:r", "/grant:r", `*${me}:(OI)(CI)F`]);
}
