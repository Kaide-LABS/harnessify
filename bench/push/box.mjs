// One run of Claude Code in a box of its own: a folder with a copy of the project and an empty home. The program is started free of the runner, and writes into files:
// if the runner is stopped or dies, the run goes on by itself, and the next start of the runner takes over what it said. So nothing is paid twice.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { records } from "./read.mjs";

export const MODEL = "claude-opus-5-6";
/** P1 only asks how large the start is. Claude Code 2.1.358 sends the same descriptions of tools to both models, byte for byte (seen with service.mjs), and this one costs half. */
export const START_MODEL = "claude-sonnet-5-6";
const SECONDS = 1500; // the longest a run may take
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
const json = (l) => { try { return JSON.parse(l); } catch { return null; } };

/** `claude` and `hfy` as the runs see them. This `claude` keeps every answer of the real one, those of the search's cheap helper too, and is then replaced by it: signals and codes are the real ones. */
export function tools(dir, hfy, claude) {
  mkdirSync(dir, { recursive: true });
  const put = (name, text) => { writeFileSync(join(dir, name), text); chmodSync(join(dir, name), 0o755); };
  put("claude", `#!/bin/bash\nif [ -n "$PUSH_RAW" ] && [ "$1" != "--version" ]; then\n  n="$PUSH_RAW/$(date +%s%N)-$$"\n  printf '%s\\n' "$@" >"$n.args"\n  exec > >(exec tee "$n.out")\nfi\nexec "${claude}" "$@"\n`);
  put("hfy", `#!/bin/sh\nexec "${process.execPath}" "${join(hfy, "bin/hfy.mjs")}" "$@"\n`);
  return dir;
}

/** The person's own sign-in, for the empty homes. Only the short-lived key is passed on, in the environment of the run; it is written nowhere, and the sign-in itself is not touched. */
export function signIn(env = process.env, now = Date.now()) {
  for (const k of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"]) if (env[k]) return { [k]: env[k] };
  const o = json(read(join(env.CLAUDE_CONFIG_DIR || join(env.HOME || homedir(), ".claude"), ".credentials.json")))?.claudeAiOauth;
  if (!o?.accessToken) throw new Error("no sign-in of Claude Code was found. Start `claude` once and sign in, or set CLAUDE_CODE_OAUTH_TOKEN (`claude setup-token` makes one)");
  if (!(o.expiresAt > now + 30 * 60_000)) throw new Error("the sign-in of Claude Code is about to be renewed. Start `claude`, send it one short message, leave it, and start this command again; it goes on where it stopped");
  return { CLAUDE_CODE_OAUTH_TOKEN: o.accessToken };
}

const KEEP = /^(LANG|LC_.*|TZ|TMPDIR|HTTPS?_PROXY|NO_PROXY|https?_proxy|no_proxy|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE)$/;
/** The environment of a run, built from nothing: no setting of the person, no trace of another run. */
export function envOf(box, bin, more) {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => KEEP.test(k))),
    PATH: `${bin}:${process.env.PATH}`, HOME: join(box, "home"), USER: "dev", SHELL: "/bin/bash", TERM: "xterm", PUSH_RAW: join(box, "raw"),
    GIT_AUTHOR_NAME: "dev", GIT_AUTHOR_EMAIL: "dev@example.invalid", GIT_COMMITTER_NAME: "dev", GIT_COMMITTER_EMAIL: "dev@example.invalid", PYTHONDONTWRITEBYTECODE: "1",
    DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", FORCE_PROMPT_CACHING_5M: "1", ...more,
  };
}

/** A new box. `base`: the folder that is copied as the project. */
export function newBox(dir, name, base) {
  mkdirSync(dir, { recursive: true });
  const box = mkdtempSync(join(dir, `${name}-`));
  for (const d of ["home", "raw"]) mkdirSync(join(box, d));
  const cp = spawnSync("cp", ["-a", base, join(box, "project")], { encoding: "utf8" });
  if (cp.status !== 0) throw new Error(`the project could not be copied: ${cp.stderr}`);
  // the person has said once that the folder can be trusted, as in every ordinary use
  writeFileSync(join(box, "home/.claude.json"), JSON.stringify({ hasCompletedOnboarding: true, theme: "dark", projects: { [join(box, "project")]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } } }));
  return box;
}

/** Free steps before the clock starts, such as `hfy on search`. They never reach a model: no sign-in is given to them. */
export function setUp(box, env, steps) {
  for (const args of steps) {
    const r = spawnSync(args[0], args.slice(1), { cwd: join(box, "project"), env, encoding: "utf8", timeout: 300_000, input: "" });
    writeFileSync(join(box, "setup.txt"), `$ ${args.join(" ")}\n${r.stdout}${r.stderr}`, { flag: "a" });
    if (r.status !== 0) throw new Error(`\`${args.join(" ")}\` failed (${r.status}): ${(r.stderr || r.stdout || String(r.error)).trim().slice(-400)}`);
  }
}

/** Starts it and does not wait. */
export function start(box, env, command, request) {
  writeFileSync(join(box, "request.md"), request);
  const script = 'cd "$0" && echo $$ >pid && date +%s%3N >began && (cd project && timeout -k 20 "$@" <../request.md >../out.txt 2>../err.txt; echo "$? $(date +%s%3N)" >../ended.new) ; mv ended.new ended';
  const null_ = openSync("/dev/null", "r+");
  spawn("sh", ["-c", script, box, String(SECONDS), ...command], { env, detached: true, stdio: [null_, null_, null_] }).unref();
  closeSync(null_);
}
export const hasBegun = (box) => existsSync(join(box, "began"));
export const hasEnded = (box) => existsSync(join(box, "ended"));
/** Is the program of this box still there? Asked by its number and its folder, so that a number that was given to another program does not count. */
export function lives(box) {
  const pid = read(join(box, "pid")).trim();
  return pid !== "" && read(`/proc/${pid}/cmdline`).includes(box);
}
/** Until it has ended by itself or is gone. */
export async function ended(box, every = 200) {
  const from = Date.now();
  while (!hasEnded(box)) {
    if (!lives(box) && (hasBegun(box) || Date.now() - from > 10_000)) { await sleep(300); return hasEnded(box); }
    await sleep(every);
  }
  return true;
}

const LIMIT_WORDS = /hit your [^.\n]{0,40}limit|usage limit|limit reached|out of [^.\n]{0,20}usage|rate.?limit/i;
/** What a run said and cost, from the kept answers and Claude Code's own records. */
export function outcome(box) {
  const calls = readdirSync(join(box, "raw")).filter((f) => f.endsWith(".out")).sort().map((f) => {
    const args = read(join(box, "raw", f.replace(/out$/, "args"))).split("\n");
    const lines = read(join(box, "raw", f)).split("\n").map(json).filter((l) => l !== null);
    return { asks: args.includes("-p"), scout: args.some((a, i) => /haiku/.test(a) && /model/.test(args[i - 1] ?? a)), result: lines.findLast((l) => l.type === "result") ?? null, lines };
  });
  const main = calls.filter((c) => c.asks && !c.scout);
  // a conversation that is continued (`--check`) is counted from its beginning by Claude Code: the last figure holds both parts
  const said = main.map((c) => c.result?.total_cost_usd).filter((n) => typeof n === "number");
  const r = records(box, said.length ? { total_cost_usd: Math.max(...said) } : undefined);
  const failedText = calls.map((c) => (c.result?.is_error ? `${c.result.result ?? ""} ${(c.result.errors ?? []).join(" ")}` : "")).join("\n") + synthetic(box);
  const [code, at] = read(join(box, "ended")).trim().split(" ").map(Number);
  return {
    ...r, calls: r.calls, answers: main.length,
    // the last answer has no figure (it was ended by force): the records at list price
    claude: said.length === main.length && said.length > 0 ? Math.max(...said) : r.requests > 0 ? Math.max(r.listed, ...said) : null,
    cut: LIMIT_WORDS.test(failedText) ? "the usage limit of the service" : Number.isNaN(code) || code === undefined ? "it was broken off from outside" : null,
    code, seconds: at ? (at - Number(read(join(box, "began")))) / 1000 : null, end: main.at(-1)?.result?.subtype ?? "none", last: main.at(-1)?.result?.result ?? "",
  };
}
/** Words that Claude Code itself puts in place of an answer of the model. */
function synthetic(box) {
  const dir = join(box, "home/.claude/projects");
  if (!existsSync(dir)) return "";
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")).flatMap((f) => read(join(dir, f)).split("\n").map(json))
    .filter((l) => l?.type === "assistant" && l.message?.model === "<synthetic>").map((l) => JSON.stringify(l.message.content)).join("\n");
}
