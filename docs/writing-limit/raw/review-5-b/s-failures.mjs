// S1, S5, S6: git slow or hanging, our program killed or hanging, the repository updated or moved. How long is each hook waited for, is the work done, what is said?
import * as L from "./lib.mjs"; import { join } from "node:path"; import { chmodSync, cpSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
const { desk, run, file, units, say, tmp, scenarios, PLAN } = L;
const lib = (d, f) => join(d.home, ".claude/skills/hfy-limit/lib", f);
const edit = (d, f, change) => writeFileSync(lib(d, f), change(readFileSync(lib(d, f), "utf8")));
const copy = () => { const c = tmp(); cpSync(join(L.ROOT, "src"), join(c, "src"), { recursive: true }); writeFileSync(join(c, "package.json"), '{"type":"module"}'); return c; };
const slow = (seconds, d = desk()) => { const bin = tmp(); writeFileSync(join(bin, "git"), `#!/bin/sh\nsleep ${seconds}\nexec /usr/bin/git "$@"\n`); chmodSync(join(bin, "git"), 0o755); edit(d, "hook.mjs", (t) => `process.env.PATH = ${JSON.stringify(bin)} + ":" + process.env.PATH;\n${t}`); return d; };
const waits = (s) => { const from = {}, all = []; for (const l of s.out) { if (l.subtype === "hook_started") from[l.hook_id] = l.at; if (l.subtype === "hook_response") all.push(`${l.hook_event} ${((l.at - from[l.hook_id]) / 1000).toFixed(1)}s${l.outcome === "success" ? "" : " " + l.outcome}`); } return all.join(", "); };
const FILES = ["b.ts", "c.ts", "e.ts"];
const work = (d) => [[file(d, "b.ts", units(1400))], [file(d, "c.ts", units(1000, "c"))], [file(d, "e.ts", units(1000, "e"))], [say("ready")]];
const show = (d, s, more = {}) => ({ written: FILES.filter((f) => existsSync(join(d.dir, f))).length, waits: waits(s), said: s.notices().map((n) => n.slice(0, 260)), record: d.ledger().map((l) => [l.verdict, l.counted, l.notes]), open: d.tasks().filter((t) => !t.closed).length, ...more });
/** Kills our program at the nth time it gets to a place in state.mjs. */
const kill = (d, where) => edit(d, "state.mjs", (t) => { const [a, b] = where; if (t.split(a).length !== 2) throw new Error("place"); return t.replace(a, () => b); });
await scenarios({
  async "git 1 s a call"() { const d = slow(1); return show(d, await run(d, work(d))); },
  async "git 0.4 s a call"() { const d = slow(0.4); return show(d, await run(d, work(d))); },
  async "git 2.5 s a call"() { const d = slow(2.5); return show(d, await run(d, work(d))); },
  async "git hangs"() { const d = slow(60); return show(d, await run(d, work(d))); },
  async "git hangs from the second write on"() { const d = desk(); return show(d, await run(d, [work(d)[0], () => (slow(60, d), work(d)[1]), ...work(d).slice(2)])); },
  async "our program hangs"() { const d = desk(); edit(d, "hook.mjs", (t) => `${t}\nsetInterval(() => {}, 1000);\n`.replace("const out = hook(", "const out = null && hook(")); return show(d, await run(d, [work(d)[0], [say("x")]])); },
  async "our program is killed at once, each time"() { const d = desk(); edit(d, "hook.mjs", (t) => t.replace("const out = hook(", 'process.kill(process.pid, "SIGKILL");\nconst out = hook(')); return show(d, await run(d, work(d))); },
  async "our program is killed once while it holds the lock"() { const d = desk(); const flag = join(d.home, "once"); const s = await run(d, [work(d)[0], () => { kill(d, ["    return work({ dir, save, mine });", `    if (!existsSync(${JSON.stringify(flag)})) { writeFileSync(${JSON.stringify(flag)}, ""); process.kill(process.pid, "SIGKILL"); }\n    return work({ dir, save, mine });`]); return work(d)[1]; }, ...work(d).slice(2)]); return show(d, s, { killed: existsSync(flag) }); },
  async "our program ends with code 2"() { const d = desk(); edit(d, "hook.mjs", () => 'console.error("x"); process.exit(2);\n'); return show(d, await run(d, work(d))); },
  async "repository updated in the middle, then a new session"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); const one = await run(d, [work(d)[0], () => (writeFileSync(join(c, "src/limit/hook.ts"), "throw 1;\n"), [PLAN(4000)]), ...work(d).slice(1)]); const two = await run(d, [[file(d, "z.ts", units(500, "z"))], [say("x")]]); return { one: show(d, one), two: show(d, two) }; },
  async "repository moved in the middle, then a new session"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); const one = await run(d, [work(d)[0], () => (renameSync(join(c, "src"), join(c, "moved")), [PLAN(4000)]), ...work(d).slice(1)]); const two = await run(d, [[file(d, "z.ts", units(500, "z"))], [say("x")]]); return { one: show(d, one), two: show(d, two) }; },
}, 4);
