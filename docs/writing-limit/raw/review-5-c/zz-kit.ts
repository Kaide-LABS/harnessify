// The hooks in Claude Code itself: SPEC.md 9.5, tried and not only read. The program is the real one, in an empty home and without a sign-in; the model is a listener on
// this computer that answers with prepared tool calls. HFY_CLAUDE names the program (`npm install @anthropic-ai/claude-code@2.1.358` in a folder of its own); without it nothing here runs.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { CLI, put, repo, tmp } from "./testkit.ts";

const CLAUDE = process.env.HFY_CLAUDE ?? "";


type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
export const say = (text: string): Block => ({ type: "text", text });
export const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });
export const bash = (command: string): Block => use("Bash", { command, description: "work" });
export const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
export const PLAN = (n: number): Block => bash(`hfy-limit plan --lines ${n / 10} --kind feature`);

/** What the model was sent. */
interface Asked { readonly messages: { role: string; content: string | { type: string; text?: string; content?: unknown; is_error?: boolean }[] }[]; readonly tools?: unknown[]; readonly model: string }
export const textOf = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map((v) => textOf(v.text ?? v.content)).join("\n") : "");

interface Desk { readonly dir: string; readonly home: string; readonly env: NodeJS.ProcessEnv; hfy(...args: string[]): { status: number | null; stdout: string; stderr: string }; ledger(): any[] }
/** `theirs` is what the person has set in Claude Code. */
export function desk(settings: object = {}, dir = repo({ "a.ts": "let a = 1;\n" }), theirs: object = {}, home = tmp(), cli = CLI): Desk {
  put(home, { ".config/hfy-limit/config.json": JSON.stringify(settings), ".claude/settings.json": JSON.stringify(theirs) });
  // No sign-in, nothing of the person's, and no way out: whatever does not go to this computer meets a closed door.
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = {
    ...Object.fromEntries(keep), HOME: home, USERPROFILE: home, APPDATA: join(home, "roaming"), LOCALAPPDATA: join(home, "local"),
    ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1",
  };
  const hfy = (...args: string[]) => spawnSync(process.execPath, ["--no-warnings", cli, ...args, "--repo", dir], { encoding: "utf8", env });
  assert.equal(hfy("on").status, 0);
  const records = join(home, ".local/state/hfy-limit");
  const ledger = (): any[] =>
    readdirSync(records).map((d) => join(records, d, "ledger.jsonl")).filter((f) => existsSync(f)).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
  return { dir, home, env, hfy, ledger };
}

/** One session. `script` holds what the model answers, turn by turn, for each conversation: the one that starts with the key. */
interface Session { readonly asked: Asked[]; readonly out: any[]; send(text: string): void; interrupt(): void; until(what: (line: any) => boolean): Promise<any>; end(): Promise<void>; /** Everything the model was shown so far. */ shown(): string; /** What the person was shown by a hook. */ notices(): string[] }
export async function session(d: Desk, script: Record<string, Block[][]>, ...args: string[]): Promise<Session> {
  const asked: Asked[] = [];
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const all = JSON.parse(body) as Asked;
      asked.push(all);
      const start = textOf(all.messages.find((m) => m.role === "user")?.content);
      const key = /create a detailed summary/i.test(textOf(all.messages.at(-1)?.content)) ? undefined : Object.keys(script).find((k) => start.includes(k));
      const blocks = (key === undefined ? undefined : script[key]?.shift()) ?? [say("done")];
      const send = (type: string, more: object): void => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      const id = `${asked.length}_${Math.random().toString(36).slice(2)}`;
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const env = { ...d.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const p = spawn(CLAUDE, ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--allowedTools", "Bash(node:*),Bash(sleep:*)", ...args], { cwd: d.dir, env });
  const out: any[] = [];
  const waiting: (() => void)[] = [];
  let rest = "";
  let errors = "";
  let ended = false;
  const wake = (): void => waiting.splice(0).forEach((w) => w());
  p.stdout.on("data", (b) => {
    const lines = (rest + b).split("\n");
    rest = lines.pop() as string;
    out.push(...lines.filter((l) => l !== "").map((l) => JSON.parse(l)));
    wake();
  });
  p.stderr.on("data", (b) => (errors += b));
  const closed = new Promise<void>((ok) => p.on("close", () => ((ended = true), server.close(), wake(), ok())));
  let seen = 0;
  const write = (line: object): void => void p.stdin.write(`${JSON.stringify(line)}\n`);
  return {
    asked, out,
    send: (text) => write({ type: "user", message: { role: "user", content: text } }),
    interrupt: () => write({ type: "control_request", request_id: "i", request: { subtype: "interrupt" } }),
    until: async (what) => {
      for (;;) {
        while (seen < out.length) if (what(out[seen++])) return out[seen - 1];
        assert.ok(!ended, `Claude Code ended: ${errors}`);
        await new Promise<void>((ok) => waiting.push(ok));
      }
    },
    end: () => (p.stdin.end(), closed),
    shown: () => asked.flatMap((a) => a.messages.map((m) => textOf(m.content))).join("\n"),
    notices: () => out.filter((l) => /hfy-limit/.test(String(l.content ?? ""))).map((l) => l.content),
  };
}
export const done = (line: any): boolean => line.type === "result";
/** A session of one prompt. */
export async function run(d: Desk, answers: Block[][], ...args: string[]): Promise<Session> {
  const s = await session(d, { GO: answers }, ...args);
  s.send("GO");
  await s.until(done);
  await s.end();
  return s;
}
export const file = (d: Desk, name: string, content: string): Block => use("Write", { file_path: join(d.dir, name), content });
export const last = (s: Session): string => s.notices().at(-1) ?? "";

