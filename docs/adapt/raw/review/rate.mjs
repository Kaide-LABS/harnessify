// How often does a run of Claude Code without a window lose its last events, and do they come back? The same scenario as claude.test.ts, repeated, with each hook's own times.
// ADAPT_CLAUDE=... node --no-warnings docs/adapt/raw/review/rate.mjs [times]     Stand-in model on this computer, empty home, every way out shut.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { Desk, put } from "../../../../src/adapt/collect/testkit.ts";
const CLAUDE = process.env.ADAPT_CLAUDE;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function model(answers) {
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b)).on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url)) return void a.writeHead(404).end("{}");
      const all = JSON.parse(body);
      const blocks = ((all.tools?.length ?? 0) > 3 ? answers.shift() : undefined) ?? [{ type: "text", text: "done" }];
      const id = Math.random().toString(36).slice(2);
      const send = (type, more) => a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        const tool = b.type === "tool_use";
        send("content_block_start", { index, content_block: tool ? { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } : { type: "text", text: "" } });
        send("content_block_delta", { index, delta: tool ? { type: "input_json_delta", partial_json: JSON.stringify(b.input) } : { type: "text_delta", text: b.text } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      a.end();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { port: server.address().port, close: () => (server.closeAllConnections(), server.close()) };
}
async function once() {
  const d = new Desk({ "a.ts": "alpha line\n" });
  for (const s of ["hooks", "git"]) d.ok("on", s);
  // our own copy of the hook is told to write down when it began, what it could read and when it ended
  const log = join(d.home, "trace.txt");
  const src = readFileSync(d.hookFile(), "utf8");
  const traced = src
    .replace("async function work", `import { appendFileSync as T } from "node:fs";\nlet NAME = "?", FILE = "", GOT = "no lock";\nconst SIZE = () => { try { return statSync(FILE).size; } catch { return -1; } };\nconst t = (what) => T(${JSON.stringify(log)}, JSON.stringify({ at: Date.now(), pid: process.pid, name: NAME, what, size: SIZE() }) + "\\n");\nt("start");\nprocess.on("exit", () => t("exit " + GOT));\nasync function work`)
    .replace("const id = ((c)", `NAME = e.hook_event_name; FILE = e.transcript_path ?? ""; t("input");\n  const id = ((c)`)
    .replace("store.alone(id, 1000, () => {", `store.alone(id, 1000, () => {\n      GOT = "read"; t("lock");`);
  if (traced === src) throw new Error("the hook looks different");
  writeFileSync(d.hookFile(), traced);
  const m = await model([[{ type: "tool_use", name: "Write", input: { file_path: join(d.project, "b.ts"), content: "one line\n" } }], [{ type: "text", text: "ready" }]]);
  const key = "sk-ant-none-0000000000";
  put(d.claude, { ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, theme: "dark", customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] }, projects: { [d.project]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } } }) });
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = { ...Object.fromEntries(keep), HOME: d.home, USERPROFILE: d.home, APPDATA: join(d.home, "roaming"), LOCALAPPDATA: join(d.home, "local"), CLAUDE_CONFIG_DIR: d.claude, ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: `http://127.0.0.1:${m.port}`, HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  const p = spawn(CLAUDE, ["-p", "write it", "--permission-mode", "acceptEdits"], { cwd: d.project, env, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", (b) => (said += b));
  const code = await new Promise((ok) => p.on("exit", ok));
  const end = Date.now();
  m.close();
  const kinds = () => [...new Set(d.events().map((r) => r.kind))].map((k) => k.split(".")[1]).sort().join("+");
  const raw = () => d.events().length;
  const r = { code, said: said.trim().slice(0, 60), atExit: kinds(), rawAtExit: raw() };
  await pause(3500);
  Object.assign(r, { after3s: kinds(), raw3s: raw(), status: /Last failure.*/.exec(d.ok("status"))?.[0] ?? "" });
  d.ok("count");
  Object.assign(r, { afterCount: kinds(), rawCount: raw(), authors: [...new Set(d.events().filter((e) => e.kind === "prompt.submitted").map((e) => e.author))].join() });
  r.trace = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((x) => `${x.at - end}ms ${x.name}#${x.pid % 1000} ${x.what} ${x.size}`) : [];
  const dir = join(d.claude, "projects");
  r.final = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".jsonl")).map((f) => statSync(join(dir, f)).size).join();
  return r;
}
const n = Number(process.argv[2] ?? 10);
const sum = {};
for (let i = 0; i < n; i++) {
  const r = await once().catch((e) => ({ atExit: `ERROR ${e.message.slice(0, 200)}`, trace: [] }));
  const line = `exit:[${r.atExit}] +3s:[${r.after3s}] count:[${r.afterCount}] by ${r.authors} code ${r.code} ${r.status}`;
  sum[line.replace(/\(.*|\d{4}-.*?UTC\)?/, "")] = (sum[line.replace(/\(.*|\d{4}-.*?UTC\)?/, "")] ?? 0) + 1;
  console.log(`${i + 1} ${line} lines ${r.rawAtExit}/${r.raw3s}/${r.rawCount} file ${r.final}`);
  if (i < 2 || !/replied\+submitted\+tool/.test(r.atExit)) r.trace.forEach((t) => console.log(`     ${t}`));
}
console.log("SUMMARY", process.platform);
for (const [k, v] of Object.entries(sum)) console.log(`  ${v}x ${k}`);
