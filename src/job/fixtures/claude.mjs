// A stand-in for Claude Code: notes how it was called, does what `plan.json` says for that call, and keeps a record as the real one does. A continued session is
// counted from its beginning (with `anew` only from its own start, as after another session in the same folder), and CLAUDE_CODE_EFFORT_LEVEL goes before --effort, both as seen with 2.1.358.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const base = process.env.FAKE_BASE;
const calls = join(base, "calls.jsonl");
const n = existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").length : 0;
appendFileSync(calls, `${JSON.stringify({ args, text: readFileSync(0, "utf8"), flag: process.env.NoDefaultCurrentDirectoryInExePath ?? null })}\n`);
const step = JSON.parse(readFileSync(join(base, "plan.json"), "utf8"))[n] ?? {};
for (const [file, text] of Object.entries(step.write ?? {})) writeFileSync(file, text);
if (step.hang) {
  writeFileSync(join(base, "hangs"), "");
  process.on("SIGINT", () => process.exit(1));
  setInterval(() => {}, 1000);
} else {
  const asked = args.lastIndexOf("--effort");
  const effort = process.env.CLAUDE_CODE_EFFORT_LEVEL || (asked < 0 ? "medium" : args[asked + 1]);
  const folder = join(process.env.CLAUDE_CONFIG_DIR, "projects/x");
  mkdirSync(folder, { recursive: true });
  const usage = { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 5000, ...step.usage };
  if (step.record !== false) appendFileSync(join(folder, "s.jsonl"), `${JSON.stringify({ type: "assistant", effort, version: "0", message: { id: `m${n}`, model: "m", usage } })}\n`);
  const times = step.anew ? 1 : n + 1;
  if (step.silent !== true) console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: `said ${n + 1}`, session_id: "s", total_cost_usd: 0.1 * times, modelUsage: { m: { inputTokens: 10 * times, outputTokens: 100 * times, thinkingTokens: 20 * times, cacheCreationInputTokens: 1000 * times, cacheReadInputTokens: 5000 * times } }, ...step.result }));
  process.exitCode = step.status ?? 0;
}
