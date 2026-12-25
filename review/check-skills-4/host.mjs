// Starts Claude Code itself in an empty home without any sign-in. The model is a small listener on this computer that always answers "ok": nothing is paid and nobody is contacted.
import { createServer } from "node:http"; import { spawn } from "node:child_process"; import { existsSync, readFileSync, mkdirSync } from "node:fs"; import { join } from "node:path"; import { put, world } from "./kit.mjs";
/** x: { files(log, port), home?, args?, cwd?, sessions? }. Returns what fired (marks M1, M2, ...) and the first words of the answer. */
export async function host(x) {
  const w = world(), log = join(w.r, "fired.txt"), got = [];
  const s = createServer((q, r) => { q.resume(); q.on("end", () => { for (const m of q.url.matchAll(/M\d+/g)) got.push(m[0]);
    if (q.url.startsWith("/v1/messages") && !/count/.test(q.url)) { r.writeHead(200, { "content-type": "text/event-stream" }); const e = (t, d) => r.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`); e("message_start", { message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }); e("content_block_start", { index: 0, content_block: { type: "text", text: "" } }); e("content_block_delta", { index: 0, delta: { type: "text_delta", text: "ok" } }); e("content_block_stop", { index: 0 }); e("message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } }); e("message_stop", {}); r.end(); }
    else { r.writeHead(/M\d/.test(q.url) ? 200 : 404, { "content-type": "application/json" }); r.end("{}"); } }); });
  await new Promise((r) => s.listen(0, "127.0.0.1", r)); const port = s.address().port;
  const mark = (m) => `echo ${m} >> ${log}`;
  put(w.r, x.files(mark, `http://127.0.0.1:${port}`, w)); const cwd = join(w.project, x.cwd ?? ""); mkdirSync(cwd, { recursive: true });
  if (!existsSync(join(w.home, ".claude.json"))) put(w.home, { ".claude.json": {} });
  const st = JSON.parse(readFileSync(join(w.home, ".claude.json"), "utf8")); put(w.home, { ".claude.json": { hasCompletedOnboarding: true, ...st, projects: { ...st.projects, ...Object.fromEntries([w.project, cwd].map((p) => [p, { hasTrustDialogAccepted: true, ...(st.projects?.[p] ?? {}) }])) } } });
  await x.before?.(w);
  let out = ""; const first = {};
  for (let i = 0; i < (x.sessions ?? 1); i++) { const c = spawn(process.env.CLAUDE ?? "claude", ["-p", x.prompt ?? "hi", "--max-turns", "2", ...(x.args ?? [])], { cwd, env: { HOME: w.home, PATH: `${process.env.CLEANPATH ?? "/usr/local/bin:/usr/bin:/bin"}:${join(process.execPath, "..")}`, ANTHROPIC_API_KEY: "sk-none", ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", NO_PROXY: "127.0.0.1", ...x.env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
    for (const o of [c.stdout, c.stderr]) o.on("data", (b) => (out += b)); const t = setTimeout(() => { try { process.kill(-c.pid, "SIGKILL"); } catch {} }, x.limit ?? 25000); await new Promise((r) => c.on("exit", r)); clearTimeout(t); await new Promise((r) => setTimeout(r, 300)); }
  s.close(); s.closeAllConnections();
  const fired = new Set([...got, ...(existsSync(log) ? readFileSync(log, "utf8").match(/M\d+/g) ?? [] : [])]);
  return { w, fired: [...fired].sort((a, b) => a.slice(1) - b.slice(1)), out };
}
