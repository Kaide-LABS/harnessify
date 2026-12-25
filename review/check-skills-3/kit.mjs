// Shared by the review scripts. ADAPT = folder src/adapt of a checkout of the reviewed branch. Nothing scanned is ever started.
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
export const ADAPT = resolve(process.env.ADAPT ?? "src/adapt");
const made = [];
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
export const temp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), "rv-"))); made.push(d); return d; };
export const put = (root, files) => { for (const [p, v] of Object.entries(files)) { const to = join(root, ...p.split("/")); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, typeof v === "object" && !Buffer.isBuffer(v) ? JSON.stringify(v, null, 1) : v); } return root; };
export const world = () => { const r = temp(); for (const d of ["home/.claude", "project/.git", "managed"]) mkdirSync(join(r, d), { recursive: true }); return { r, home: join(r, "home"), project: join(r, "project"), managed: join(r, "managed") }; };
/** The real command, as a person runs it, in a throw-away home. */
export const cli = (w, args = [], o = {}) => spawnSync(process.execPath, ["--no-warnings", join(ADAPT, "cli.ts"), "check-skills", ...(args.includes("--project") ? [] : ["--project", w.project]), ...args], { encoding: "utf8", timeout: o.timeout ?? 60000, killSignal: "SIGKILL", env: { HOME: w.home, PATH: o.path ?? "/usr/bin:/bin", TMPDIR: tmpdir(), ...o.env }, maxBuffer: 1 << 28 });
/** The same as a function, so that the organisation's folder can be a throw-away one too. */
const { takeLook } = await import(join(ADAPT, "look.ts"));
const { prepare } = await import(join(ADAPT, "scanner.ts"));
export const NONE = { missing: "the scanner is not installed on this computer" };
export const real = process.env.SKILLSPECTOR ? await prepare("/nonexistent", { file: process.env.SKILLSPECTOR, args: [] }) : NONE;
export const look = (w, o = {}) => takeLook({ places: { project: w.project, home: w.home, managed: w.managed, env: o.env ?? {} }, record: join(w.r, "rec.json"), scanner: o.scanner ?? NONE, ...o.more });
