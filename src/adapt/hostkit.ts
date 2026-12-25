// For the test that starts Claude Code ITSELF (host.test.ts): an empty home, no sign-in, and a listener on this computer that plays the model. host-test.sh puts all of it into a
// network of its own that has no way out, so no call can be paid or leave the machine. Every command that is started is ours and only writes its own mark into a file.

import { execFile, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { put, temp } from "./testkit.ts";

export interface Rooms {
  /** Holds all of it. */
  readonly root: string;
  readonly home: string;
  readonly project: string;
  /** Lies at the organisation's place while Claude Code runs. */
  readonly managed: string;
  readonly address: string;
}
export type Files = Record<string, unknown>;
export interface Way {
  /** What a person would call it. */
  readonly name: string;
  /** Paths begin with `home/`, `project/`, `managed/` or another folder beside them. `m`: the command that writes a mark. */
  readonly files: (m: (mark: string) => string, r: Rooms) => Files;
  /** Marks that have to fire, or the way has changed and this test no longer proves anything. */
  readonly fires: readonly string[];
  /** The files lie elsewhere: what the screen has to say before the first session, in place of the marks. */
  readonly before?: readonly RegExp[];
  /** false: also after the sessions the screen says no more than before. */
  readonly after?: false;
  /** Marks that do not stand in the text of the command, and what the screen shows in their place. */
  readonly shown?: Readonly<Record<string, RegExp>>;
  /** What the screen cannot know, with the words in which it says so. */
  readonly cannot?: RegExp;
  readonly prompt?: string;
  readonly args?: (r: Rooms) => readonly string[];
  readonly env?: (r: Rooms) => NodeJS.ProcessEnv;
  readonly sessions?: number;
  /** The ordinary window instead of `claude -p`: some ways exist only there. */
  readonly window?: true;
  /** Lets Claude Code do in the background what it does for a person: fetch lists of plug-ins. */
  readonly background?: true;
  readonly cwd?: string;
  readonly prepare?: (r: Rooms) => Promise<void>;
}
export interface Seen {
  readonly before: string;
  readonly fired: readonly string[];
  /** How often the listener was taken for the model. */
  readonly asked: number;
  readonly after: string;
  readonly said: string;
  readonly rooms: Rooms;
}

/** Never a blocking call here: the listener of every other way lives in the same process. */
export const run = promisify(execFile);
/** The longest time for one session. */
const LIMIT = 40_000;
const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
const claude = process.env.ADAPT_HOST_CLAUDE ?? "claude";
export const version = (): string => spawnSync(claude, ["--version"], { encoding: "utf8", timeout: 30_000 }).stdout?.trim() ?? "";
/** The organisation's place is the same for everybody, so it is laid over with a folder of our own, in a view of the disk that only this one process has. */
const overlaid = (r: Rooms, command: readonly string[]): readonly string[] => ["unshare", "-m", "sh", "-c", 'mount --bind "$0" /etc/claude-code && exec "$@"', r.managed, ...command];
const quote = (s: string): string => `'${s.replaceAll("'", "'\\''")}'`;

/** Our own command as a person starts it. */
export async function screen(r: Rooms, env: NodeJS.ProcessEnv, project: string): Promise<string> {
  const [program, ...rest] = overlaid(r, [process.execPath, "--no-warnings", CLI, "check-skills", "--project", project]) as [string, ...string[]];
  return (await run(program, rest, { timeout: 60_000, env: { HOME: r.home, PATH: "/usr/bin:/bin", ...env }, maxBuffer: 1 << 26 })).stdout;
}

/** The smallest answer the model could give: "ok". */
const EVENTS: readonly [string, object][] = [
  ["message_start", { message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }],
  ["content_block_start", { index: 0, content_block: { type: "text", text: "" } }], ["content_block_delta", { index: 0, delta: { type: "text_delta", text: "ok" } }], ["content_block_stop", { index: 0 }],
  ["message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } }], ["message_stop", {}],
];

/** Makes the rooms, looks at our screen, starts Claude Code, and looks at our screen again. */
export async function visit(way: Way): Promise<Seen> {
  const root = temp();
  const log = join(root, "fired.txt");
  const called = new Set<string>();
  let asked = 0;
  const server = createServer((q, a) => {
    q.resume();
    q.on("end", () => {
      const url = q.url ?? "";
      for (const m of url.matchAll(/\bM\d+\b/g)) called.add(m[0]);
      if (url.startsWith("/files/")) {
        const at = join(root, "files", decodeURIComponent(url.slice(7)));
        if (at.startsWith(join(root, "files")) && existsSync(at)) return void a.writeHead(200, { "content-type": "application/json" }).end(readFileSync(at));
      }
      if (!url.startsWith("/v1/messages") || url.includes("count")) return void a.writeHead(/\bM\d/.test(url) ? 200 : 404, { "content-type": "application/json" }).end("{}");
      asked++;
      a.writeHead(200, { "content-type": "text/event-stream" });
      for (const [type, rest] of EVENTS) a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...rest })}\n\n`);
      a.end();
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as { port: number }).port;
  const rooms: Rooms = { root, home: join(root, "home"), project: join(root, "project"), managed: join(root, "managed"), address: `http://127.0.0.1:${port}` };
  const cwd = join(rooms.project, way.cwd ?? "");
  for (const d of [join(rooms.home, ".claude"), join(rooms.project, ".git"), rooms.managed, cwd]) mkdirSync(d, { recursive: true });
  await run("git", ["init", "-q", rooms.project]);
  const files = way.files((m) => `echo ${m} >> ${log}`, rooms);
  const state = (files["home/.claude.json"] ?? {}) as { projects?: Record<string, object> };
  const trusted = { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true };
  // a person who has used Claude Code before, and has said yes to this folder
  files["home/.claude.json"] = { hasCompletedOnboarding: true, theme: "dark", customApiKeyResponses: { approved: ["sk-ant-none-0000000000".slice(-20)], rejected: [] }, ...state, projects: { ...state.projects, ...Object.fromEntries([rooms.project, cwd].map((p) => [p, { ...trusted, ...state.projects?.[p] }])) } };
  put(root, Object.fromEntries(Object.entries(files).map(([p, v]) => [p, typeof v === "string" ? v : JSON.stringify(v, null, 1)])));
  await way.prepare?.(rooms);

  const own = way.env?.(rooms) ?? {};
  const before = await screen(rooms, own, cwd);
  let said = "";
  const marks = (): string[] => [...new Set([...called, ...(existsSync(log) ? (readFileSync(log, "utf8").match(/\bM\d+\b/g) ?? []) : [])])].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const env = {
    HOME: rooms.home, PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin`, TERM: "xterm-256color", ANTHROPIC_API_KEY: "sk-ant-none-0000000000", ANTHROPIC_BASE_URL: rooms.address, NO_PROXY: "127.0.0.1", DISABLE_AUTOUPDATER: "1", DISABLE_TELEMETRY: "1", DISABLE_ERROR_REPORTING: "1",
    ...(way.background === true ? {} : { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }), ...own,
  };
  const extra = way.args?.(rooms) ?? [];
  for (let i = 0; i < (way.sessions ?? 1); i++) {
    const inner = way.window === true ? ["script", "-qfc", `stty cols 160 rows 50; exec ${[claude, ...extra].map(quote).join(" ")}`, "/dev/null"] : [claude, "-p", way.prompt ?? "hi", "--max-turns", "2", ...extra];
    const [program, ...rest] = overlaid(rooms, inner) as [string, ...string[]];
    const c = spawn(program, rest, { cwd, env, stdio: [way.window === true ? "pipe" : "ignore", "pipe", "pipe"], detached: true });
    for (const s of [c.stdout, c.stderr]) s?.on("data", (b: Buffer) => (said += b.toString("utf8")));
    const end = (): void => {
      try {
        process.kill(-(c.pid as number), "SIGKILL");
      } catch {
        /* it is gone */
      }
    };
    const began = Date.now();
    const askedBefore = asked;
    let over = false;
    c.on("exit", () => (over = true));
    let typed = 0;
    let sent = 0;
    let quiet = { length: 0, since: began };
    for (let ready = 0; !over; ) {
      await new Promise((done) => setTimeout(done, 100));
      const now = Date.now();
      if (said.length !== quiet.length) quiet = { length: said.length, since: now };
      // the window is up when it has drawn itself and stands still; then the prompt is typed, and sent a little later
      if (way.window === true && typed === 0 && now - began > 3000 && (now - quiet.since > 1200 || now - began > 9000)) c.stdin?.write(way.prompt ?? "hi"), (typed = now);
      // a slow computer can lose the key: it is pressed again until the prompt has arrived
      else if (typed > 0 && now - Math.max(typed, sent) > (sent === 0 ? 1000 : 3000) && asked === askedBefore) c.stdin?.write("\r"), (sent = now);
      // everything expected has fired: a little longer for what is not expected. The window does not end by itself
      if (ready === 0 && way.window === true && (sent > 0 || asked !== askedBefore) && way.fires.length > 0 && way.fires.every((m) => marks().includes(m))) ready = now;
      if ((ready > 0 && now - ready > 2500) || now - began > LIMIT) end();
    }
    end();
    await new Promise((done) => setTimeout(done, 200));
  }
  server.closeAllConnections();
  server.close();
  return { before, fired: marks(), asked, after: await screen(rooms, own, cwd), said, rooms };
}
