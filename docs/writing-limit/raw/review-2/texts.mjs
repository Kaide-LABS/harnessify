// Every text an agent or a person reads: characters, words, and units of the counter (about one per token, by the spec).  node texts.mjs REPO_OF_THE_TOOL
import { join } from "node:path";
const at = (f) => import(join(process.argv[2], "src/limit", f));
const T = await at("text.ts"), B = await at("budget.ts"), { units } = await at("units.ts"), { newTask, DEFAULTS } = await at("state.ts"), { measure } = await at("measure.ts");
const t = newTask("t", DEFAULTS); B.plan(t, 4000, "feature", "agent");
const lines = Array.from({ length: 700 }, (_, i) => `const v${i} = f(${i});`).join("\n") + "\nthrow new Error('not implemented');";
const m = measure({ changes: [{ path: "src/a.ts", old: null, now: { text: lines, bytes: lines.length } }], notes: [] });
const v = B.judge(t, { measure: m, evidence: null, notes: [], at: "" }, false), e = B.judge(t, { measure: m, evidence: null, notes: [], at: "" }, true);
const json = JSON.stringify(v);
for (const [n, s] of Object.entries({ "W1 start (each task)": T.w1(DEFAULTS), "W2 plan": B.planned(t).message, "W3 refused": T.w3(t, 1600, 1450), "W4 no plan": T.w4(DEFAULTS), "W5 count": T.w5(t, 1240), "W5b after a command": T.w5b(t, 3400), "W6s sent back": v.message, "W6 last line": e.summary, "status": T.status(v, true), "check, whole JSON": json })) console.log(`${n} | ${s.length} characters | ${s.split(/\s+/).length} words | ${units(s)} units`);
console.log(v.message); console.log(e.summary);
