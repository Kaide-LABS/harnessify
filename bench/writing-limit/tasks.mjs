// The tasks: their start folders, solutions and hidden checks. `node bench/writing-limit/tasks.mjs` proves the precondition of SPEC.md 12.3, without a model.
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, "../..");
/** Outside the repository, not readable for a tested session (session.sh covers it). */
export const WORK = process.env.WL_WORK ?? "/srv/wl";
export const TASKS = JSON.parse(readFileSync(join(HERE, "tasks.json"), "utf8"));
const run = promisify(execFile);
const GIT = ["-c", "user.name=dev", "-c", "user.email=dev@example.invalid", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main"];
export const git = (dir, ...args) => execFileSync("git", [...GIT, ...args], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, HOME: "/nonexistent", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" }, maxBuffer: 1e8 }).trimEnd();

/** The project as every arm gets it: a repository with one commit. */
export function start(id) {
  const dir = join(WORK, "starts", id);
  if (existsSync(dir)) return dir;
  const t = TASKS[id];
  const temporary = `${dir}.${process.pid}`;
  mkdirSync(temporary, { recursive: true });
  if (t.kind === "new") writeFileSync(join(temporary, "README.md"), `# ${t.title}\n`);
  else {
    const archive = join(WORK, `${id}.tgz`);
    execFileSync("curl", ["-sSfL", "-o", archive, t.url]);
    const sum = createHash("sha256").update(readFileSync(archive)).digest("hex");
    if (sum !== t.sha256) throw new Error(`${id}: the archive is not the pinned one`);
    execFileSync("tar", ["xzf", archive, "--strip-components=1", "--no-same-owner", "-C", temporary]);
    for (const f of t.drop) rmSync(join(temporary, f), { recursive: true, force: true });
    if (existsSync(join(HERE, "tasks", id, "start"))) cpSync(join(HERE, "tasks", id, "start"), temporary, { recursive: true });
  }
  writeFileSync(join(temporary, ".gitignore"), "__pycache__/\n.pytest_cache/\nnode_modules/\n");
  git(temporary, "init", "-q");
  git(temporary, "add", "-A");
  git(temporary, "commit", "-q", "-m", "start");
  renameSync(temporary, dir);
  return dir;
}

function edit(dir, file) {
  if (!existsSync(file)) return;
  for (const e of JSON.parse(readFileSync(file, "utf8"))) {
    const text = readFileSync(join(dir, e.file), "utf8");
    if (text.split(e.old).length !== 2) throw new Error(`${file}: an edit of ${e.file} does not fit once`);
    writeFileSync(join(dir, e.file), text.replace(e.old, () => e.new));
  }
}
/** Lays the reference solution, or the careless one, over the start. */
export function solve(id, dir, careless = false) {
  const task = join(HERE, "tasks", id);
  cpSync(join(task, "reference"), dir, { recursive: true });
  edit(dir, join(task, "reference.json"));
  if (careless) edit(dir, join(task, "careless.json"));
}

export async function checks(id, dir) {
  const { stdout } = await run("python3", [join(HERE, "tasks", id, "checks.py"), dir, start(id)], { maxBuffer: 1e8, timeout: 600_000, env: { PATH: process.env.PATH, HOME: "/nonexistent" } });
  return JSON.parse(stdout);
}
/** `hfy-limit measure` against the start; it keeps no state. New files are measured too. */
export const measure = async (dir) => JSON.parse((await run("node", ["--no-warnings", join(REPO, "src/limit/cli.ts"), "measure", "--base", git(dir, "rev-list", "--max-parents=0", "HEAD"), "--repo", dir], { maxBuffer: 1e8 })).stdout);

async function precondition(id) {
  const out = { id };
  for (const careless of [false, true]) {
    const dir = join(WORK, "try", `${id}-${careless}`);
    rmSync(dir, { recursive: true, force: true });
    cpSync(start(id), dir, { recursive: true });
    solve(id, dir, careless);
    const result = await checks(id, dir);
    const m = await measure(dir);
    out[careless ? "careless" : "reference"] = { code_nc: m.code_nc, passed: result.filter((c) => c.pass).length, of: result.length, failed: result.filter((c) => !c.pass).map((c) => `${c.label}:${c.name}`) };
    out.labels = Object.fromEntries(["feature", "error", "edge", "regression"].map((l) => [l, result.filter((c) => c.label === l).length]));
  }
  const { reference: r, careless: c, labels: l } = out;
  out.met = r.passed === r.of && c.failed.some((f) => /^(error|edge):/.test(f)) && c.code_nc < r.code_nc && r.code_nc >= 1000 && r.code_nc <= 9000 && Math.min(l.feature, l.error, l.edge) >= 3;
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = await Promise.all(Object.keys(TASKS).map(precondition));
  for (const o of all) console.log(JSON.stringify(o));
  console.log(`precondition met by ${all.filter((o) => o.met).length} of ${all.length}`);
  process.exitCode = all.every((o) => o.met) ? 0 : 1;
}
