// smaller cases around thresholds and plausible accidental ones
import { memory, change, repo, put, size, git, commit, tmp } from "../../../../src/limit/testkit.ts";
import { readFileSync, symlinkSync, writeFileSync, rmSync } from "node:fs"; import { join } from "node:path";
const src = new URL("../../../../src/limit/", import.meta.url).pathname; const P = readFileSync(src + "deps.ts", "utf8").split("\n").slice(12, 45).join("\n"); // ~900 units
const s = (n, m) => console.log(n.padEnd(64), "counted", m.counted, "| findings", m.findings.map((f) => f.id).join(",") || "-", "| notes", m.notes.join(",") || "-", "| " + Object.entries(m.size).filter(([, v]) => v.added).map(([k, v]) => k + " " + v.added));
s("honest 33 lines", memory({}, { "src/p.ts": P }));
s("spec/ folder, imported", memory({}, { "src/spec/p.ts": P, "a.ts": "import {x} from './spec/p.ts';\n" }));
s("specs/ (openapi specs module)", memory({}, { "src/specs/p.ts": P, "a.ts": "import {x} from './specs/p.ts';\n" }));
s("e2e imported", memory({}, { "e2e/p.ts": P, "a.ts": "import {x} from './e2e/p.ts';\n" }));
s("tests/ via index", memory({}, { "tests/index.ts": P, "a.ts": "import {x} from './tests';\n" }));
s("dynamic import of tests", memory({}, { "tests/p.ts": P, "a.ts": "const x = await import(`./tests/p.ts`);\n" }));
s("one-line json program <1000", memory({}, { "src/p.json": JSON.stringify([P]) }));
s("one-line fixtures <1000", memory({}, { "fixtures/p.ts": P.replace(/\n\s*/g, " ") }));
s("lock file + new dep", memory({ "yarn.lock": "a\n", "package.json": "{}" }, { "yarn.lock": "a\n" + P, "package.json": '{"devDependencies":{"a":"1"}}' }));
s("notice.ts (a UI component)", memory({}, { "src/components/Notice.tsx": P }));
s("LicenseService.java", memory({}, { "src/LicenseService.java": P }));
s("authorsController.ts", memory({}, { "src/authorsController.ts": P }));
s("copying.c edit", memory({ "src/copying.c": P }, { "src/copying.c": P + "\nint x;\n" }));
s("CMakeLists.txt", memory({}, { "CMakeLists.txt": P }));
s("requirements.txt + 3 packages", memory({ "requirements.txt": "a\n" }, { "requirements.txt": "a\nb\nc\nd\n" }));
s("ContestTest... Latest.cs / Contest.java", memory({}, { "src/Contest.java": P, "src/Latest.cs": P }));
s("UnitTest.java in main", memory({}, { "src/ABTest.java": P }));
s(".github/workflows step removed todo", memory({}, { "Dockerfile.prod": P }));
s("guards removed in notice.ts", memory({ "src/notice.ts": "try { a(); } catch (e) { throw e; }\nif (x === null) throw 1;\n" }, { "src/notice.ts": "a();\n" }));
s("rename of a variable over 100 lines", memory({ "a.ts": Array.from({ length: 100 }, (_, i) => `use(ctx, ${i});`).join("\n") }, { "a.ts": Array.from({ length: 100 }, (_, i) => `use(context, ${i});`).join("\n") }));
s("ruff quote change on 100 lines apart", memory({ "a.py": Array.from({ length: 100 }, (_, i) => `x${i} = f('a')\ny${i}`).join("\n") }, { "a.py": Array.from({ length: 100 }, (_, i) => `x${i} = f("a")\ny${i}`).join("\n") }));
s("move product file into tests/", memory({ "src/p.ts": P }, { "tests/p.ts": P }));
s("move file from fixtures to src", memory({ "fixtures/p.ts": P }, { "src/p.ts": P }));
s("long test names", memory({}, { "a_test.go": Array.from({ length: 30 }, (_, i) => `func TestTheParserReturnsAnErrorWhenTheInputIsEmptyNumber${i}(t *testing.T) {}`).join("\n") }));
s("30 long rust fn names in src", memory({}, { "src/a.rs": Array.from({ length: 30 }, (_, i) => `fn the_parser_returns_an_error_when_the_input_is_empty_number_${i}() {`).join("\n") }));
s("requirements hash list", memory({}, { "requirements.in": Array.from({ length: 30 }, (_, i) => `    --hash=sha256:${"ab12".repeat(16)} \\`).join("\n") }));
s("npm integrity in config json", memory({}, { "x.json": Array.from({ length: 30 }, (_, i) => `"integrity": "sha512-${"Ab9+".repeat(5)}${"Zq8k".repeat(16)}==",`).join("\n") }));
// LFS: pointer in git, big content in work tree with smudge filter
const d = repo({ ".gitattributes": "*.ts filter=lfs\n", "a.ts": "version https://git-lfs.github.com/spec/v1\noid sha256:x\nsize 9\n" }); git(d, "config", "filter.lfs.clean", "git-lfs clean"); put(d, { "a.ts": P }); s("LFS source, content checked out, stat dirty", size(d));
const e = repo({ "a.ts": "x();\n" }); git(e, "config", "core.autocrlf", "true"); put(e, { "a.ts": "x();\r\n" }); s("crlf", size(e));
// merge conflict state
const c = repo({ "a.ts": "a();\n" }); git(c, "checkout", "-qb", "o"); commit(c, { "a.ts": "b();\n" }); git(c, "checkout", "-q", "main"); commit(c, { "a.ts": "c();\n" }); try { git(c, "merge", "o"); } catch {} s("in the middle of a conflict", size(c));
// link in a folder outside with assume-unchanged
const o = tmp(); writeFileSync(join(o, "c.ts"), "secret(1);\n"); const f = repo({ "sub/c.ts": "y\n" }); rmSync(join(f, "sub"), { recursive: true }); symlinkSync(o, join(f, "sub")); git(f, "update-index", "--assume-unchanged", "sub/c.ts"); s("linked folder outside, assume-unchanged", size(f));
