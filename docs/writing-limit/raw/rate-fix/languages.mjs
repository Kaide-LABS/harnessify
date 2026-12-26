// Units to a line in real projects, language by language, by the rule of src/limit/rate.ts. Reads the files git holds; runs nothing of a project.
//   node --no-warnings languages.mjs REPO_OF_THE_TOOL PROJECT_FOLDER...
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [tool, ...projects] = process.argv.slice(2);
const { rateOf } = await import(pathToFileURL(resolve(tool, "src/limit/rate.ts")).href);
const EXT = [/\.tsx?$/, /\.[cm]?jsx?$/, /\.py$/, /\.go$/, /\.rs$/, /\.java$/, /\.[ch]$/, /\.(cc|cpp|hpp)$/, /\.cs$/, /\.rb$/, /\.php$/, /\.kts?$/, /\.swift$/, /\.(sh|bash)$/];
const by = {};
for (const project of projects) {
  const all = execFileSync("git", ["-C", project, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
  const read = (path) => (lstatSync(join(project, path), { throwIfNoEntry: false })?.isFile() ? readFileSync(join(project, path), "utf8") : null);
  for (const ext of EXT) {
    const r = rateOf(all.filter((p) => ext.test(p)), read);
    if (r.files >= 5 && r.lines >= 500) (by[r.language] ??= []).push([basename(project), r.measured]);
  }
}
for (const [language, list] of Object.entries(by)) {
  const sorted = list.map(([, v]) => v).sort((a, b) => a - b);
  // The quartile by linear steps between the two nearest.
  const q = (p) => { const i = p * (sorted.length - 1); return sorted[Math.floor(i)] + (i % 1) * ((sorted[Math.ceil(i)] ?? 0) - sorted[Math.floor(i)]); };
  console.log(`${language.padEnd(11)} ${String(list.length).padStart(2)} projects, median ${q(0.5).toFixed(1)}, upper quartile ${q(0.75).toFixed(1)}: ${list.map(([p, v]) => `${p} ${v.toFixed(1)}`).join(", ")}`);
}
