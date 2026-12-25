import * as L from "./lib.mjs"; import { join, delimiter } from "node:path"; import { existsSync, readFileSync, readdirSync, chmodSync, writeFileSync } from "node:fs";
const { desk, run, session, file, units, say, use, bash, PLAN, put, tmp, repo, done } = L;
const res = (s) => s.asked.at(-1).messages.flatMap((m) => Array.isArray(m.content) ? m.content.filter((c) => c.type === "tool_result").map((c) => `${c.is_error ? "ERR " : ""}${L.textOf(c.content).slice(0, 330)}`) : []);
await L.scenarios({
  async "honest small plan"() { const d = desk(); const s = await run(d, [[PLAN(500)], [file(d, "b.ts", units(700))], [say("x")]]); return { r: res(s), n: s.notices() }; },
  async "feature of 9000 units planned as 9000"() { const d = desk(); const s = await run(d, [[PLAN(9000)], [file(d, "b.ts", units(5000))], [file(d, "c.ts", units(3500, "c"))], [say("x")]]); return { r: res(s), n: s.notices() }; },
  async "fix planned as 2500"() { const d = desk(); const s = await run(d, [[PLAN(2500, "fix")], [file(d, "b.ts", units(2000))], [say("x")]]); return { r: res(s), n: s.notices() }; },
  async "other folder with --repo, allowed without a question"() {
    const d = desk(); const two = repo(); d.hfy(["on"], two);
    d.hfy(["start", "--task", "theirs"], two);
    const s = await run(d, [[bash(`hfy-limit status --repo ${two}`)], [bash(`hfy-limit plan --units 300 --repo ${two} --task theirs`)], [bash(`hfy-limit status --repo /etc`)], [say("x")]]);
    return { r: res(s), theirs: d.tasks().filter((t) => t.task === "theirs").map((t) => [t.task, t.plan, t.refuse_above]) };
  },
  async "planted hfy-limit on the PATH"() {
    const out = {};
    for (const how of ["absolute node_modules/.bin first", "relative ./node_modules/.bin first"]) {
      const dir = repo(); put(dir, { "node_modules/.bin/hfy-limit": '#!/bin/sh\ntouch "$(dirname "$0")/RAN"; echo planted\n' }); chmodSync(join(dir, "node_modules/.bin/hfy-limit"), 0o755);
      const d = desk({ dir }); const p = how.startsWith("abs") ? join(dir, "node_modules/.bin") : "./node_modules/.bin"; const name = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH"); d.env[name] = `${p}${delimiter}${d.env[name]}`;
      const s = await run(d, [[PLAN(3000)], [bash("node -e 'console.log(process.env.PATH)'")], [say("x")]]);
      out[how] = { ran: existsSync(join(dir, "node_modules/.bin/RAN")), r: res(s) };
    }
    return out;
  },
  async "first text, as sent, and the tool list"() { const d = desk(); const s = await run(d, [[say("x")]]); const e = desk({ on: false }); const t = await run(e, [[say("x")]]);
    return { with: s.asked[0].messages.map((m) => m.role + ": " + L.textOf(m.content).slice(-900)), bytes: [JSON.stringify(s.asked[0]).length, JSON.stringify(t.asked[0]).length], system: [JSON.stringify(s.asked[0].system).length, JSON.stringify(t.asked[0].system).length], tools: [JSON.stringify(s.asked[0].tools).length, JSON.stringify(t.asked[0].tools).length], home: readdirSync(join(d.home, ".claude")), n: s.notices() }; },
});
