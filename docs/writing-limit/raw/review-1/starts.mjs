// How the time of one measurement splits, and what fewer git starts would give. Reads git objects of this repository only.
//   node --no-warnings starts.mjs REPO N
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
const [repo, n] = process.argv.slice(2);
const G = (args, input = "") => execFileSync("git", ["-C", repo, ...args], { cwd: tmpdir(), input, maxBuffer: 1 << 28 });
const shas = String(G(["log", "--no-merges", `-${n}`, "--format=%H %P", "c1e1351"])).trim().split("\n").map((l) => l.split(" ")).filter((x) => x[1]);
const oidsOf = (raw) => raw.toString("latin1").split("\0").filter((x) => x[0] === ":").flatMap((x) => x.slice(1).split(" ").slice(2, 4)).filter((o) => !/^0+$/.test(o));
const asNow = ([b, a]) => { // the calls of tree.ts, in its order: seven starts
  const trees = [a, b].map((r) => { const t = String(G(["rev-parse", "--verify", "--quiet", "--end-of-options", `${r}^{tree}`])).trim(); G(["ls-tree", "-r", "-z", "--name-only", t]); return t; });
  const oids = oidsOf(G(["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", ...trees]));
  G(["cat-file", "--batch-check"], oids.join("\n") + "\n");
  return G(["cat-file", "--batch"], oids.join("\n") + "\n").length;
};
const go = (args) => new Promise((ok, no) => { const p = spawn("git", ["-C", repo, ...args], { cwd: tmpdir(), stdio: ["ignore", "pipe", "ignore"] }); const out = []; p.stdout.on("data", (d) => out.push(d)); p.on("close", (c) => (c === 0 ? ok(Buffer.concat(out)) : no(new Error(args[0])))); });
const fewer = async ([b, a]) => { // one cat-file kept open for names, sizes and contents; both listings and the comparison side by side: four starts
  const cat = spawn("git", ["-C", repo, "cat-file", "--batch-command"], { cwd: tmpdir(), stdio: ["pipe", "pipe", "ignore"] });
  let buf = Buffer.alloc(0), wake = () => {};
  cat.stdout.on("data", (d) => { buf = Buffer.concat([buf, d]); wake(); });
  const until = async (f) => { for (;;) { const r = f(); if (r !== undefined) return r; await new Promise((r2) => (wake = r2)); } };
  const line = () => until(() => { const i = buf.indexOf(10); if (i < 0) return; const l = String(buf.subarray(0, i)); buf = buf.subarray(i + 1); return l; });
  cat.stdin.write(`info ${a}^{tree}\ninfo ${b}^{tree}\n`);
  const trees = [(await line()).split(" ")[0], (await line()).split(" ")[0]];
  const [, , raw] = await Promise.all([go(["ls-tree", "-r", "-z", "--name-only", trees[0]]), go(["ls-tree", "-r", "-z", "--name-only", trees[1]]), go(["diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", ...trees])]);
  const oids = oidsOf(raw); let total = 0;
  cat.stdin.write(oids.map((o) => `info ${o}\n`).join("")); for (const _ of oids) await line();
  cat.stdin.write(oids.map((o) => `contents ${o}\n`).join(""));
  for (const _ of oids) { const h = await line(); const size = Number(h.split(" ")[2]); await until(() => (buf.length > size ? true : undefined)); buf = buf.subarray(size + 1); total += h.length + size + 2; }
  cat.stdin.end(); await new Promise((r) => cat.on("close", r));
  return total;
};
for (let round = 0; round < 2; round++) {
  let t = performance.now(); const x = shas.map(asNow); const a = performance.now() - t;
  t = performance.now(); const y = []; for (const s of shas) y.push(await fewer(s)); const b = performance.now() - t;
  t = performance.now(); for (const _ of shas) execFileSync(process.execPath, ["-e", "0"]); const c = performance.now() - t;
  console.log(`${shas.length} commits: git as now ${Math.round(a)} ms, with four starts ${Math.round(b)} ms, starting node alone ${Math.round(c)} ms, same bytes read: ${JSON.stringify(x) === JSON.stringify(y)}`);
}
