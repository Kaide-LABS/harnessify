// The one way git is started: by its full path, found once outside the project, and with a time limit. The project is untrusted. Left to itself the system may look in
// the working folder first (Windows) or in a folder that the project put on the PATH.

import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, realpathSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, resolve, sep } from "node:path";

export const within = (dir: string, path: string): boolean => path === dir || path.startsWith(dir.endsWith(sep) ? dir : dir + sep);

/** One form for a path of Windows, where the same folder can also be written "\\host\C$\..." or "\\?\C:\...". Another host's drive is taken for the own one: then a program is refused, not started. */
const plain = (path: string): string => (process.platform !== "win32" ? path : path.replace(/^\\\\[?.]\\(UNC\\)?/i, (_, unc) => (unc === undefined ? "" : "\\\\")).replace(/^\\\\[^\\]+\\([a-z])\$(?=\\|$)/i, "$1:").toLowerCase());
const programs = new Map<string, string>();
/** Where git is. A program that lies in the project around `dir` is never taken. Throws if there is no other. */
export function program(dir: string): string {
  const known = programs.get(dir);
  if (known !== undefined) return known;
  const own = realpathSync.native(dir); // compared with real paths below
  let top = own;
  while (!existsSync(join(top, ".git")) && dirname(top) !== top) top = dirname(top);
  if (dirname(top) === top) top = own; // no repository: the folder itself
  const inProject = (path: string): boolean => within(plain(top), plain(realpathSync.native(path)));
  for (const entry of (process.env.PATH ?? "").replaceAll('"', "").split(delimiter)) {
    const folder = resolve(dir, entry);
    const file = join(folder, process.platform === "win32" ? "git.exe" : "git");
    if (!isAbsolute(entry) || lstatSync(file, { throwIfNoEntry: false })?.isDirectory() !== false) continue;
    try {
      if (inProject(folder) || inProject(file)) continue;
    } catch {
      continue; // a link to nothing
    }
    // Git for Windows puts a small starter on the PATH. Stopping that would leave the git it started running, so the real one is started.
    const starter = process.platform === "win32" && /[\\/](cmd|bin)$/i.test(folder);
    const real = (starter ? readdirSync(dirname(folder)) : []).filter((d) => /(64|32)$/.test(d)).map((d) => join(dirname(folder), d, "bin", "git.exe")).find((f) => existsSync(f) && !inProject(f));
    programs.set(dir, real ?? file);
    return real ?? file;
  }
  throw new Error("git was not found on the PATH outside the measured project");
}

/** The longest one call of git may take. A pipe or an endless file in place of one of git's own files would hold it for ever. */
export const GIT_TIME = { ms: 60_000 };
/** Folders in which git did not finish in time: it is not asked there again, so that one question does not wait several times. */
const stuck = new Set<string>();

/** What git answers, asked in the project `dir` or in a folder `cwd` of it. `status` is null if there is no answer: git was not found, was stopped, or said more than fits. That never means "no". `warned`: it did not see everything. */
export function askGit(dir: string, args: readonly string[], cwd = dir): { status: number | null; out: string; warned: boolean } {
  const none = { status: null, out: "", warned: true };
  if (stuck.has(dir)) return none;
  let file: string;
  try {
    file = program(dir);
  } catch {
    return none;
  }
  // A monitor that the project names in its settings would be started too, and so would a program that fetches an object that is missing.
  const r = spawnSync(file, ["-c", "core.fsmonitor=false", ...args], { cwd, maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "pipe"], timeout: GIT_TIME.ms, killSignal: "SIGKILL", env: { ...process.env, LC_ALL: "C", GIT_ALLOW_PROTOCOL: "none" } });
  if ((r.error as { code?: string } | undefined)?.code === "ETIMEDOUT") stuck.add(dir);
  if (r.error !== undefined || r.status === null) return none;
  return { status: r.status, out: r.stdout.toString("utf8"), warned: /^(?:warning|error|fatal):/m.test(r.stderr.toString("utf8")) };
}
