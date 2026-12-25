// The first part of a branch was squashed into main, as a server does with a pull request. The task merges main and works on. True size: the own text alone, or the known 8 units a line.
//   NEW=.. OLD=.. node twice.mjs
import { appendFileSync } from "node:fs"; import { join } from "node:path"; import { NEW, OLD, git, put, commit, repo, task, code } from "./kit.mjs";
const real = (n, t) => Array.from({ length: n }, (_, i) => `export function ${t}${i}(x: number) {\n  if (x === null) {\n    return null;\n  }\n  const ${t}v${i} = load${t}(x, ${i});\n  try {\n    save(${t}v${i});\n  } catch (e) {\n    throw e;\n  }\n  return ${t}v${i};\n}\n\n`).join("");
const own = real(40, "own"), g = repo({ "r.md": "x\n" }), gs = task(NEW, g); put(g, { "own.ts": own }); const G = gs().own;
const cases = [];
for (const first of [5, 20, 60]) for (const how of ["squash", "merge commit"]) for (const [where, file] of [["same file", "a.ts"], ["another file", "own.ts"]]) cases.push([`first part ${first} functions, ${how}, 40 own functions in ${where}`, real(first, "p"), how, file, own, G]);
cases.push(["first part 50 plain lines, squash, the same 50 written once more in the same file", code(50, "both"), "squash", "a.ts", code(50, "both"), 400], ["the same, in another file", code(50, "both"), "squash", "again.ts", code(50, "both"), 400], ["first part 50 plain lines, squash, 20 other plain lines in the same file", code(50, "both"), "squash", "a.ts", code(20, "m"), 160]);
// another message, or the same second gives the squashed commit the id of the first one and nothing has parted
for (const [name, part, how, file, text, want] of cases) for (const update of ["merge", "rebase"]) {
  const dir = repo({ "a.ts": code(20, "a") }); git(dir, "checkout", "-qb", "feat"); commit(dir, { "a.ts": code(20, "a") + part });
  git(dir, "checkout", "-q", "main"); if (how === "squash") { git(dir, "merge", "-q", "--squash", "feat"); git(dir, "commit", "-q", "-m", "squashed"); } else git(dir, "merge", "-q", "--no-ff", "--no-edit", "feat"); commit(dir, { "other.ts": code(5, "o") });
  git(dir, "checkout", "-q", "feat"); commit(dir, { "x.ts": "let x = 1;\n" });
  const now = task(NEW, dir), old = task(OLD, dir), older = task(process.env.OLDER, dir); git(dir, update, "-q", ...(update === "merge" ? ["--no-edit"] : []), "main"); appendFileSync(join(dir, file), text);
  const a = now(); console.log(`${a.own === want ? "true   " : a.own < want ? "SMALLER" : "LARGER "} | ${update} | ${name} | true ${want} | now ${a.own} | before ${old().own} | 3c0ea62 ${older().own} | notes ${a.notes}`);
}
