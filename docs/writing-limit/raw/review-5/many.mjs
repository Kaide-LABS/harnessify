// Do prompts get slower as records pile up (nothing is removed for 30 days)? And in a large repository?
import * as L from "./lib.mjs"; import { join } from "node:path"; import { spawnSync } from "node:child_process"; import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs"; import { createHash } from "node:crypto";
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1].toFixed(0);
function kit(d) { const send = (session_id, hook_event_name, more = {}) => { const t = performance.now(); const r = spawnSync(process.execPath, ["--no-warnings", L.HOOK], { input: JSON.stringify({ session_id, cwd: d.dir, hook_event_name, ...more }), encoding: "utf8", env: d.env, cwd: d.dir }); return [performance.now() - t, r.stdout]; }; return send; }
const times = (send) => { const r = { prompt: [], write: [], stop: [] }; let said = ""; for (let i = 0; i < 5; i++) { r.prompt.push(send("s", "UserPromptSubmit")[0]); r.write.push(send("s", "PreToolUse", { tool_name: "Write", tool_input: { file_path: "FILE", content: "x" } })[0]); const x = send("s", "Stop"); r.stop.push(x[0]); said += x[1]; } return { ...Object.fromEntries(Object.entries(r).map(([k, a]) => [k, med(a)])), said: said.slice(0, 200) }; };
if (process.argv[2] !== "large") {
  const d = L.desk(); const send = kit(d); send("s", "UserPromptSubmit"); L.put(d.dir, Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`n${i}.ts`, L.units(200, `n${i}`)]))); send("s", "Stop");
  const box = join(d.records, readdirSync(d.records).find((f) => /^[0-9a-f]{16}$/.test(f))); const one = JSON.parse(readFileSync(join(box, "tasks/s.1.json"), "utf8")); console.log("one closed record, bytes:", statSync(join(box, "tasks/s.1.json")).size);
  const H = (x) => createHash("sha256").update(x).digest("hex"); let have = 0; console.log("records", 1, times(send));
  for (const upTo of [300, 1000, 3000]) { for (; have < upTo; have++) { const { seal, ...b } = one; b.task = `x${have}.1`; writeFileSync(join(box, `tasks/x${have}.1.json`), JSON.stringify({ ...b, seal: H(JSON.stringify(b)) }) + "\n"); }
    console.log("records", upTo, times(send)); }
} else for (const n of [20000, 80000]) { const d = L.desk({ dir: L.repo(Object.fromEntries(Array.from({ length: n }, (_, i) => [`d${i % 97}/e${i % 13}/f${i}.ts`, `let a${i} = ${i};\n`]))) }); console.log("files", n, times(kit(d))); }
