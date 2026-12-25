// Controls. (1) Cases 10 and 11 without any merge, or with main's lines all different. (2) zero byte places. (3) own pushed commits under i18n settings.
import { NEW, git, put, commit, repo, task, tmp, code } from "./kit.mjs"; import { writeFileSync } from "node:fs"; import { join } from "node:path";
const fn = (n, t) => Array.from({ length: n }, (_, i) => `function ${t}${i}(x) {\n  if (!x) {\n    return null;\n  }\n  return ${t}v(${i});\n}\n`).join("");
const a = fn(20, "a"), p = fn(20, "p"), me = fn(6, "me"), th = fn(10, "th"), own = fn(40, "own");
const say = (n, want, got) => console.log(`${n} | true ${want} | given ${got}`);
{ const d = repo({ "a.ts": a + p + me }), c = task(NEW, d); put(d, { "a.ts": a + p + own }); say("no merge at all: 6 functions deleted, 40 written", 920, c().own); }
{ const d = repo({ "a.ts": a + p + th }), c = task(NEW, d); put(d, { "a.ts": a + p + own }); say("no merge at all: 10 functions deleted, 40 written", 920, c().own); }
for (const where of ["start", "middle", "end"]) for (const style of ["", "diff3"]) { const z = "const z = \"\0\";\n", pad = " ".repeat(9000) + "\n", S = where === "start" ? pad + z : pad, X = where === "end" ? z : "";
  const y = where === "middle" ? fn(10, "p") + z + fn(10, "q") : p, d = repo({ "a.ts": S + a + X }); if (style) git(d, "config", "merge.conflictStyle", style);
  git(d, "checkout", "-qb", "feat"); commit(d, { "a.ts": S + a + y + me + X }); git(d, "checkout", "-q", "main"); commit(d, { "a.ts": S + a + y + th + X }); git(d, "checkout", "-q", "feat");
  const c = task(NEW, d); try { git(d, "merge", "-q", "--no-edit", "main"); } catch {} commit(d, { "a.ts": S + a + y + me + th + own + X }); let g; try { g = c().own; } catch (e) { g = e.message; } say(`zero byte, ${where}, conflict, ${style || "usual style"}`, 920, g); }
for (const k of ["logOutputEncoding", "commitEncoding"]) for (const e of ["", "UTF-16", "UTF-16LE", "UTF-32", "ISO-8859-1", "no-such-code"]) { const srv = tmp(); git(srv, "init", "-q", "--bare", "-b", "main");
  const d = repo({ "a.ts": "1;\n" }); git(d, "remote", "add", "origin", srv); git(d, "push", "-q", "-u", "origin", "main"); const o = tmp(); git(o, "clone", "-q", srv, "o"); commit(join(o, "o"), { "th.ts": code(10, "th") }); git(join(o, "o"), "push", "-q", "origin", "main");
  const c = task(NEW, d); git(d, "pull", "-q", "--no-rebase"); commit(d, { "mine.ts": code(20, "mine") }); git(d, "push", "-q", "origin", "main"); if (e) git(d, "config", `i18n.${k}`, e);
  let g; try { g = c().own; } catch (x) { g = x.message; } say(`pushed own commits, i18n.${k}=${e || "unset"}`, 160, g); }
