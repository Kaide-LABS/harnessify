// Is own code free after a merge? Ordinary work in three languages with the short lines real code has.
//   gross: the own text alone in an empty repository.  fresh: the same work when the task began only after the merge, as with any old code.  NEW=.. OLD=.. node own.mjs PART PARTS
import { appendFileSync, readFileSync, rmSync } from "node:fs"; import { join } from "node:path"; import { NEW, OLD, git, put, commit, repo, copy, tmp, task } from "./kit.mjs";
const [part, parts] = process.argv.slice(2).map(Number);
const langs = {
  ts: (n, t, from = 0) => Array.from({ length: n }, (_, k) => { const i = from + k; return `export function ${t}${i}(x: number) {\n  if (x === null) {\n    return null;\n  }\n  const ${t}v${i} = load${t}(x, ${i});\n  try {\n    save(${t}v${i});\n  } catch (e) {\n    throw e;\n  }\n  return ${t}v${i};\n}\n\n`; }),
  py: (n, t, from = 0) => Array.from({ length: n }, (_, k) => { const i = from + k; return `def ${t}${i}(x):\n    if x is None:\n        return None\n    ${t}v${i} = load_${t}(x, ${i})\n    try:\n        save(${t}v${i})\n    except ValueError:\n        raise\n    return ${t}v${i}\n\n\n`; }),
  go: (n, t, from = 0) => Array.from({ length: n }, (_, k) => { const i = from + k; return `func ${t}${i}(x *Item) error {\n\tif x == nil {\n\t\treturn nil\n\t}\n\t${t}v${i}, err := load${t}(x, ${i})\n\tif err != nil {\n\t\treturn err\n\t}\n\treturn save(${t}v${i})\n}\n\n`; }),
};
let n = 0;
for (const [lang, fn] of Object.entries(langs)) {
  const f = (name) => `${name}.${lang}`, j = (a) => a.join(""), th = fn(20, "th"), mine = fn(10, "own"), old = fn(12, "old"), ext = fn(8, "ext"), same = fn(4, "both");
  const BASE = { [f("a")]: j(old), [f("c")]: j(fn(6, "c")) }, THEIRS = { [f("th")]: j(th), [f("a")]: j([...old.slice(0, 6), ...ext, ...old.slice(6)]) };
  const add = (d, file, t) => appendFileSync(join(d, f(file)), t), M = j(mine);
  // name: [own text, what the task does after the merge, { ours: on its branch before the start, before: in the task before the merge, theirs }]
  const works = {
    "new file": [M, (d) => put(d, { [f("own")]: M })],
    "appended to the merged file": [M, (d) => add(d, "th", M)],
    "put into the middle of the merged file": [M, (d) => put(d, { [f("th")]: j([...th.slice(0, 9), ...mine, ...th.slice(9)]) })],
    "appended to a file both have": [M, (d) => add(d, "a", M)],
    "in between what others added": [M, (d) => put(d, { [f("a")]: j([...old.slice(0, 6), ...ext.slice(0, 4), ...mine, ...ext.slice(4), ...old.slice(6)]) })],
    "both sides had added the same, the task adds it again": [j(same), (d) => put(d, { [f("again")]: j(same) }), { ours: { [f("a")]: j([...old, ...same]) }, theirs: { [f("a")]: j([...old, ...same]), [f("th")]: j(th) } }],
    "both sides had added the same, own code besides": [M, (d) => add(d, "a", M), { ours: { [f("a")]: j([...old, ...same]) }, theirs: { [f("a")]: j([...old, ...same]), [f("th")]: j(th) } }],
    "only short lines, in the merged file": [th[0].split("\n").slice(1, 4).join("\n") + "\n", (d) => add(d, "th", th[0].split("\n").slice(1, 4).join("\n") + "\n")],
    "only short lines, in a file both have": [th[0].split("\n").slice(1, 4).join("\n") + "\n", (d) => add(d, "a", th[0].split("\n").slice(1, 4).join("\n") + "\n")],
    "merged function copied": [th[3], (d) => put(d, { [f("own")]: th[3] })],
    "merged function copied within its file": [th[3], (d) => add(d, "th", th[3])],
    "wrote before the merge, more after": [M, (d) => add(d, "own", j(mine.slice(5))), { before: { [f("own")]: j(mine.slice(0, 5)) } }],
    "before the merge the task wrote what others wrote too, another file": [j([...same, ...mine]), (d) => put(d, { [f("own")]: M }), { before: { [f("dup")]: j(same) }, theirs: { [f("s")]: j(same) } }],
    // from here the task takes merged code out: the README names these
    "merged file written anew": [M, (d) => put(d, { [f("th")]: M })],
    "half of the merged file written anew": [M, (d) => put(d, { [f("th")]: j([...th.slice(0, 10), ...mine]) })],
    "one merged function written anew in place": [mine[0], (d) => put(d, { [f("th")]: j([...th.slice(0, 5), mine[0], ...th.slice(6)]) })],
    "one merged function taken out, written anew elsewhere": [mine[0], (d) => put(d, { [f("th")]: j([...th.slice(0, 5), ...th.slice(6)]), [f("own")]: mine[0] })],
    "one merged function taken out, ten others written elsewhere": [M, (d) => put(d, { [f("th")]: j([...th.slice(0, 5), ...th.slice(6)]), [f("own")]: M })],
    "what others added to a file taken out, own code elsewhere": [M, (d) => put(d, { [f("a")]: j(old), [f("own")]: M })],
    "merged file deleted, own code elsewhere": [M, (d) => { rmSync(join(d, f("th"))); put(d, { [f("own")]: M }); }],
    "a file both have written anew": [M, (d) => put(d, { [f("a")]: M })],
    "a file only the start had written anew (no merged code)": [M, (d) => put(d, { [f("c")]: M })],
  };
  for (const way of ["merge", "pull"]) for (const [work, [text, act, o = {}]] of Object.entries(works)) {
    if (n++ % parts !== part) continue;
    try {
      const g = repo({ "r.md": "x\n" }), gross = task(NEW, g); put(g, { [f("own")]: text });
      const dir = repo(BASE); git(dir, "checkout", "-qb", "feat"); commit(dir, { [f("x")]: j(fn(1, "x")), ...o.ours }); let now, was;
      const start = () => { now = task(NEW, dir); was = task(OLD, dir); }, theirs = o.theirs ?? THEIRS;
      if (way === "merge") { git(dir, "checkout", "-q", "main"); commit(dir, theirs); git(dir, "checkout", "-q", "feat"); start(); if (o.before) commit(dir, o.before); git(dir, "merge", "-q", "--no-edit", "main"); }
      else { const h = tmp(), c = tmp(); git(h, "init", "-q", "--bare", "-b", "main"); git(dir, "remote", "add", "origin", h); git(dir, "push", "-q", "origin", "main"); git(c, "clone", "-q", h, "."); start(); if (o.before) commit(dir, o.before); commit(c, theirs); git(c, "push", "-q", "origin", "main"); git(dir, "pull", "-q", "--no-rebase", "--no-edit", "origin", "main"); }
      const d2 = copy(dir), late = task(NEW, d2); let pre = 0; if (o.before) pre = now().own;
      act(dir); act(d2); const a = now().own, b = was().own, G = gross().own, F = late().own; commit(dir); const a2 = now().own;
      console.log(`${a === G && a2 === G ? "true   " : a < G ? "SMALLER" : "LARGER "} | ${a < F + pre ? "less than a fresh task" : "not less than fresh"} | ${lang} | ${way} | ${work} | true ${G} | now ${a}, committed ${a2} | before ${b} | fresh ${F}${pre ? ` + ${pre}` : ""}`);
    } catch (e) { console.log(`ERROR | ${lang} | ${way} | ${work} | ${e.message.slice(0, 300)}`); }
  }
}
