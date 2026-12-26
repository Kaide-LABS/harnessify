// How the free search reached the places that were on no stored list, and what its first words were made of. No model calls.
//   node --no-warnings reach.mjs <work>      writes reach.jsonl (no text of the questions), prints the sums
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { isFound } from "../../../bench/score.ts";
const work = process.argv[2];
const rows = (f) => new Map(readFileSync(new URL(f, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x]));
const compound = (x) => /[a-z0-9][A-Z]|[A-Za-z]_[A-Za-z]|^[A-Z]{2,}_|-/.test(x);
const plainParts = (x) => x.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const words = (pattern) => [...new Set(pattern.replace(/\\[bwsdSWD]/g, " ").match(/[A-Za-z_][A-Za-z0-9_-]{2,}/g) ?? [])].filter((x) => !/^(func|function|def|class|async|public|static|const|export|glob)$/.test(x));
const inRepo = (repo, w, how) => spawnSync("rg", ["-l", ...how, "-F", "--", w, "."], { cwd: join(work, "bare", repo), encoding: "utf8" }).stdout !== "";
const out = [];
const first = { searches: 0, with: 0, names: 0, there: 0 };
const perSet = {};
for (const set of [2, 1]) {
  const TAG = set === 1 ? "-1" : "";
  const F = rows(`free${TAG}.jsonl`), H1 = rows(set === 1 ? "haiku-1.jsonl" : "../find-order-paid-raw/order-1.jsonl"), H2 = set === 1 ? H1 : rows("../find-order-paid-raw/order-2.jsonl");
  for (const q of JSON.parse(readFileSync(join(work, `labels/questions${TAG}.json`), "utf8")).queries.filter((x) => F.has(x.id))) {
    const x = F.get(q.id), steps = x.steps.filter((s) => s.tool);
    const asked = new Set(plainParts(q.query));
    // names in the first turn that are written like code and hold a part that the question does not have: exactly so in the project?
    const names = [...new Set(steps.filter((s) => s.turn === 1 && s.tool === "Grep").flatMap((s) => words(s.input.pattern)))].filter((w) => compound(w) && plainParts(w).some((p) => !asked.has(p)));
    const there = names.filter((w) => inRepo(q.repo, w, ["-w"]));
    first.searches++; first.names += names.length; first.there += there.length; if (there.length > 0) first.with++;
    const p = (perSet[set] ??= { searches: 0, two: 0, names: 0, there: 0 }); p.searches++; p.names += names.length; p.there += there.length; if (there.length > 1) p.two++;
    const haiku = new Set([H1, H2].flatMap((r) => { const t = r.get(q.id).calls.find((c) => /"names"/.test(c.text ?? ""))?.text ?? "{}"; const v = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); return [...(v.names ?? []), ...(v.words ?? [])]; }).map((w) => w.toLowerCase()));
    q.expect.forEach((e, i) => {
      if (isFound(e, H1.get(q.id).list) || isFound(e, H2.get(q.id).list)) return;
      const lines = readFileSync(join(work, "bare", q.repo, e.path), "utf8").split("\n").slice(e.startLine - 1, e.endLine).join("\n");
      const k = steps.findIndex((s) => s.tool === "Read" ? s.input.file_path === e.path && (s.input.offset ?? 1) <= e.endLine && (s.input.offset ?? 1) + (s.input.limit ?? 2000) > e.startLine
        : (s.back ?? "").split("\n").some((l) => { const m = /^(?:(.+?)[:-])?(\d+)[:-]/.exec(l); return m !== null && (m[1] ?? s.input.path) === e.path && Number(m[2]) >= e.startLine && Number(m[2]) <= e.endLine; }));
      const s = steps[k];
      const file = steps.find((t) => t.tool === "Read" ? t.input.file_path === e.path : (t.back ?? "").includes(e.path) || t.input.path === e.path);
      const hit = s?.tool === "Grep" ? words(s.input.pattern).filter((w) => lines.toLowerCase().includes(w.toLowerCase())) : [];
      const fileHit = file?.tool === "Grep" ? words(file.input.pattern).filter((w) => (file.back ?? "").split("\n").some((l) => l.startsWith(e.path) && l.toLowerCase().includes(w.toLowerCase()))) : [];
      out.push({ set, id: q.id, place: i + 1, found: isFound(e, x.ranges), turn: s?.turn ?? null, tool: s?.tool ?? null, words: hit, fileTurn: file?.turn ?? null, fileTool: file?.tool ?? null, fileWords: fileHit, sameFileOnList: [H1, H2].some((r) => r.get(q.id).list.some((p) => p.path === e.path)), haikuSaid: [...hit, ...fileHit].filter((w) => haiku.has(w.toLowerCase())) });
    });
  }
}
writeFileSync(new URL("reach.jsonl", import.meta.url), `${out.map((x) => JSON.stringify(x)).join("\n")}\n`);
for (const x of out) console.log(x.id.padEnd(14), x.place, x.found ? "found" : "-    ", `lines: t${x.turn} ${x.tool} [${x.words}]`, `| file: t${x.fileTurn} ${x.fileTool} [${x.fileWords}]`, x.sameFileOnList ? "| file on list" : "", x.haikuSaid.length > 0 ? `| Haiku said ${x.haikuSaid}` : "");
console.log(JSON.stringify(first), JSON.stringify(perSet));
