// Plan 3.3: incremental update. Copies the repo, builds, then edits N files and times update() split into scan (list+stat+hash movers) and work (chunk+write).
//   node --no-warnings bench/update33.ts --repos name=dir,... --out file.json
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync, mkdirSync, existsSync, utimesSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { HfyIndex } from "../src/index.ts";
import { searchIndex } from "../src/search.ts";
import { isIndexable } from "../src/files.ts";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const repos = arg("repos", "").split(",").filter(Boolean).map((s) => s.split("=") as [string, string]);
const WIDE: Record<string, string> = { express: "lib/express.js", mizan: "mizan/config/fiqh_params.py", caddy: "caddy.go", django: "django/utils/functional.py", vscode: "src/vs/base/common/lifecycle.ts" };
const med = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

function probeText(path: string, i: number): string {
  if (path.endsWith(".py")) return `\n\ndef hfy_probe_${i}():\n    return ${i}\n`;
  if (path.endsWith(".go")) return `\n\nfunc HfyProbe${i}() int {\n\treturn ${i}\n}\n`;
  return `\n\nexport function hfyProbe${i}() {\n  return ${i};\n}\n`;
}

const result: Record<string, any> = {};
for (const [name, src] of repos) {
  const dir = `/home/user/work/upd/${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync("/home/user/work/upd", { recursive: true });
  cpSync(src, dir, { recursive: true });
  const db = `/home/user/work/db/upd-${name}.db`;
  for (const e of ["", "-wal", "-shm"]) rmSync(db + e, { force: true });
  const ix = new HfyIndex(dir, db);
  const full = ix.update();
  const files = execFileSync("git", ["ls-files"], { cwd: dir, maxBuffer: 1 << 28 }).toString().split("\n").filter((p) => /\.(py|js|ts|go)$/.test(p) && isIndexable(p) && !/test|spec|fixtures?|node_modules/i.test(p)).sort();
  const pick = (n: number, offset = 0): string[] => Array.from({ length: n }, (_, i) => files[(offset + Math.floor((i * files.length) / n)) % files.length] as string);
  const allCode = execFileSync("git", ["ls-files"], { cwd: dir, maxBuffer: 1 << 28 }).toString().split("\n").filter((p) => /\.(py|js|ts|go)$/.test(p) && isIndexable(p)).sort();
  // control: one synthetic 20 KB file with the same content in every repo, so "1 changed file" is the same number of bytes everywhere
  const controlPath = "hfy_control_file.py";
  const controlBody = Array.from({ length: 400 }, (_, i) => `def control_function_${i}(alpha, beta):\n    """Control function number ${i} adds two numbers."""\n    return alpha + beta + ${i}\n`).join("\n");
  writeFileSync(`${dir}/${controlPath}`, controlBody);
  ix.update();
  const orig = new Map<string, string>();
  const edit = (paths: string[], tag: number): void => {
    for (const p of paths) { if (!orig.has(p)) orig.set(p, readFileSync(`${dir}/${p}`, "utf8")); writeFileSync(`${dir}/${p}`, readFileSync(`${dir}/${p}`, "utf8") + probeText(p, tag)); }
  };
  const restore = (): void => { for (const [p, t] of orig) writeFileSync(`${dir}/${p}`, t); orig.clear(); };
  const wide = existsSync(`${dir}/${WIDE[name]}`) ? WIDE[name]! : files[0]!;
  const cases: Record<string, { run: () => void; undo: () => void }> = {};
  const pickAll = (n: number, offset = 0): string[] => Array.from({ length: n }, (_, i) => allCode[(offset + Math.floor((i * allCode.length) / n)) % allCode.length] as string);
  cases["control: 1 changed 20 KB file"] = { run: () => edit([controlPath], 31337), undo: restore };
  for (const n of [1, 10, 100]) cases[`${n} changed file${n > 1 ? "s" : ""}`] = { run: () => edit(pick(n, 7), 1000 + n), undo: restore };
  if (allCode.length >= 3000) cases["1000 changed files (branch-switch size)"] = { run: () => edit(pickAll(1000, 3), 5000), undo: restore };
  cases["1 widely imported file"] = { run: () => edit([wide], 7777), undo: restore };
  const delTarget = pick(1, 13)[0]!;
  let delKeep = "";
  cases["1 deleted file"] = { run: () => { delKeep = readFileSync(`${dir}/${delTarget}`, "utf8"); rmSync(`${dir}/${delTarget}`); }, undo: () => writeFileSync(`${dir}/${delTarget}`, delKeep) };
  const renTarget = pick(1, 29)[0]!;
  cases["1 renamed file"] = { run: () => renameSync(`${dir}/${renTarget}`, `${dir}/${renTarget}.renamed${renTarget.slice(renTarget.lastIndexOf("."))}`), undo: () => renameSync(`${dir}/${renTarget}.renamed${renTarget.slice(renTarget.lastIndexOf("."))}`, `${dir}/${renTarget}`) };
  result[name] = { files: full.files, chunks: full.chunks, noChange: undefined as any, cases: {} as Record<string, any> };
  const nc = Array.from({ length: 5 }, () => ix.update());
  result[name].noChange = { scanMs: med(nc.map((s) => s.scanMs)), workMs: med(nc.map((s) => s.workMs)) };
  for (const [cn, c] of Object.entries(cases)) {
    const reps: any[] = [];
    for (let r = 0; r < 3; r++) {
      c.run();
      const s = ix.update();
      reps.push(s);
      c.undo();
      ix.update();
    }
    // sanity: the first edit is searchable
    result[name].cases[cn] = { scanMs: med(reps.map((s) => s.scanMs)), workMs: med(reps.map((s) => s.workMs)), totalMs: med(reps.map((s) => s.totalMs)), changed: reps[0].changed, ms_per_kb_work: reps[0].bytesRead > 0 ? med(reps.map((s) => s.workMs)) / (reps[0].bytesRead / 1024) : null, added: reps[0].added, removed: reps[0].removed, renamed: reps[0].renamed, bytesRead: reps[0].bytesRead };
    console.log(name, cn, JSON.stringify(result[name].cases[cn]));
  }
  edit(pick(1, 7), 4242);
  ix.update();
  result[name].probeFound = searchIndex(ix, name === "mizan" || name === "django" ? "hfy_probe_4242" : "hfyProbe4242").hits.some((h) => /hfy_?probe_?4242/i.test(h.symbol ?? ""));
  restore();
  ix.update();
  ix.close();
  rmSync(dir, { recursive: true, force: true });
}
writeFileSync(arg("out", "/home/user/work/out/update33.json"), JSON.stringify(result, null, 1));
