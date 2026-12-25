// growth: many files, many untracked, deep repeats; wall time
import { memory, put, repo, commit, size } from "../../../../src/limit/testkit.ts";
import { rmSync } from "node:fs";
const t = (f) => { const a = performance.now(); f(); return Math.round(performance.now() - a); };
const G = { "same-path import names": (n) => [{ "a.ts": Array.from({length:n/60},(_,i)=>`import x from "./tests/${"a.b".repeat(8)}${i}"`).join("\n") }],
 "single line .a.b.c names in import (word<=255 pieces)": (n) => [{ "a.ts": 'import "/tests/' + ("a.".repeat(120) + " ").repeat(n/241) + '"' }],
 "rewrap runs all equal": (n) => [{ "a.ts": "x\ny\n".repeat(n/4) }, { "a.ts": "xy\n".repeat(n/3) }],
 "py triple": (n) => [{ "a.py": 'x = """\n"""\n'.repeat(n/12) }],
 "html comment opens": (n) => [{ "a.html": "<!-- -->".repeat(n/8) }],
 "package.json keys": (n) => [{}, { "package.json": `{"dependencies":{${Array.from({length:n/14},(_,i)=>`"k${i}":"1"`)}}}` }],
 "toml array never closed": (n) => [{}, { "pyproject.toml": "[project]\ndependencies = [\n" + '"a",\n'.repeat(n/5) }],
 "toml quotes": (n) => [{}, { "Cargo.toml": "[dependencies]\na = [" + "'\"".repeat(n/2) }],
 "sh -c repeats": (n) => [{ "a.sh": "sh -c ".repeat(n/6) }], "Function( spaces": (n) => [{ "a.ts": ("Function(" + " ".repeat(79)).repeat(n/88) }],
 "errors.New(": (n) => [{ "a.go": "errors.New( throw ".repeat(n/18) }], "digit runs": (n) => [{ "a.ts": ("9".repeat(41)+"'").repeat(n/42) }], "rust quotes": (n) => [{ "a.rs": "'\\".repeat(n/2) }], "css clean": (n)=>[{ "a.css": "sha256 = ".repeat(n/9) + "f".repeat(64) }] };
for (const [k, f] of Object.entries(G)) { const r = [250_000, 1_000_000].map((n) => { const [a, b] = f(n); return t(() => b ? memory(a, b) : memory({}, a)); }); console.log(k.padEnd(56), r.join(" -> "), "ms", (r[1] / Math.max(1,r[0])).toFixed(1)); }
