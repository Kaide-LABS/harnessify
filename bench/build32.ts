// Plan 3.2: full build time, CPU, peak memory, index size, lines/s, N runs each, and the log-log slope of build time vs lines.
//   node --no-warnings bench/build32.ts --repos name=dir,... --runs 5 --out file.json
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const runs0 = Number(arg("runs", "5"));
const repos = arg("repos", "").split(",").filter(Boolean).map((s) => { const [n, rest] = s.split("=") as [string, string]; const [d, r] = rest.split(":"); return [n, d, r === undefined ? runs0 : Number(r)] as [string, string, number]; });
const med = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
export function slope(xs: number[], ys: number[]): number {
  const lx = xs.map(Math.log), ly = ys.map(Math.log);
  const mx = lx.reduce((a, b) => a + b, 0) / lx.length, my = ly.reduce((a, b) => a + b, 0) / ly.length;
  return lx.reduce((n, x, i) => n + (x - mx) * (ly[i]! - my), 0) / lx.reduce((n, x) => n + (x - mx) ** 2, 0);
}
if (process.argv[1]?.endsWith("build32.ts")) {
const out: Record<string, any> = {};
for (const [name, dir, runs] of repos) {
  const rs: any[] = [];
  for (let i = 0; i < runs; i++) rs.push(JSON.parse(execFileSync("node", ["--no-warnings", new URL("./build-one.ts", import.meta.url).pathname, dir, `/home/user/work/db/build-${name}.db`], { maxBuffer: 1 << 24 }).toString().trim().split("\n").pop()!));
  const w = rs.map((r) => r.wallMs);
  out[name] = { runs: rs.length, files: rs[0].files, chunks: rs[0].chunks, lines: rs[0].lines, wallMedianS: med(w) / 1000, wallMinS: Math.min(...w) / 1000, wallMaxS: Math.max(...w) / 1000, cpuMedianS: med(rs.map((r) => r.cpuMs)) / 1000, peakRssMB: Math.max(...rs.map((r) => r.peakRssMB)), dbMB: rs[0].dbBytes / 1e6, linesPerSec: rs[0].lines / (med(w) / 1000) };
  console.log(name, JSON.stringify(out[name]));
}
const names = Object.keys(out);
if (names.length >= 3) out._slope = { buildTimeVsLines: slope(names.map((n) => out[n].lines), names.map((n) => out[n].wallMedianS)), n: names.length };
console.log("slope", JSON.stringify(out._slope));
writeFileSync(arg("out", "/home/user/work/out/build32.json"), JSON.stringify(out, null, 1));

}
