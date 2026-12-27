#!/usr/bin/env node
// Plays Claude Code in a dry run: no model, no net, nothing paid. What it does stands in the file $PUSH_FAKE under the name of the run ($PUSH_RUN), or under "*":
//   usd, requests, size (tokens of the first request), patch (a file for `git apply`, or null), ms (how long it takes), limit (the usage limit strikes), silent (it dies without a figure)
//   again: the same for the continued conversation of `--check`
// It writes answers and records as the real one does, and one line for each start into $PUSH_FAKE.calls.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2), after = (name) => args[args.lastIndexOf(name) + 1];
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
if (args.includes("--version")) { console.log("0.0.0 (stand-in)"); process.exit(0); }
if (args.some((a) => /haiku/.test(a))) {
  // the cheap helper of the search: one answer for each line, no pick
  let sum = 0, rest = "";
  const answer = (text) => { sum += 0.004; say({ type: "result", subtype: "success", is_error: false, result: /piece 1: /.test(text) ? '{"parts": [], "none": true, "open": []}' : '{"names": [], "words": ["read"]}', total_cost_usd: sum, usage: { output_tokens: 20 }, duration_api_ms: 1 }); };
  if (!args.includes("stream-json")) answer(readFileSync(0, "utf8"));
  else for await (const b of process.stdin) { const l = (rest + b).split("\n"); rest = l.pop(); l.filter(Boolean).forEach(answer); }
  process.exit(0);
}
const plans = JSON.parse(readFileSync(process.env.PUSH_FAKE, "utf8")), run = process.env.PUSH_RUN, resumed = args.includes("--resume");
const note = (what) => appendFileSync(`${process.env.PUSH_FAKE}.calls`, `${JSON.stringify({ run, what, at: Date.now(), resumed, effort: after("--effort") ?? null, args })}\n`);
const whole = { ...plans["*"], ...plans[run] }, plan = resumed ? { ...whole, ...whole.again } : whole;
note("start");
const typed = !args.includes("-p");
if (!typed) readFileSync(0, "utf8");
const off = args.join(" ").includes("Workflow") || (() => { try { return /Workflow/.test(readFileSync(".claude/settings.local.json", "utf8")); } catch { return false; } })();
await new Promise((ok) => setTimeout(ok, plan.ms ?? 0));
if (process.env.PATH.split(":").some((d) => d.endsWith("/bin")) && plan.find) spawnSync("hfy", ["find", plan.find], { stdio: "ignore" });
if (plan.patch) { const r = spawnSync("git", ["apply", "--whitespace=nowarn", plan.patch], { encoding: "utf8" }); if (r.status !== 0) { console.error(r.stderr); process.exit(3); } }
const folder = join(process.env.HOME, ".claude/projects/x"), session = "5e551011-0000-4000-8000-000000000000";
mkdirSync(folder, { recursive: true });
const size = (plan.size ?? 19300) - (off ? (plan.less ?? 4900) : 0);
for (let i = 0; i < (plan.requests ?? 5); i++) {
  const usage = { input_tokens: 4, cache_creation_input_tokens: i === 0 && !resumed ? size - 4 : 2000, cache_read_input_tokens: i === 0 && !resumed ? 0 : size + 2000 * i, output_tokens: 300 };
  appendFileSync(join(folder, `${session}.jsonl`), `${JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), message: { id: `m${process.pid}-${i}`, model: after("--model"), usage, content: [{ type: "text", text: "ready" }] } })}\n`);
}
if (typed) { process.stdout.write("ready\r\n"); setInterval(() => {}, 1000); await new Promise(() => {}); }
note("end");
if (plan.silent) process.kill(process.pid, "SIGKILL");
const text = plan.limit ? "You've hit your 5-hour limit" : "ready";
const usd = (plan.usd ?? 0.3) + (resumed ? (whole.usd ?? 0.3) : 0);
say({ type: "result", subtype: "success", is_error: plan.limit === true, result: text, session_id: session, num_turns: plan.requests ?? 5, total_cost_usd: usd, modelUsage: { [after("--model")]: { costUSD: usd, inputTokens: 1, outputTokens: 1 } } });
process.exit(plan.limit ? 1 : 0);
