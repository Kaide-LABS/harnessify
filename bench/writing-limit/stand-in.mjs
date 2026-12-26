// A script in place of the model: a listener on this computer that answers Claude Code with prepared tool calls and made-up token counts. For the dry run; it costs nothing.
import { createServer } from "node:http";

/** `script(asked, n, headers)` gives the blocks of the n-th answer of the main conversation, and the usage. */
export async function standIn(script) {
  let n = 0;
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const asked = JSON.parse(body);
      const main = asked.tools?.some((t) => t.name === "Bash");
      const { blocks, usage } = main ? script(asked, n++, request.headers) : { blocks: [{ type: "text", text: "ok" }], usage: {} };
      const send = (type, more) => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      const id = `${n}_${Math.random().toString(36).slice(2)}`;
      const all = { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10, ...usage };
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: asked.model, content: [], stop_reason: null, stop_sequence: null, usage: { ...all, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        const text = b.type === "text";
        send("content_block_start", { index, content_block: text ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: text ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: all });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
