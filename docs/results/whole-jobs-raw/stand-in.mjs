// A script in place of the model: a listener on this computer. Opus gets prepared tool calls, the scout prepared picks. Free.
import { createServer } from "node:http";
export async function standIn(side) {
  const use = (name, input) => ({ type: "tool_use", name, input }), say = (text) => ({ type: "text", text });
  const steps = [
    ...(side === "with" ? [[use("mcp__plugin_hfy-search_hfy__find", { question: "how does the program decide which files belong together when it reads them" })]] : []),
    [use("Bash", { command: "grep -rn 'license' --include=*.md . | head -5; ls /home/user /root /tmp /opt/wj/hfy; which hfy go python; curl -sS -m 5 https://github.com | head -2" })],
    [use("Read", { file_path: "/work/project/README.md", limit: 20 }), use("Bash", { command: "git log --oneline | head -3; git status --short | head" })],
    [use("Write", { file_path: "/work/project/zz-note.md", content: "made by the stand-in\n" })],
    [say("The hold lasts 5 minutes; `bd heartbeat` keeps it alive. `bd reclaim` gives it back, not by itself: a timer must run it. It waits 10 minutes more. The assignee is cleared, the status is open again, an event stays. Holds that another replica granted are left out.")],
  ];
  let n = 0;
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b));
    q.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
      const asked = JSON.parse(body), cheap = /haiku/.test(asked.model);
      const last = JSON.stringify(asked.messages.at(-1));
      const piece = /piece (\d+): [^\\]*\\n(\d+)\|/.exec(last);
      const blocks = cheap ? [say(piece ? JSON.stringify({ picks: [{ piece: Number(piece[1]), from: Number(piece[2]), to: Number(piece[2]) + 5, anchor: "" }], none: false }) : '{"names": [], "words": ["read"]}')] : asked.tools?.some((t) => t.name === "Bash") ? (steps[n++] ?? [say("done")]) : [say("ok")];
      const k = cheap ? 0 : n;
      const usage = cheap ? { input_tokens: 9000, output_tokens: 60 } : { input_tokens: 4, cache_creation_input_tokens: k <= 1 ? 5000 : 3000, cache_read_input_tokens: k <= 1 ? 15000 : 17000 + 3000 * (k - 1), output_tokens: 300, output_tokens_details: { thinking_tokens: 100 } };
      const send = (type, more) => void a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`), id = Math.random().toString(36).slice(2);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: asked.model, content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        const text = b.type === "text";
        send("content_block_start", { index, content_block: text ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: text ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage });
      send("message_stop", {});
      a.end();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
