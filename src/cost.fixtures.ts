// Made-up session records, for the tests only. Nothing here comes from a real session.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type Usage = { in?: number; read?: number; w5?: number; w1?: number; out?: number };
export const T0 = Date.parse("2026-01-01T00:00:00Z");
export const at = (seconds: number) => new Date(T0 + seconds * 1000).toISOString();

export function answer(id: string, seconds: number, usage: Usage, content: unknown[] = [], model = "claude-opus-5-6", extra = {}) {
  return {
    type: "assistant", timestamp: at(seconds), sessionId: "s1", ...extra,
    message: {
      id, model, content,
      usage: {
        input_tokens: usage.in ?? 0, cache_read_input_tokens: usage.read ?? 0, output_tokens: usage.out ?? 0,
        cache_creation_input_tokens: (usage.w5 ?? 0) + (usage.w1 ?? 0),
        cache_creation: { ephemeral_5m_input_tokens: usage.w5 ?? 0, ephemeral_1h_input_tokens: usage.w1 ?? 0 },
      },
    },
  };
}
export const said = (seconds: number, text: string, extra = {}) =>
  ({ type: "user", timestamp: at(seconds), sessionId: "s1", ...extra, message: { role: "user", content: text } });
export const result = (seconds: number, id: string, text: string, extra = {}) =>
  ({ type: "user", timestamp: at(seconds), sessionId: "s1", ...extra, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: text }] } });
export const call = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });

export function write(root: string, rel: string, records: unknown[], end = "\n") {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), records.map((r) => (typeof r === "string" ? r : JSON.stringify(r)) + end).join(""));
}

/** Only the header of each picture, then a long run of nothing: the length must not matter. */
export function picture(form: "png" | "gif" | "jpeg" | "webp", width: number, height: number, padding = 300_000) {
  const head = Buffer.alloc(40);
  if (form === "png") {
    head.write("\x89PNG\r\n\x1a\n", 0, "latin1");
    head.writeUInt32BE(width, 16);
    head.writeUInt32BE(height, 20);
  } else if (form === "gif") {
    head.write("GIF89a");
    head.writeUInt16LE(width, 6);
    head.writeUInt16LE(height, 8);
  } else if (form === "webp") {
    head.write("RIFF");
    head.write("WEBPVP8X", 8);
    head.writeUIntLE(Math.max(0, width - 1), 24, 3);
    head.writeUIntLE(Math.max(0, height - 1), 27, 3);
  } else {
    head.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8]);
    head.writeUInt16BE(height, 13);
    head.writeUInt16BE(width, 15);
  }
  return Buffer.concat([head, Buffer.alloc(padding)]).toString("base64");
}

/** Many made-up sessions with every kind of thing in them. The same seed gives the same records. */
export function madeUp(root: string, seed: number, marker = "") {
  let state = seed;
  const rnd = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const below = (n: number) => Math.floor(rnd() * n);
  const pick = <T>(list: T[]) => list[below(list.length)] as T;
  const models = ["claude-opus-5-6", "claude-opus-5-6", "claude-opus-5-6", "claude-sonnet-5-6", "claude-fable-5-2", "claude-opus-5-6[1m]", "claude-haiku-5-5", "claude-opus-3-1", `gateway-${marker}`];
  const word = () => `${marker}w${below(30)}`;
  let ids = 0;

  const pages = (n: number) => Buffer.from(`%PDF ${"/Type /Page ".repeat(n)} /Type /Pages`).toString("base64");
  const blob = (): unknown => {
    const source = (media: string, data: string) => ({ type: "base64", media_type: media, data });
    const size = () => [pick([1, 27, 200, 1092, 3000, 9000, 0]), pick([1, 28, 500, 1092, 2576, 7000])] as const;
    const shot = () => picture(pick(["png", "gif", "jpeg", "webp"] as const), ...size(), below(3000));
    return pick<unknown>([
      { type: "image", source: source("image/png", shot()) },
      { type: "image", source: source("image/png", "Q".repeat(below(5000))) },
      { type: "image", source: { type: "url", url: word() } },
      { type: "image", mimeType: "image/jpeg", data: shot() },
      { type: "document", source: source("application/pdf", pages(below(4))) },
      { type: "document", source: { type: "text", data: word().repeat(below(900)) } },
      { type: "document", source: { type: "content", content: [{ type: "text", text: word() }] } },
      { type: "resource", resource: { mimeType: pick(["application/pdf", "Image/GIF", "application/zip"]), blob: pick([pages(2), shot()]) } },
      { type: "audio", mimeType: "audio/wav", data: shot() },
      { type: "resource", resource: { uri: word(), blob: shot() } },
      { media_type: null, data: shot() },
      { type: "base64", media_type: "image/webp", data: shot() },
      [word(), { n: 3, deep: [word().repeat(40)] }, null],
    ]);
  };
  const toolFor = (kind: string, id: string) => {
    if (kind === "look") return pick([call(id, "Read", { file_path: `/${word()}/${word()}.ts`, limit: 10 }), call(id, "Grep", { pattern: word() }), call(id, "Bash", { command: `ls ${word()} | grep ${word()}` }), call(id, "Read", { file_path: "/same.ts" })]);
    if (kind === "run") return pick([call(id, "Bash", { command: `npm test -- ${word()}` }), call(id, "Bash", { command: `echo ${word()} > ${word()}` }), call(id, "PowerShell", { command: "git commit -m done" })]);
    if (kind === "edit") return pick([call(id, "Edit", { file_path: word(), old_string: word().repeat(below(50)), new_string: word().repeat(below(900)) }), call(id, "Write", { file_path: word(), content: word().repeat(below(2000)) }), call(id, "MultiEdit", { file_path: word(), edits: [{ old_string: word(), new_string: word().repeat(below(90)) }] })]);
    return call(id, `mcp__${word()}__do`, { thing: [word(), { more: word() }] });
  };

  const conversation = (session: string, sub: boolean, start: number, length: number) => {
    const out: unknown[] = [];
    let time = start;
    let size = 0;
    let model = pick(models);
    const bom = rnd() < 0.2 ? "\uFEFF" : "";
    const extra = sub ? { isSidechain: true, agentId: session, sessionId: session.split(":")[0] } : { sessionId: session };
    out.push(said(time, `please look at ${word()} ${rnd() < 0.3 ? "and the password" : ""}`, extra));
    for (let i = 0; i < length; i++) {
      time += pick([5, 30, 30, 90, 400, 2000, 4000, 9000, 30000, -20]);
      if (rnd() < 0.05) model = pick(models);
      const id = `msg_${seed}_${ids++}`;
      const kind = pick(["look", "look", "look", "run", "edit", "edit", "talk", "other"]);
      const tool = kind === "talk" ? null : toolFor(kind, `tool_${id}`);
      const added = pick([200, 900, 3000, 9000, 40000]);
      const short = size > 100000 && rnd() < 0.15;
      if (short) out.push({ type: "system", subtype: "compact_boundary", timestamp: at(time), ...extra });
      size = short ? 34000 + added : size === 0 ? 30000 + pick([0, 40000, 120000]) : size + added;
      const lostAll = rnd() < 0.12;
      const read = lostAll || i === 0 ? 0 : Math.max(0, size - added);
      const five = sub || rnd() < 0.1;
      const uncached = pick([0, 0, 3, 700]);
      const usage: Usage = { in: uncached, read, [five ? "w5" : "w1"]: Math.max(0, size - read - uncached), out: pick([80, 300, 1200, 5000]) };
      const blocks: unknown[] = [{ type: "thinking", thinking: word().repeat(below(20)) }, { type: "text", text: `${word()} `.repeat(below(60)) }];
      if (tool) blocks.push(tool);
      // one line for each block, all with the same message id; the first lines hold an early count
      blocks.forEach((b, n) => out.push(answer(id, time, n === blocks.length - 1 ? usage : { ...usage, out: 1 }, [b], model, extra)));
      if (tool) {
        const back = result(time, `tool_${id}`, `${word()}\n`.repeat(below(1500)), extra);
        if (rnd() < 0.3) (back.message.content[0] as { content: unknown }).content = [blob(), blob()];
        out.push(back);
        if (rnd() < 0.05) out.push(back); // the same result a second time
      }
      if (rnd() < 0.2) out.push(said(time + 1, pick([`now ${word()}`, `fix ${word()}.ts, ${word()}.ts, a.md and b.md`, "x".repeat(1300)]), extra));
    }
    if (bom !== "") out[0] = bom + JSON.stringify(out[0]);
    return out;
  };

  for (let p = 0; p < 3; p++) {
    const project = `${marker}project-${p}`;
    for (let s = 0; s < 4; s++) {
      const session = `${marker}sess-${seed}-${p}-${s}`;
      const start = p * 100000 + s * 1000000;
      const main = conversation(session, false, start, 3 + below(25));
      const crlf = s === 1 ? "\r\n" : "\n";
      write(root, `${project}/${session}.jsonl`, main, crlf);
      if (s % 2 === 0) write(root, `${project}/${session}/subagents/agent-${s}.jsonl`, conversation(`${session}:${s}`, true, start + 50, 2 + below(8)));
      // a resumed session: the old messages again, then new ones
      if (s === 2) write(root, `${project}/${marker}resumed-${p}.jsonl`, [...main, ...conversation(`${session}-r`, false, start + 900000, 4)]);
    }
  }
  write(root, `${marker}project-0/empty.jsonl`, []);
  write(root, `${marker}project-0/odd.jsonl`, [`{"type":"summary","summary":"${marker}","unknown":1}`, "", "   ", "{broken", "[1]", { type: "assistant", message: null }, { type: "new-thing", [marker || "x"]: marker }]);
}
