import { NEW, git, commit, repo, task, code } from "./kit.mjs";
const d = repo({ "a.ts": code(20, "a") }); git(d, "checkout", "-qb", "feat"); commit(d, { "a.ts": code(20, "a") + code(20, "p") });
git(d, "checkout", "-q", "main"); commit(d, { "a.ts": code(5, "t") + code(20, "a") + code(20, "p") }); git(d, "checkout", "-q", "feat");
import { appendFileSync } from "node:fs"; const c = task(NEW, d); git(d, "merge", "-q", "--no-edit", "main"); git(d, "config", "merge.conflictStyle", "nonsense"); appendFileSync(d + "/a.ts", code(5, "own")); try { console.log(c().own); } catch (e) { console.log(e.message); }
