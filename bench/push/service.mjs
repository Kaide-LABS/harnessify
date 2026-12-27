// A made-up model service on this computer, for trying the runner with the real Claude Code program: nothing is asked and nothing is paid.
//   node bench/push/service.mjs LOG &      prints its address; one line for each request goes to LOG
//   PUSH_CLAUDE=$(command -v claude) PUSH_SERVICE=<address> node bench/push/push.mjs p1 --hfy DIR --work DIR
// It reckons four signs as a token, answers "ready", and in a job makes one search and one call of the shell first.
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";

const [log] = process.argv.slice(2);
const hash = (v) => createHash("sha256").update(JSON.stringify(v ?? null)).digest("hex").slice(0, 8), size = (v) => Math.round(JSON.stringify(v ?? null).length / 4);
const server = createServer((q, a) => {
  let body = "";
  q.on("data", (b) => (body += b));
  q.on("end", () => {
    if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
    const r = JSON.parse(body), cheap = /haiku/.test(r.model), turns = r.messages.filter((m) => m.role === "assistant").length, names = (r.tools ?? []).map((t) => t.name);
    if (log) appendFileSync(log, `${JSON.stringify({ model: r.model, turns, tools: size(r.tools), system: size(r.system), messages: size(r.messages), toolsHash: hash(r.tools), systemHash: hash(r.system), effort: r.output_config?.effort, ttl: JSON.stringify(r.system ?? "").match(/"ttl":"(\w+)"/)?.[1] ?? "5m", names })}\n`);
    const find = names.find((n) => n.endsWith("__find")), job = !JSON.stringify(r.messages).includes("the one word: ready");
    const steps = [...(find ? [{ type: "tool_use", name: find, input: { question: "where is a new option of this program declared and read" } }] : []), { type: "tool_use", name: "Bash", input: { command: "git status --short | head -3; ls" } }];
    const last = JSON.stringify(r.messages.at(-1)), piece = /piece (\d+): [^\\]*\\n(\d+)\|/.exec(last);
    const block = cheap ? { type: "text", text: piece ? JSON.stringify({ parts: [{ part: "it", picks: [{ piece: Number(piece[1]), from: Number(piece[2]), to: Number(piece[2]) + 5, anchor: "" }] }], picks: [{ piece: Number(piece[1]), from: Number(piece[2]), to: Number(piece[2]) + 5, anchor: "" }], none: false }) : '{"names": [], "words": ["option"]}' } : (job && steps[turns]) || { type: "text", text: "ready" };
    const text = block.type === "text", id = Math.random().toString(36).slice(2), all = size(r.tools) + size(r.system) + size(r.messages);
    const usage = { input_tokens: 4, cache_creation_input_tokens: turns === 0 ? all : 1500, cache_read_input_tokens: turns === 0 ? 0 : all, output_tokens: 40 };
    const send = (type, more) => void a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
    a.writeHead(200, { "content-type": "text/event-stream" });
    send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: r.model, content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } });
    send("content_block_start", { index: 0, content_block: text ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}`, name: block.name, input: {} } });
    send("content_block_delta", { index: 0, delta: text ? { type: "text_delta", text: block.text } : { type: "input_json_delta", partial_json: JSON.stringify(block.input) } });
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: text ? "end_turn" : "tool_use", stop_sequence: null }, usage });
    send("message_stop", {});
    a.end();
  });
});
server.listen(0, "127.0.0.1", () => console.log(`http://127.0.0.1:${server.address().port}`));
