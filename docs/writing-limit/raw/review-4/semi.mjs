// Time of the changed line rules on long hostile lines.  node semi.mjs REPO
import { pathToFileURL } from "node:url";
const f = await import(pathToFileURL(process.argv[2] + "/src/limit/findings.ts").href);
const t = (n, g) => { const s = performance.now(); g(); console.log(n, Math.round(performance.now() - s), "ms"); };
for (const n of [2000, 8000, 32000]) for (const p of ["a.ts", "a.foo", "a.vue"]) t(`stub ;*${n} ${p}`, () => f.isStub({ path: p, text: "f()" + ";".repeat(n), comment: false }));
for (const n of [20000, 200000]) for (const u of [" ;", ";a ", "\";\" ;", " ; f()"]) t(`stub ${JSON.stringify(u)}*${n} a.foo`, () => f.isStub({ path: "a.foo", text: "f()" + u.repeat(n), comment: false }));
for (const n of [10000, 100000]) { t(`import a_ ${n}`, () => f.importsTest("from a import " + "a_".repeat(n))); t(`import words ${n}`, () => f.importsTest("from a import " + "test_ ".repeat(n))); t(`case ${n}`, () => f.CASE.test("test.".repeat(n))); }
