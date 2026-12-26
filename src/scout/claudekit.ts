// Claude Code itself in an empty home, without a sign-in and without a way out; the model is a listener on this computer that answers with prepared tool calls.
// HFY_CLAUDE names the program; without it nothing that uses this runs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Ran, desk } from "./testkit.ts";

export const CLAUDE = process.env.HFY_CLAUDE ?? "";
export const options = { skip: CLAUDE === "", timeout: 180_000 };

export type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
export const say = (text: string): Block => ({ type: "text", text });
export const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });
export const bash = (command: string): Block => use("Bash", { command, description: "work" });
export const textOf = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map((x) => textOf(x.text ?? x.content)).join("\n") : "");

/** One session of one prompt. `script` holds the answers for each conversation, by the word its first message holds. */
export async function session(d: ReturnType<typeof desk>, script: Record<string, Block[][]>, env: NodeJS.ProcessEnv = {}, allow: readonly string[] = ["--allowedTools", "Bash(echo:*)"]) {
  const asked: any[] = [];
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const all = JSON.parse(body);
      asked.push(all);
      const start = textOf(all.messages.find((m: any) => m.role === "user")?.content);
      const blocks = script[Object.keys(script).find((k) => start.includes(k)) ?? ""]?.shift() ?? [say("done")];
      const send = (type: string, more: object): void => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${asked.length}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${asked.length}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const keep = Object.entries(d.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|home|userprofile|xdg_state_home)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const all = { ...Object.fromEntries(keep), ...env, ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const ran = await new Promise<Ran>((done) => {
    const p = spawn(CLAUDE, ["-p", "GO", "--output-format", "json", ...allow], { cwd: d.dir, env: all, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (b) => (stdout += b));
    p.stderr.on("data", (b) => (stderr += b));
    p.on("close", (status) => done({ status, stdout, stderr }));
  });
  server.close();
  assert.equal(ran.status, 0, ran.stderr + ran.stdout);
  return { asked, shown: () => asked.flatMap((a) => a.messages.map((m: any) => textOf(m.content))).join("\n") };
}
