// Plan 3.3 control: the SAME 50 KB file changed in repos of very different size, many repetitions, median and p90 of the "work" part.
import { cpSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { HfyIndex } from "../src/index.ts";
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const repos = arg("repos", "").split(",").filter(Boolean).map((s) => s.split("=") as [string, string]);
const reps = Number(arg("reps", "21"));
const q = (xs: number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]!;
const body = Array.from({ length: 400 }, (_, i) => `def control_function_${i}(alpha, beta):\n    """Control function number ${i} adds two numbers."""\n    return alpha + beta + ${i}\n`).join("\n");
const out: Record<string, any> = {};
for (const [name, src] of repos) {
  const dir = `/home/user/work/upd/ctl-${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync("/home/user/work/upd", { recursive: true });
  cpSync(src, dir, { recursive: true });
  const db = `/home/user/work/db/ctl-${name}.db`;
  for (const e of ["", "-wal", "-shm"]) rmSync(db + e, { force: true });
  const ix = new HfyIndex(dir, db);
  ix.update();
  writeFileSync(`${dir}/hfy_control_file.py`, body);
  ix.update();
  const work: number[] = [], scan: number[] = [];
  for (let i = 0; i < reps + 3; i++) {
    writeFileSync(`${dir}/hfy_control_file.py`, body + `\n# edit ${i}\ndef edit_${i}():\n    return ${i}\n`);
    const s = ix.update();
    if (i >= 3) { work.push(s.workMs); scan.push(s.scanMs); }
  }
  out[name] = { chunks: ix.totalChunks(), files: ix.totalFiles(), workMedianMs: q(work, 50), workP90Ms: q(work, 90), workMinMs: Math.min(...work), scanMedianMs: q(scan, 50) };
  console.log(name, JSON.stringify(out[name]));
  ix.close();
  rmSync(dir, { recursive: true, force: true });
}
writeFileSync(arg("out", "/home/user/work/out/control33.json"), JSON.stringify(out, null, 1));
