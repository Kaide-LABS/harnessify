import * as L from "./lib.mjs"; import { createServer } from "node:http"; import { join } from "node:path"; import { cpSync, existsSync, renameSync, writeFileSync } from "node:fs"; import { spawn } from "node:child_process";
const { desk, file, units, say, bash, PLAN, tmp, put } = L;
const script = (d) => ({ GO: [[PLAN(2000)], [file(d, "b.ts", units(1000))], [file(d, "c.ts", units(3000, "c"))], [say("ready")]] });
async function term(name, d, answers, seconds, prepare = () => {}) {
  const server = createServer((req, res) => { let b = ""; req.on("data", (x) => (b += x)); req.on("end", () => {
    if (!/^\/v1\/messages(\?|$)/.test(req.url)) return void res.writeHead(404).end("{}");
    const all = JSON.parse(b); const main = all.tools?.length > 3 && all.messages.some((m) => L.textOf(m.content).includes("GO")); const blocks = main ? (answers.shift() ?? [say("done")]) : [say("ok")];
    if (typeof blocks === "function") blocks();
    const send = (type, more) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`); res.writeHead(200, { "content-type": "text/event-stream" });
    send("message_start", { message: { id: `m${Math.random()}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
    blocks.forEach((x, index) => { send("content_block_start", { index, content_block: x.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${Math.random().toString(36).slice(2)}`, name: x.name, input: {} } }); send("content_block_delta", { index, delta: x.type === "text" ? { type: "text_delta", text: x.text } : { type: "input_json_delta", partial_json: JSON.stringify(x.input) } }); send("content_block_stop", { index }); });
    send("message_delta", { delta: { stop_reason: blocks.some((x) => x.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } }); send("message_stop", {}); res.end(); }); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  put(d.home, { ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, theme: "dark", customApiKeyResponses: { approved: ["none"], rejected: [] }, projects: { [d.dir]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } } }) });
  prepare();
  const p = spawn("python3", [join(import.meta.dirname, "e-term.py"), `http://127.0.0.1:${server.address().port}`, d.home, d.dir, String(seconds), "GO"]); let o = ""; p.stdout.on("data", (x) => (o += x)); p.stderr.on("data", (x) => (o += x));
  await new Promise((ok) => p.on("close", ok)); server.close(); return `${o}\nledger: ${JSON.stringify(d.ledger().map((l) => [l.counted, l.verdict, l.refusals]))}`;
}
const copy = () => { const c = tmp(); cpSync(join(L.ROOT, "src"), join(c, "src"), { recursive: true }); writeFileSync(join(c, "package.json"), '{"type":"module"}'); return c; };
await L.scenarios({
  async "terminal: plan, write, refusal, last line"() { const d = desk(); return term("a", d, script(d).GO, 9); },
  async "terminal: our repository was moved away before the session"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); return term("b", d, script(d).GO.slice(1), 9, () => renameSync(join(c, "src"), join(c, "m"))); },
}, 2);
