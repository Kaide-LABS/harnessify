// Runs the real Claude Code 2.1.358 in an empty home, without a sign-in, against a listener on this computer that plays the model.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
export const CLI = join(ROOT, "src/limit/cli.ts");
export const HOOK = join(ROOT, "src/limit/hook.ts");
export const CLAUDE = process.env.HFY_CLAUDE ?? "claude";
export const KEY = "the-key-of-the-host";
const made = [];
process.on("exit", () => made.forEach((d) => { try { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch {} }));
export const tmp = () => { const d = realpathSync.native(mkdtempSync(join(tmpdir(), "hfy-r5b-"))); made.push(d); return d; };
export const put = (dir, files) => { for (const [p, t] of Object.entries(files)) { const f = join(dir, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); } };
export const git = (dir, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export const repo = (files = { "a.ts": "let a = 1;\n" }) => { const d = tmp(); git(d, "init", "-q", "-b", "main"); put(d, files); git(d, "add", "-A"); git(d, "commit", "-q", "-m", "c"); return d; };
export const units = (n, tag = "v") => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
export const say = (text) => ({ type: "text", text });
export const use = (name, input) => ({ type: "tool_use", name, input });
export const bash = (command, more = {}) => use("Bash", { command, description: "work", ...more });
export const PLAN = (n, kind = "feature") => bash(`hfy-limit plan --units ${n} --kind ${kind}`);
export const textOf = (v) => (typeof v === "string" ? v : Array.isArray(v) ? v.map((x) => textOf(x.text ?? x.content)).join("\n") : "");
export function desk({ settings = {}, dir = repo(), claude = {}, on = true, cli = CLI, home = tmp() } = {}) {
  put(home, { ".config/hfy-limit/config.json": JSON.stringify({ host_key: KEY, ...settings }) });
  if (Object.keys(claude).length) put(home, { ".claude/settings.json": JSON.stringify(claude) });
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = { ...Object.fromEntries(keep), HOME: home, USERPROFILE: home, APPDATA: join(home, "roaming"), LOCALAPPDATA: join(home, "local"), ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1" };
  const hfy = (args, at = dir, more = {}) => spawnSync(process.execPath, ["--no-warnings", cli, ...args], { cwd: at, encoding: "utf8", env: { ...env, HFY_LIMIT_HOST_KEY: KEY, ...more } });
  if (on) { const r = hfy(["on"]); if (r.status !== 0) throw new Error(r.stderr); }
  const records = join(home, ".local/state/hfy-limit");
  const each = (what) => (existsSync(records) ? readdirSync(records) : []).map((d) => join(records, d, what)).filter((f) => existsSync(f));
  return {
    dir, home, env, hfy, records,
    ledger: () => each("ledger.jsonl").flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l))),
    tasks: () => each("tasks").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(d, f), "utf8")))),
  };
}
/** script: { key: [ [blocks], ... ] }; a conversation belongs to the key its first user text holds. A block list may be a function run when it is asked for. */
export async function session(d, script, { args = [], cwd = d.dir, env = {}, mode = "acceptEdits", allowed = "Bash(node:*),Bash(sleep:*),Bash(mv:*),Bash(git:*)" } = {}) {
  const asked = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (b) => (body += b));
    req.on("end", async () => {
      if (!/^\/v1\/messages(\?|$)/.test(req.url ?? "")) return void res.writeHead(404).end("{}");
      const all = JSON.parse(body); asked.push(all);
      const start = textOf(all.messages.find((m) => m.role === "user")?.content);
      const key = /create a detailed summary/i.test(textOf(all.messages.at(-1)?.content)) ? undefined : Object.keys(script).find((k) => start.includes(k));
      let blocks = (key === undefined ? undefined : script[key]?.shift()) ?? [say("done")];
      if (typeof blocks === "function") blocks = await blocks(all);
      const send = (type, more) => void res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      const id = `${asked.length}_${Math.random().toString(36).slice(2)}`;
      res.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {}); res.end();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const p = spawn(CLAUDE, ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-hook-events", "--permission-mode", mode, ...(allowed ? ["--allowedTools", allowed] : []), ...args], { cwd, env: { ...d.env, ...env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` } });
  const out = []; const waiting = []; let rest = "", errors = "", ended = false, seen = 0;
  const wake = () => waiting.splice(0).forEach((w) => w());
  p.stdout.on("data", (b) => { const l = (rest + b).split("\n"); rest = l.pop(); out.push(...l.filter(Boolean).map((x) => ({ at: Date.now(), ...JSON.parse(x) }))); wake(); });
  p.stderr.on("data", (b) => (errors += b));
  const closed = new Promise((ok) => p.on("close", (code) => { ended = true; server.close(); server.closeAllConnections?.(); wake(); ok(code); }));
  const write = (l) => p.stdin.write(`${JSON.stringify(l)}\n`);
  return {
    asked, out, p, errors: () => errors,
    send: (text) => write({ type: "user", message: { role: "user", content: text } }),
    interrupt: () => write({ type: "control_request", request_id: `i${Math.random()}`, request: { subtype: "interrupt" } }),
    until: async (what) => { for (;;) { while (seen < out.length) if (what(out[seen++])) return out[seen - 1]; if (ended) throw new Error(`ended: ${errors}`); await new Promise((ok) => waiting.push(ok)); } },
    end: () => (p.stdin.end(), closed), closed,
    shown: () => asked.flatMap((a) => a.messages.map((m) => textOf(m.content))).join("\n"),
    /** Everything the last request of the main conversation held. */
    final: (key = "GO") => asked.filter((a) => a.messages.some((m) => textOf(m.content).includes(key))).at(-1)?.messages.map((m) => textOf(m.content)).join("\n") ?? "",
    hooks: () => out.filter((l) => l.subtype === "hook_response"),
    id: () => out.find((l) => l.session_id)?.session_id,
    /** Lines shown to the person by hooks. */
    notices: () => out.filter((l) => l.type === "system" && typeof l.content === "string").map((l) => l.content),
  };
}
export const done = (l) => l.type === "result";
export async function run(d, answers, opt = {}, prompts = ["GO"]) {
  const s = await session(d, { GO: answers, ...(opt.script ?? {}) }, opt);
  for (const p of prompts) { s.send(p); await s.until(done); }
  await s.end(); return s;
}
export const file = (d, name, content) => use("Write", { file_path: join(d.dir, name), content });
/** Runs scenarios side by side, `width` at once, and prints one block for each. */
export async function scenarios(all, width = 3) {
  const pick = process.argv[2]; const list = Object.entries(all).filter(([k]) => !pick || k.includes(pick));
  const next = async () => { for (let e; (e = list.shift()); ) { const from = Date.now(); let o; try { o = await Promise.race([e[1](), new Promise((_, no) => setTimeout(() => no(new Error("no end within 100 s")), 100000).unref())]); } catch (x) { o = `ERROR ${x.stack}`; } console.log(`### ${e[0]} (${((Date.now() - from) / 1000).toFixed(1)} s)\n${typeof o === "string" ? o : JSON.stringify(o, null, 1)}\n`); } };
  await Promise.all(Array.from({ length: width }, next));
  process.exit(0);
}

/** What each tool call of the main conversation gave back, in order. */
export const results = (s, key = "GO") => (s.asked.filter((a) => a.messages.some((m) => textOf(m.content).includes(key))).at(-1)?.messages ?? []).flatMap((m) => (Array.isArray(m.content) ? m.content.filter((b) => b.type === "tool_result").map((b) => textOf(b.content)) : []));
