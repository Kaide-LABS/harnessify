// C1: what others wrote is moved in every way, after every way of taking it in. True size known by hand.  NEW=.. OLD=.. node moves.mjs PART PARTS
import { appendFileSync, readFileSync, renameSync } from "node:fs"; import { join } from "node:path"; import { NEW, OLD, git, put, commit, repo, tmp, task, code } from "./kit.mjs";
const [part, parts] = process.argv.slice(2).map(Number), P = join, mv = (d, a, b) => renameSync(P(d, a), P(d, b)), add = (d, f, t) => appendFileSync(P(d, f), t);
const TH = code(60, "th"), Q = code(30, "q"), A = code(40, "a"), MINE = { "mine.ts": code(20, "m") }; // 160
const m = (d) => put(d, MINE);
const drop = (d, f, t) => { const s = readFileSync(P(d, f), "utf8"); if (!s.includes(t)) throw new Error("not there"); put(d, { [f]: s.replace(t, "") }); };
const works = {
  "file renamed": [160, (d) => { mv(d, "lib/th.ts", "moved.ts"); m(d); }],
  "folder renamed": [160, (d) => { mv(d, "lib", "core"); m(d); }],
  "file moved twice": [160, (d) => { mv(d, "lib/th.ts", "one.ts"); mv(d, "one.ts", "two.ts"); m(d); }],
  "moved, committed, moved again": [160, (d) => { mv(d, "lib/th.ts", "one.ts"); commit(d); mv(d, "one.ts", "two.ts"); m(d); }],
  "moved and changed": [200, (d) => { mv(d, "lib/th.ts", "one.ts"); add(d, "one.ts", code(5, "n")); m(d); }],
  "part to a new file": [160, (d) => { drop(d, "lib/th.ts", code(30, "th", 30)); put(d, { "half.ts": code(30, "th", 30) }); m(d); }],
  "part to an existing file": [160, (d) => { drop(d, "lib/th.ts", code(30, "th", 30)); add(d, "b.ts", code(30, "th", 30)); m(d); }],
  "part of a file both have, to an existing file": [160, (d) => { drop(d, "a.ts", Q); add(d, "b.ts", Q); m(d); }],
  "part moved twice": [160, (d) => { drop(d, "a.ts", Q); add(d, "b.ts", Q); commit(d); drop(d, "b.ts", Q); put(d, { "c.ts": Q }); m(d); }],
  "part moved, indented and changed": [200, (d) => { drop(d, "a.ts", Q); put(d, { "c.ts": Q.replace(/^/gm, "  ").trimEnd() + "\n" + code(5, "n") }); m(d); }],
  "file both have, renamed": [160, (d) => { mv(d, "a.ts", "z.ts"); m(d); }],
  "copied, not moved": [160 + 480, (d) => { put(d, { "copy.ts": TH }); m(d); }],
};
const far = (go) => ({ far: true, go });
const ways = {
  merge: { go: (d) => git(d, "merge", "-q", "--no-edit", "main") }, rebase: { go: (d) => git(d, "rebase", "-q", "main") },
  "pull --no-rebase": far((d) => git(d, "pull", "-q", "--no-rebase", "--no-edit", "origin", "main")), "pull --rebase": far((d) => git(d, "pull", "-q", "--rebase", "origin", "main")),
  "merge --no-commit": { go: (d) => git(d, "merge", "-q", "--no-commit", "--no-ff", "main") },
  "merge with a conflict": { clash: true, go: (d) => { try { git(d, "merge", "-q", "--no-edit", "main"); throw new Error("no conflict"); } catch (e) { if (e.message === "no conflict") throw e; } put(d, { "k.ts": "const k = 3;\nconst ours = 1;\n" }); git(d, "add", "-A"); git(d, "commit", "-q", "--no-edit"); } },
  "squash (named limit)": { go: (d) => { git(d, "merge", "-q", "--squash", "main"); commit(d); } },
};
let n = 0;
for (const [way, w] of Object.entries(ways)) for (const [work, [want, act]] of Object.entries(works)) {
  if (n++ % parts !== part) continue;
  try {
    const dir = repo({ "a.ts": A, "b.ts": code(10, "b"), "k.ts": "const k = 1;\n" }); let o = dir;
    if (w.far) { const f = tmp(); git(f, "init", "-q", "--bare", "-b", "main"); git(dir, "remote", "add", "origin", f); git(dir, "push", "-q", "origin", "main"); o = tmp(); git(o, "clone", "-q", f, "."); }
    git(dir, "checkout", "-qb", "feat"); commit(dir, { "x.ts": code(5, "x"), ...(w.clash ? { "k.ts": "const k = 2;\nconst ours = 1;\n" } : {}) });
    const theirs = () => { if (!w.far) git(dir, "checkout", "-q", "main"); commit(o, { "lib/th.ts": TH, "lib/u.ts": code(20, "u"), "a.ts": Q + A, ...(w.clash ? { "k.ts": "const k = 3;\n" } : {}) }); if (w.far) git(o, "push", "-q", "origin", "main"); else git(dir, "checkout", "-q", "feat"); };
    if (!w.far) theirs();
    const [now, old] = [task(NEW, dir), task(OLD, dir)];
    if (w.far) theirs();
    w.go(dir); act(dir);
    for (const state of ["uncommitted", "committed"]) {
      if (state === "committed") commit(dir);
      const r = now(), b = old(), untrue = r.own > want && /brought in .* is not in this/.test(r.summary);
      console.log(`${r.own === want && !r.stops.length ? "ok   " : way.startsWith("squash") ? "named" : r.own > want ? "LARGE" : "SMALL"} | ${way} | ${work} | ${state} | true ${want} | now ${r.own} | before ${b.own} | ${r.stops}${untrue ? " UNTRUE TEXT" : ""}`);
    }
  } catch (e) { console.log(`ERROR | ${way} | ${work} | ${e.message.slice(0, 300)}`); }
}
