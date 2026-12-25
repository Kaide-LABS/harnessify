// Own conflict cases, each with another personal git setting. The setting stands in the person's .gitconfig (HOME) while git merges AND while the tool measures.
//   NEW=<tool> node mine.mjs        WHERE=project puts it in the repository instead
import { execFileSync, spawnSync } from "node:child_process"; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const TOOL = process.env.NEW, project = process.env.WHERE === "project", made = [];
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), "rr-"))); made.push(d); return d; };
const fn = (n, t) => Array.from({ length: n }, (_, i) => `function ${t}${i}(x) {\n  if (!x) {\n    return null;\n  }\n  return ${t}v(${i});\n}\n`).join("");
function run({ cfg, how, base, feat, main, end }, set) {
  const home = tmp(), d = tmp();
  const text = "[user]\n\tname = t\n\temail = t@example.invalid\n" + (set && !project ? cfg : "");
  writeFileSync(join(home, ".gitconfig"), text);
  const env = { PATH: process.env.PATH, HOME: home, XDG_STATE_HOME: join(home, "s"), XDG_CONFIG_HOME: join(home, "c"), HFY_LIMIT: "1", GIT_CONFIG_NOSYSTEM: "1", GIT_EDITOR: "true", LANG: "C.UTF-8" };
  const git = (...a) => execFileSync("git", a, { cwd: d, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const save = (t, m = "c") => { writeFileSync(join(d, "a.ts"), t); git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", m); };
  git("init", "-q", "-b", "main"); if (set && project) writeFileSync(join(d, ".git/config"), readFileSync(join(d, ".git/config"), "utf8") + cfg);
  save(base); git("checkout", "-q", "-b", "feat"); save(feat, "feat"); git("checkout", "-q", "main"); save(main, "main"); git("checkout", "-q", "feat");
  const hfy = (...a) => { const r = spawnSync(process.execPath, ["--no-warnings", join(TOOL, "src/limit/cli.ts"), ...a, "--repo", d], { env, encoding: "utf8" }); try { return JSON.parse(r.stdout); } catch { return { error: `exit ${r.status}: ${r.stderr.trim().slice(0, 150)}` }; } };
  const s = hfy("start", "--task", "t", "--units", "9000", "--kind", "feature"); if (s.error) return s.error;
  let clash = false; try { git(...how); } catch { clash = true; }
  if (!clash) return "NO CONFLICT";
  writeFileSync(join(d, "a.ts"), end); git("add", "-A");
  if (how[0] === "merge") git("commit", "-q", "--no-edit"); else if (how[0] === "rebase") git("rebase", "--continue"); else git("cherry-pick", "--continue");
  const c = hfy("check"); return c.error ?? c.counted - c.fetched;
}
const a = fn(20, "a"), p = fn(20, "p"), me = fn(6, "me"), th = fn(10, "th"), own = fn(40, "own"), M = ["merge", "-q", "--no-edit", "main"], R = ["rebase", "-q", "main"];
const std = { base: a, feat: a + p + me, main: a + p + th }, both = a + p + me + th;
const crlf = (t) => t.replaceAll("\n", "\r\n");
// 810 and 854: what control.mjs gives for deleting the same functions with no merge at all.
const cases = [
  ["merge.conflictStyle=diff3", "merge, both kept, 40 own", { ...std, cfg: "[merge]\n\tconflictStyle = diff3\n", how: M, end: both + own }, 920],
  ["merge.conflictStyle=diff3", "rebase, both kept, 40 own", { ...std, cfg: "[merge]\n\tconflictStyle = diff3\n", how: R, end: both + own }, 920],
  ["merge.conflictStyle=zdiff3 + rerere", "merge, main's first", { ...std, cfg: "[merge]\n\tconflictStyle = zdiff3\n[rerere]\n\tenabled = true\n\tautoUpdate = true\n", how: M, end: a + p + th + me + own }, 920],
  ["diff.algorithm=histogram", "merge, own in the middle", { ...std, cfg: "[diff]\n\talgorithm = histogram\n", how: M, end: a + own + p + me + th }, 920],
  ["diff.algorithm=patience + indentHeuristic off", "rebase, nothing own", { ...std, cfg: "[diff]\n\talgorithm = patience\n\tindentHeuristic = false\n", how: R, end: both }, 0],
  ["core.autocrlf=true, diff3", "merge, Windows line ends in the work tree", { base: crlf(a), feat: crlf(std.feat), main: crlf(std.main), cfg: "[core]\n\tautocrlf = true\n\tsafecrlf = false\n[merge]\n\tconflictStyle = diff3\n", how: M, end: crlf(both + own) }, 920],
  ["core.whitespace + apply.whitespace=fix, diff3", "merge, file new since a one-line base", { base: "x(0);\n", feat: "x(0);\n" + p + me, main: "x(0);\n" + p + th, cfg: "[core]\n\twhitespace = trailing-space,tab-in-indent\n[apply]\n\twhitespace = fix\n[merge]\n\tconflictStyle = diff3\n", how: M, end: "x(0);\n" + p + me + th + own }, 920],
  ["diff.renames=copies, merge.renames=false, diff3", "rebase --apply", { ...std, cfg: "[diff]\n\trenames = copies\n[merge]\n\trenames = false\n\tconflictStyle = diff3\n[rebase]\n\tbackend = apply\n", how: R, end: both + own }, 920],
  ["i18n UTF-16 log, log.showSignature, color.ui=always, diff3", "merge", { ...std, cfg: "[i18n]\n\tlogOutputEncoding = UTF-16\n[log]\n\tshowSignature = true\n[color]\n\tui = always\n[merge]\n\tconflictStyle = diff3\n", how: M, end: both + own }, 920],
  ["diff.external, merge driver, pager, diff3", "merge, only mine kept", { ...std, cfg: "[diff]\n\texternal = false\n[core]\n\tpager = false\n[merge]\n\tconflictStyle = diff3\n\tdefault = text\n", how: M, end: std.feat + own }, 810],
  ["diff.context=0, interHunkContext=50, noprefix, diff3", "merge, only main's kept", { ...std, cfg: "[diff]\n\tcontext = 0\n\tinterHunkContext = 50\n\tnoprefix = true\n[merge]\n\tconflictStyle = diff3\n", how: M, end: std.main + own }, 854],
  ["merge.conflictStyle=diff3 written in capitals, ff=false, log=true", "merge, a line each", { base: a, feat: a + p + "x(1);\n", main: a + p + "y(2);\n", cfg: "[MERGE]\n\tCONFLICTSTYLE = diff3\n\tff = false\n\tlog = true\n", how: M, end: a + p + "x(1);\ny(2);\n" + own }, 920],
];
let n = 0, far = 0;
for (const [name, what, c, want] of cases) { n++; const plain = run(c, false), got = run(c, true); const off = typeof got !== "number" || Math.abs(got - want) > 1; if (off) far++;
  console.log(got === want ? "right" : off ? "WRONG" : "+1   ", String(n).padStart(2), `${name} | ${what} | true ${want} | given ${got} | without the setting ${plain}`); }
console.log(`${n - far} of ${n} right or one unit too many`);
