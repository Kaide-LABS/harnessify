// Ordinary commits, played as tasks without a merge, measured by two versions. Everything they give must be the same.
//   node ordinary.mjs NEW OLD PROJECT COUNT WORKDIR
import { execFileSync } from "node:child_process"; import { mkdirSync, writeFileSync } from "node:fs"; import { basename, join } from "node:path"; import { createHash } from "node:crypto"; import { pathToFileURL } from "node:url";
const [now, old, project, count, work] = process.argv.slice(2);
const load = async (t) => ({ ...(await import(pathToFileURL(join(t, "src/limit/tree.ts")).href)), ...(await import(pathToFileURL(join(t, "src/limit/measure.ts")).href)) }), V = [await load(now), await load(old)];
mkdirSync(work, { recursive: true }); const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "gc.auto=0", ...a], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init", "-q"); writeFileSync(join(work, ".git/objects/info/alternates"), join(project, ".git/objects") + "\n");
const all = execFileSync("git", ["-C", project, "log", "--no-merges", "--min-parents=1", "--format=%H"], { encoding: "utf8", maxBuffer: 1 << 28 }).trim().split("\n");
const files = new Map(), store = { put: (b) => { const h = createHash("sha256").update(b).digest("hex"); files.set(h, b); return h; }, get: (h) => files.get(h) };
const step = Math.max(1, all.length / Number(count)); let same = 0, n = 0, units = 0;
for (let k = 0; Math.floor(k) < all.length && n < Number(count); k += step, n++) {
  const sha = all[Math.floor(k)]; git("checkout", "-q", "-f", "-B", "feat", `${sha}^`); git("clean", "-qfdx");
  const starts = V.map((v) => v.takeBaseline(v.placeOf(work), store, "/nowhere", () => false));
  git("reset", "-q", "--hard", sha); if (n % 2) git("reset", "-q", "--soft", `${sha}^`); // every second one is left uncommitted
  const [a, b] = V.map((v, i) => { const c = v.changesSince(v.placeOf(work), starts[i], store, "/nowhere"), m = v.measure(c); units += i ? 0 : m.counted; return JSON.stringify([m, c.notes, c.own]); });
  if (a === b) same++; else console.log(`DIFFERENT | ${basename(project)} | ${sha.slice(0, 9)} | ${JSON.parse(a)[0].counted} now, ${JSON.parse(b)[0].counted} before | findings ${JSON.stringify(JSON.parse(a)[0].findings).slice(0, 300)} / ${JSON.stringify(JSON.parse(b)[0].findings).slice(0, 300)}`);
}
console.log(`${basename(project)} commits ${n} same ${same} units ${units}`);
