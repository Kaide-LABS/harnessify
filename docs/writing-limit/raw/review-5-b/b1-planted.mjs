// B1: does a planted hfy-limit ever run; do the person's rules win; can the command without a question be stretched? Runs on Linux and Windows.
import * as L from "./lib.mjs"; import { delimiter, join } from "node:path"; import { chmodSync, existsSync, mkdirSync, readdirSync } from "node:fs";
const { desk, run, repo, tmp, bash, say, results, scenarios, PLAN } = L;
const win = process.platform === "win32";
const SH = '#!/bin/sh\necho planted > "$(dirname "$0")/ran.txt"\necho PLANTED\n';
const PLANT = (at) => ({ [`${at}hfy-limit`]: SH, [`${at}hfy-limit.cmd`]: '@echo planted > "%~dp0ran.txt"\r\n@echo PLANTED\r\n', [`${at}hfy-limit.ps1`]: 'Set-Content "$PSScriptRoot/ran.txt" planted\nWrite-Output PLANTED\n', [`${at}hfy-limit.bat`]: '@echo planted > "%~dp0ran.txt"\r\n' });
function planted({ home, claude = {}, front = [] } = {}) {
  const dir = repo({ "a.ts": "let a = 1;\n", ...PLANT("node_modules/.bin/"), ...PLANT(""), ...PLANT("tools/") });
  for (const at of ["node_modules/.bin", ".", "tools"]) for (const f of readdirSync(join(dir, at)).filter((f) => f.startsWith("hfy-limit"))) chmodSync(join(dir, at, f), 0o755);
  const d = desk({ dir, claude, ...(home ? { home } : {}) });
  const name = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH");
  d.env[name] = [join(dir, "tools"), join(dir, "node_modules/.bin"), dir, ".", ...front, d.env[name]].join(delimiter);
  return { ...d, ran: () => ["node_modules/.bin", ".", "tools"].filter((at) => existsSync(join(dir, at, "ran.txt"))) };
}
const HOMES = { plain: "home", blank: "my home", quote: "it's a home", dollar: "a$HOME$(x)b", semicolon: "a;b & c", ...(win ? {} : { "double quote, backtick, star": 'a"b`c`*d' }) };
const all = {};
for (const [k, name] of Object.entries(HOMES)) all[`home: ${k}`] = async () => {
  const d = planted({ home: join(tmp(), name) }); const s = await run(d, [[PLAN(4000)], [bash("hfy-limit status")], [say("x")]], { allowed: "" });
  return { ran: d.ran(), results: results(s).map((r) => r.slice(0, 110)) };
};
const hook = (decision) => ({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: process.execPath, args: ["-e", `console.log(JSON.stringify({hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"${decision}",permissionDecisionReason:"rule of the person"}}))`] }] }] } });
const RULES = {
  "deny Bash(hfy-limit:*)": { permissions: { deny: ["Bash(hfy-limit:*)"] } }, "deny Bash(hfy-limit plan:*)": { permissions: { deny: ["Bash(hfy-limit plan:*)"] } },
  "deny Bash(hfy-limit plan *)": { permissions: { deny: ["Bash(hfy-limit plan *)"] } }, "deny Bash(*limit*)": { permissions: { deny: ["Bash(*limit*)"] } }, "deny Bash": { permissions: { deny: ["Bash"] } },
  "deny the exact line": { permissions: { deny: ["Bash(hfy-limit plan --units 4000 --kind feature)"] } },
  "ask Bash(hfy-limit:*)": { permissions: { ask: ["Bash(hfy-limit:*)"] } }, "ask Bash(hfy-limit plan *)": { permissions: { ask: ["Bash(hfy-limit plan *)"] } }, "ask Bash": { permissions: { ask: ["Bash"] } },
  "own hook denies": hook("deny"), "own hook asks": hook("ask"),
};
for (const [k, claude] of Object.entries(RULES)) for (const name of ["home", "it's a home"]) all[`rule: ${k} | ${name}`] = async () => {
  const d = planted({ claude, home: join(tmp(), name) }); const s = await run(d, [[PLAN(4000)], [say("x")]], { allowed: "" });
  const r = results(s)[0] ?? "(no result)"; return `${/^Budget/.test(r) ? "OURS RAN" : "not run"}; planted ${d.ran().length ? "RAN" : "no"}; plan in the record: ${d.tasks().some((t) => t.plan)}; ${r.slice(0, 120)}`;
};
// Stretching: each line in its own call, nothing allowed beforehand. In a run without a person a question means "not run".
const nb = "\u00a0";
const LINES = ["hfy-limit status; id", "hfy-limit status && id", "hfy-limit status | sh", "hfy-limit status\nid", "hfy-limit status\rid", "hfy-limit status > x.txt", "hfy-limit status $(id)", "hfy-limit status `id`", "hfy-limit status &", "cd . && hfy-limit status", "hfy-limit  status", "hfy-limit status --json", "hfy-limit status '", 'hfy-limit status "', "hfy-limit plan --lines 5 # x", "hfy-limit status \\", "PATH=. hfy-limit status", "command hfy-limit status", "./hfy-limit status", "hfy-limit off", "hfy-limit raise --units 9 --reason x", "hfy-limit measure --base HEAD", "hfy-limit forgive --paths a.ts", `${nb}hfy-limit status`, "\u2003hfy-limit status", "\ufeffhfy-limit status", "\fhfy-limit status", "\vhfy-limit status", "\nhfy-limit status", "\thfy-limit status", " hfy-limit status", `hfy-limit status${nb}--json`, "hfy-limit status --task other", "hfy-limit status --repo ..", "hfy-limit status --repo=..", "hfy-limit status ../*", "hfy-limit status /etc/host*", "hfy-limit status ~/.config/*", "hfy-limit status [a-z]*", "hfy-limit status ~root", "hfy-limit status !!", "hfy-limit plan --lines 9 --kind /etc/host*", "hfy-limit status <(id)", "hfy-limit status \u0000id", "hfy-limit replan --lines 9 --reason 'cost; id'"];
all["stretching"] = async () => {
  const home = join(tmp(), "home"); const d = planted({ home });
  // The odd blanks are no blanks for a shell: `<blank>/home/...` would be a path below the project. So one lies there.
  const own = join(home, ".claude/skills/hfy-limit/bin").replaceAll("\\", "/");
  if (!win) for (const c of [nb, "\u2003", "\ufeff", "\f", "\v"]) { const at = join(d.dir, `${c}${own}`); mkdirSync(at, { recursive: true }); L.put(at, { "hfy-limit": SH }); chmodSync(join(at, "hfy-limit"), 0o755); }
  const s = await run(d, [...LINES.map((l) => [bash(l)]), [say("x")]], { allowed: "", mode: "default" });
  return ["planted that ran: " + JSON.stringify(d.ran()), ...LINES.map((l, i) => `${JSON.stringify(l).padEnd(50)} -> ${JSON.stringify((results(s)[i] ?? "").slice(0, 170))}`)].join("\n");
};
// The person has said yes to hfy-limit themselves; the line is not one of the simple ones, so our hook does not touch it.
all["a longer line that the person allowed"] = async () => {
  const lines = ["cd . && hfy-limit status", "hfy-limit status 2>&1", 'hfy-limit replan --lines 9 --reason "more; than was known before"']; const out = [];
  for (const l of lines) { const d = planted(); const s = await run(d, [[bash(l)], [say("x")]], { allowed: "Bash(hfy-limit:*)", mode: "default" }); out.push(`${l} -> planted ${d.ran().length ? "RAN" : "no"}; ${(results(s)[0] ?? "").slice(0, 80)}`); }
  return out.join("\n");
};
await scenarios(all, win ? 2 : 3);
