// Attempts to break the tool on small made-up repositories. node --no-warnings probes.mjs <harnessify>/src
// Each line: OK (behaves), BUG (does not), INFO.
import { execFileSync, spawnSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, symlinkSync, renameSync, existsSync, readFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { pathToFileURL } from "node:url";
const src = process.argv[2], imp = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await imp("index.ts"), { buildPack } = await imp("pack.ts"), { fetchEvidence } = await imp("fetch.ts"), { searchIndex } = await imp("search.ts"), { chunkFile } = await imp("chunker.ts");
const put = (d, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); } };
const repo = (files, git = false) => { const d = join(mkdtempSync(join(tmpdir(), "hfy-pr-")), "r"); mkdirSync(d); put(d, files); if (git) execFileSync("git", ["init", "-q"], { cwd: d }); const ix = new HfyIndex(d, join(d, ".hfy/index.db")); ix.update(); return { d, ix }; };
const at = (ix, q) => { const p = buildPack(ix, q, { save: false }); return { r: p.items.map((i) => `${i.path}:${i.start}-${i.end}`), weak: p.weak, why: p.weakReason, intent: p.search?.intent, text: p.text }; };
const say = (n, bad, info = "") => console.log(`${bad === null ? "INFO" : bad ? "BUG " : "OK  "} ${n}${info ? "  ->  " + info : ""}`);
const safe = async (n, f) => { try { await f(); } catch (e) { say(n, true, "threw " + String(e.message).slice(0, 120)); } };

// ---- caller lookup
await safe("callers after a string like '/api/*'", () => {
  const { ix } = repo({ "util.js": "function loadUser(id) {\n  return id;\n}\n", "routes.js": "app.get('/api/*', cors);\n\nfunction profile(req) {\n  return loadUser(req.id);\n}\n" });
  const r = at(ix, "what calls loadUser?"); say("callers after a string like '/api/*' (JS)", r.intent !== "callers", `${r.r.join(" ") || "(nothing)"} | ${r.why || "match: ok"}`);
  const g = repo({ "u.go": "package a\n\n// LoadUser loads.\nfunc LoadUser(id int) int {\n\treturn id\n}\n", "r.go": "package a\n\n// Routes.\nfunc Routes() {\n\thandle(\"/api/*\")\n}\n\n// Profile.\nfunc Profile() int {\n\treturn LoadUser(1)\n}\n" });
  const q = at(g.ix, "what calls LoadUser?"); say("callers after a string like \"/api/*\" (Go)", q.intent !== "callers", `${q.r.join(" ") || "(nothing)"} | ${q.why || "match: ok"}`);
});
await safe("python with a line starting //", () => {
  const { ix } = repo({ "a.py": "def load_user(i):\n    return i\n", "b.py": "def size(a, b):\n    n = (a\n         // load_user(b))\n    return n\n", "c.py": "def other():\n    \"\"\"\n    // see load_user(x)\n    \"\"\"\n    # load_user(x) is not called here\n    return 1\n" });
  const r = at(ix, "what calls load_user?"); say("python file with a line starting with //", !r.r.some((x) => x.startsWith("b.py")) || r.r.some((x) => x.startsWith("c.py")), r.r.join(" "));
});
await safe("many test references first", () => {
  const f = { "src/core.py": "def save_item(x):\n    return x\n", "src/use.py": "def go_now():\n    return save_item(1)\n" };
  for (let i = 0; i < 450; i++) f[`__tests__/t${i}.py`] = `def test_${i}():\n    assert save_item(${i})\n`;
  const { ix } = repo(f); const r = at(ix, "what calls save_item?"); say("over 400 references, tests sorted before src", r.intent !== "callers", `${r.r.slice(0, 3).join(" ")} | ${r.why || "match: ok"}`);
});
await safe("forms of call", () => {
  const { ix } = repo({ "a.ts": "export function parse<T>(x: T) {\n  return x;\n}\nexport function audit(x: any) {\n  return x;\n}\nexport function cached(x: any) {\n  return x;\n}\n", "b.ts": "export function one() {\n  return parse<number>(1);\n}\n", "c.ts": "export function two(xs: any[]) {\n  return xs.map(audit);\n}\n", "d.ts": "export function three() {\n  return cached?.(1);\n}\n" });
  for (const [n, f, w] of [["parse", "b.ts", "generic call parse<number>(1)"], ["audit", "c.ts", "one-word function passed as a value"], ["cached", "d.ts", "optional call cached?.(1)"]]) { const r = at(ix, `what calls ${n}()?`); say(`caller form: ${w}`, r.intent !== "callers", `${r.r.join(" ") || "(nothing)"} | ${r.why || "match: ok"}`); }
});
await safe("behaviour question taken over by a caller lookup", () => {
  const f = { "conf.py": "def template(x):\n    return x\n", "z.py": "def render_all():\n    return template(3)\n", "lim.py": "def throttle_login(user):\n    # lock the account after repeated wrong passwords\n    user.locked = True\n    return user\n" };
  for (let i = 0; i < 15; i++) f[`n${i}.py`] = `def noise_${i}(account):\n    return ${i}\n`;
  const { ix } = repo(f); const r = at(ix, "which template is used when an account gets locked after wrong passwords?");
  say("plain question with 'used' and a word that is also a symbol", r.intent === "callers", `${r.intent}: ${r.r.join(" ")} | ${r.weak ? "flagged" : "match: ok"}`);
});
// ---- definitions and chunks
await safe("class definition", () => {
  const { ix } = repo({ "k.py": "class PriceBook:\n    \"\"\"Prices.\"\"\"\n\n    def add_price(self, p):\n        self.p = p\n\n    def drop_price(self, p):\n        self.p = None\n" });
  const r = at(ix, "what does PriceBook do?"); say("definition of a class returns the whole class", !r.r.includes("k.py:1-8"), `${r.r.join(" ")} | ${r.weak ? "flagged" : "match: ok"}`);
});
for (const [n, p, t, name, end] of [
  ["Python, flush-left text in a triple-quoted string", "a.py", "def make_sql(x):\n    q = \"\"\"\nSELECT 1\nFROM t\n\"\"\"\n    run(q)\n    return q\n", "make_sql", 7],
  ["JS, flush-left text in a template literal", "a.js", "function makeHtml(x) {\n  const h = `\nHello ${x}\nBye\n`;\n  return h;\n}\n", "makeHtml", 7],
  ["Go, label at column 0", "a.go", "package a\n\nfunc FindIt(x []int) int {\nouter:\n\tfor _, v := range x {\n\t\tif v > 1 {\n\t\t\tbreak outer\n\t\t}\n\t}\n\treturn 1\n}\n", "FindIt", 11],
  ["Python, comment at column 0 inside a function", "b.py", "def with_note(x):\n    a = 1\n# note\n    return a\n", "with_note", 4],
  ["Python, one-line def then code", "c.py", "def tiny(x): return x\nLIMIT = 3\n", "tiny", 1],
  ["Java, brace on its own line", "A.java", "public class A\n{\n    public int addUp(int a)\n    {\n        if (a > 1)\n        {\n            return 2;\n        }\n        return 1;\n    }\n}\n", "addUp", 10],
]) await safe(n, () => { const c = chunkFile(p, t).find((x) => x.symbol === name); const e = c?.symbolEnd ?? c?.endLine; say(`end of function: ${n}`, e !== end, `ends at ${e}, should be ${end}`); });
// ---- pointers, paths, files
await safe("identical file deleted", () => {
  const t = "def alpha_fn():\n    return 1\n"; const { d, ix } = repo({ "a.py": t, "b.py": t });
  const p = buildPack(ix, "alpha_fn", {}); const e = p.items.find((i) => i.path === "a.py"); rmSync(join(d, "a.py")); const r = fetchEvidence(ix, e.id, p.packId); say("cited file deleted, an identical copy always existed", r.status === "MOVED", `${r.status}: ${r.reason}`);
});
await safe("cited copy edited, same text pasted elsewhere", () => {
  const { d, ix } = repo({ "a.py": "def alpha_fn():\n    return 1\n" }); const p = buildPack(ix, "alpha_fn", {}); writeFileSync(join(d, "a.py"), "def alpha_fn():\n    return 2\n\ndef old():\n    '''\ndef alpha_fn():\n    return 1\n    '''\n");
  say("cited text edited, old text pasted lower in the file (gap named in the report)", null, fetchEvidence(ix, p.items[0].id).status);
});
await safe("paths", () => {
  const { d, ix } = repo({ "a.py": "x = 1\n", "s/b.py": "y = 1\n", ".gitignore": ".env\n", ".env": "TOKEN=abc\n" }, true);
  writeFileSync(join(d, "../o.txt"), "OUTSIDE\n"); symlinkSync("../o.txt", join(d, "l1")); symlinkSync("l1", join(d, "l2")); symlinkSync(".git", join(d, "g")); symlinkSync("../../o.txt", join(d, "s/l3")); mkdirSync(join(d, "../r-evil")); writeFileSync(join(d, "../r-evil/x.txt"), "OUTSIDE\n"); symlinkSync("../r-evil", join(d, "ev"));
  for (const s of ["l2:1-1", "g/config:1-1", "s/l3:1-1", "ev/x.txt:1-1", "s/../../o.txt:1-1", "s\\..\\..\\o.txt:1-1", "./.git/config:1-1", "/proc/self/environ:1-1", "s//../a.py:1-1", ".git//config:1-1"]) { const r = fetchEvidence(ix, s); say(`fetch ${s}`, r.lines !== null, r.status); }
  say("fetch of a git-ignored .env inside the repo", null, fetchEvidence(ix, ".env:1-1").status + " (serves it)");
  const link = join(d, "../via-link"); symlinkSync(d, link); const ix2 = new HfyIndex(link, join(d, "../x.db")); ix2.update(); say("repo opened through a symlink", fetchEvidence(ix2, "a.py:1-1").status !== "RAW");
});
await safe(".hfy shipped as a symlink", () => {
  const d = mkdtempSync(join(tmpdir(), "hfy-sl-")); mkdirSync(join(d, "r")); mkdirSync(join(d, "victim")); writeFileSync(join(d, "r/a.py"), "x = 1\n"); symlinkSync("../victim", join(d, "r/.hfy"));
  const r = spawnSync(process.execPath, ["--no-warnings", `${src}/cli.ts`, "index", "--repo", join(d, "r")], { encoding: "utf8" }); say("a repo whose .hfy is a symlink makes hfy write outside the repo", existsSync(join(d, "victim/index.db")), `exit ${r.status}`);
});
await safe("fifo", () => {
  const { d } = repo({ "a.py": "x = 1\n" }); execFileSync("mkfifo", [join(d, "pipe")]); const r = spawnSync(process.execPath, ["--no-warnings", `${src}/cli.ts`, "fetch", "pipe:1-1", "--repo", d], { timeout: 3000 }); say("fetch of a named pipe hangs", r.error?.code === "ETIMEDOUT");
});
await safe("text/binary/oversize round trip", () => {
  const { d, ix } = repo({ "a.py": "def okapi_fn():\n    return 1\n" }); const n = () => searchIndex(ix, "okapi", {}).hits.length; const res = [n()];
  writeFileSync(join(d, "a.py"), "def okapi_fn():\n    return 1\n\0"); ix.update(); res.push(n()); writeFileSync(join(d, "a.py"), "def okapi_fn():\n    return 1\n"); ix.update(); res.push(n()); writeFileSync(join(d, "a.py"), "def okapi_fn():\n    return 1\n" + "#x\n".repeat(200000)); ix.update(); res.push(n());
  const p = (() => { writeFileSync(join(d, "a.py"), "def okapi_fn():\n    return 1\n"); ix.update(); return buildPack(ix, "okapi_fn", {}); })(); writeFileSync(join(d, "a.py"), "def okapi_fn():\n    return 1\n\0"); say("text -> binary -> text -> too big", res.join() !== "1,0,1,0", res.join()); say("fetch from a file that turned binary", null, fetchEvidence(ix, p.items[0].id).status);
});
await safe("lock: 8 packs and 3 updates at once", async () => {
  const f = {}; for (let i = 0; i < 1500; i++) f[`m${i}.py`] = `def fn_${i}(a):\n    return other_${i}(a)\n`.repeat(8); const { d, ix } = repo(f); ix.close(); for (const k of Object.keys(f)) appendFileSync(join(d, k), "\nZ = 1\n");
  const run = (...a) => new Promise((r) => { let e = ""; const p = spawn(process.execPath, ["--no-warnings", `${src}/cli.ts`, ...a, "--repo", d], { stdio: ["ignore", "ignore", "pipe"] }); p.stderr.on("data", (x) => (e += x)); p.once("exit", (c) => r([c, e])); });
  const rs = await Promise.all([...Array(3)].map(() => run("update")).concat([...Array(8)].map((_, i) => run("pack", `fn_${i}`)))); const bad = rs.filter(([c]) => c !== 0); say("3 updates and 8 packs at once", bad.length > 0, bad.length ? bad[0][1].slice(0, 100) : "all exit 0");
});
await safe("odd queries", () => { const { ix } = repo({ "a.py": "def okapi_fn():\n    return 1\n" }); for (const q of ["", "???", "\"", "NEAR(a b)", "a* OR b", "fn()", "()", "\0", "é", "x".repeat(50000), "$", "__", "foo.".repeat(500)]) buildPack(ix, q, { save: false }); say("odd queries do not throw", false); });
await safe("file names in a question", () => { const { ix } = repo({ "server.go": "package a\n\n// Run.\nfunc Run() {\n\tgo func() {}()\n}\n", "o.ts": "export const ts = () => {\n  return 1;\n};\nexport function useTs() {\n  return ts();\n}\n" }); const r = at(ix, "what does server.ts do?"); say("a file name is not read as the symbol 'ts'", r.intent === "name", `${r.intent}: ${r.r.join(" ")}`); });
