// How long each hook really holds Claude Code up: from hook_started to hook_response. The slow git stands only in the way of our hooks (through a copy of our program), not of Claude Code itself.
import * as L from "./lib.mjs"; import { join } from "node:path"; import { cpSync, existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
const { desk, run, file, units, say, tmp } = L;
const copy = () => { const c = tmp(); cpSync(join(L.ROOT, "src"), join(c, "src"), { recursive: true }); writeFileSync(join(c, "package.json"), '{"type":"module"}'); return c; };
const waits = (s) => { const from = {}; const all = []; for (const l of s.out) { if (l.subtype === "hook_started") from[l.hook_id] = l.at; if (l.subtype === "hook_response") all.push(`${l.hook_event}: ${((l.at - from[l.hook_id]) / 1000).toFixed(1)} s, ${l.outcome}, exit ${l.exit_code}${l.stderr ? ", " + l.stderr.split("\n").filter(Boolean)[0].slice(0, 200) : ""}`); } return all; };
const slow = (seconds) => { const c = copy(); const bin = tmp(); writeFileSync(join(bin, "git"), `#!/bin/sh\nsleep ${seconds}\nexec /usr/bin/git "$@"\n`); chmodSync(join(bin, "git"), 0o755); const f = join(c, "src/limit/hook.ts"); writeFileSync(f, `process.env.PATH = ${JSON.stringify(bin)} + ":" + process.env.PATH;\n${readFileSync(f, "utf8")}`); return desk({ cli: join(c, "src/limit/cli.ts") }); };
const three = (d) => [[file(d, "b.ts", units(1400))], [file(d, "c.ts", units(1000, "c"))], [file(d, "e.ts", units(1000, "e"))], [say("ready")]];
const show = (s) => ({ waits: waits(s), notices: s.notices().map((n) => n.slice(0, 260)) });
await L.scenarios({
  async "git takes 1 second a call"() { const d = slow(1); return show(await run(d, three(d), {}, ["GO"])); },
  async "git takes 2.5 seconds a call"() { const d = slow(2.5); return show(await run(d, three(d), {}, ["GO"])); },
  async "git hangs"() { const d = slow(60); return show(await run(d, three(d))); },
  async "our program hangs"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); writeFileSync(join(c, "src/limit/hook.ts"), "setInterval(()=>{},1000)\n"); return show(await run(d, [[file(d, "b.ts", units(1400))], [say("x")]])); },
  async "off in a running session, what the hooks say"() { const d = desk(); return show(await run(d, [() => (d.hfy(["off"]), [file(d, "b.ts", units(9000))]), [say("x")]])); },
}, 5);
