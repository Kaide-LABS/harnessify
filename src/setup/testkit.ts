// Shared by the tests of src/setup: a home of its own for each, the launchers of this checkout, and a really installed copy.
import { execSync, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { ROOT, tmp } from "../limit/testkit.ts";

export interface Home { readonly dir: string; readonly claude: string; readonly project: string; readonly env: NodeJS.ProcessEnv }
export interface Ran { readonly status: number | null; readonly stdout: string; readonly stderr: string }
type Name = "hfy" | "hfy-limit" | "adapt";
export interface Copy { readonly prefix: string; readonly root: string; run(h: Home, name: Name, ...args: string[]): Ran }

const INHERITED = /^(?:CLAUDECODE$|AI_AGENT$|CLAUDE_CODE_|CLAUDE_PROJECT_DIR$|HFY_|ADAPT_HOME$|NODE_TEST_CONTEXT$|npm_config_)/i;
const TIMEOUT = 120_000;

/** Nothing in it leads to the real home folder. */
export function home(): Home {
  const dir = tmp();
  const [mine, claude, project, config, state] = ["home", "claude", "project", "config", "state"].map((n) => {
    mkdirSync(join(dir, n));
    return join(dir, n);
  }) as [string, string, string, string, string];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !INHERITED.test(k)));
  return { dir, claude, project, env: { ...env, HOME: mine, USERPROFILE: mine, CLAUDE_CONFIG_DIR: claude, XDG_CONFIG_HOME: config, XDG_STATE_HOME: state } };
}

const ran = ({ status, stdout, stderr }: Ran): Ran => ({ status, stdout, stderr });
/** Runs a launcher of this checkout in h.project, with no terminal. */
export function launch(h: Home, name: Name, ...args: string[]): Ran {
  return ran(spawnSync(process.execPath, [join(ROOT, "bin", `${name}.mjs`), ...args], { cwd: h.project, env: h.env, encoding: "utf8", input: "", timeout: TIMEOUT }));
}

/** npm pack and npm install -g into a new temporary prefix. */
export function install(h: Home): Copy {
  const [prefix, cache, packed] = [join(tmp(), "my tools"), tmp(), tmp()]; // with a space, as in many homes on Windows
  mkdirSync(prefix);
  const npm = { npm_config_prefix: prefix, npm_config_cache: cache, npm_config_offline: "true" };
  const run = (command: string): void => void execSync(command, { cwd: h.dir, env: { ...h.env, ...npm }, stdio: "pipe", timeout: TIMEOUT });
  run(`npm pack "${ROOT.replace(/[\\/]$/, "")}" --pack-destination "${packed}"`);
  run(`npm install -g "${join(packed, readdirSync(packed).find((f) => f.endsWith(".tgz")) as string)}"`);
  const windows = process.platform === "win32";
  return {
    prefix,
    root: join(prefix, ...(windows ? [] : ["lib"]), "node_modules", "harnessify"),
    run(h, name, ...args) {
      const options = { cwd: h.project, env: { ...h.env, ...npm }, encoding: "utf8" as const, input: "", timeout: TIMEOUT };
      if (!windows) return ran(spawnSync(join(prefix, "bin", name), args, options));
      return ran(spawnSync([join(prefix, `${name}.cmd`), ...args].map((a) => `"${a}"`).join(" "), { ...options, shell: true }));
    },
  };
}

export const KEY = "a-key-of-the-host-long-enough";
/** Runs `work` in this process with the variables of this home, in its project. */
export async function inside<T>(h: Home, work: () => T | Promise<T>): Promise<T> {
  const names = ["HOME", "USERPROFILE", "CLAUDE_CONFIG_DIR", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "HFY_LIMIT", "HFY_LIMIT_HOST_KEY", "ADAPT_HOME", "CLAUDE_CODE_SESSION_ID"];
  const was = names.map((n) => process.env[n]);
  const set = (values: readonly (string | undefined)[]): void => names.forEach((n, i) => void (values[i] === undefined ? delete process.env[n] : (process.env[n] = values[i])));
  const cwd = process.cwd();
  set(names.map((n) => h.env[n]));
  process.chdir(h.project);
  try {
    return await work();
  } finally {
    process.chdir(cwd);
    set(was);
  }
}
/** Every file, link and folder of the home, with what it holds and, if asked, when it was written. */
export function everything(h: Home, times = false): Map<string, string> {
  return new Map(
    readdirSync(h.dir, { recursive: true, withFileTypes: true }).map((e) => {
      const path = join(e.parentPath, e.name);
      return [path, `${e.isFile() ? readFileSync(path, "latin1") : ""}${times ? statSync(path).mtimeMs : ""}`];
    }),
  );
}
/** Does the plan that `work` printed name each path that changed, and does each named path change? Records folders cover what lies in them. */
export async function matches(h: Home, work: () => Promise<readonly string[]>): Promise<void> {
  const before = everything(h);
  const out = await work();
  const after = everything(h);
  const named = out.flatMap((l) => /^(?:make|change|delete): (.*)$/.exec(l)?.[1] ?? []);
  const pattern = (p: string): boolean => p.endsWith("<date-time>");
  const covers = (n: string, p: string): boolean => (pattern(n) ? p.startsWith(n.slice(0, -"<date-time>".length)) : n === p);
  const folders = named.filter((n) => existsSync(n) && statSync(n).isDirectory());
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p));
  assert.deepEqual(changed.filter((p) => !named.some((n) => covers(n, p)) && !folders.some((f) => p.startsWith(f + sep))), []);
  assert.deepEqual(named.filter((n) => !changed.some((p) => covers(n, p)) && !folders.includes(n)), []);
}
