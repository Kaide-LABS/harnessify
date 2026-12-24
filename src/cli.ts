#!/usr/bin/env -S node --no-warnings
// hfy index | update | pack "<query>" --budget N | fetch E3 | fetch path:10-40 | stats
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";
import { fetchEvidence } from "./fetch.ts";

const argv = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? (argv[i + 1] as string) : fallback;
};
const has = (name: string): boolean => argv.includes(`--${name}`);
const cmd = argv[0];
const repo = flag("repo", process.cwd());
const positional = argv.slice(1).filter((a, i, all) => !a.startsWith("--") && !(i > 0 && (all[i - 1] as string).startsWith("--") && !["--json", "--no-grep"].includes(all[i - 1] as string)));

function usage(): never {
  console.error('usage: hfy index|update [--repo DIR] | pack "<query>" [--budget 8000] [--no-grep] [--json] | fetch <E3|path:10-40> [--pack N] | stats');
  process.exit(2);
}

if (cmd === undefined) usage();
const ix = new HfyIndex(repo, flag("db", process.env.HFY_DB ?? `${repo}/.hfy/index.db`));
try {
  if (cmd === "index" || cmd === "update") {
    const s = ix.update();
    console.log(JSON.stringify({ ...s, scanMs: Math.round(s.scanMs), workMs: Math.round(s.workMs), totalMs: Math.round(s.totalMs) }));
  } else if (cmd === "pack") {
    const q = positional.join(" ");
    if (q === "") usage();
    if (!has("no-update")) ix.update();
    const p = buildPack(ix, q, { budget: Number(flag("budget", "8000")), grep: !has("no-grep") });
    if (has("json")) console.log(JSON.stringify({ packId: p.packId, weak: p.weak, notFound: p.notFound, items: p.items.map(({ lines: _l, ...r }) => r) }, null, 1));
    else process.stdout.write(p.text);
  } else if (cmd === "fetch") {
    const spec = positional[0];
    if (spec === undefined) usage();
    const r = fetchEvidence(ix, spec, has("pack") ? Number(flag("pack", "0")) : undefined);
    process.stdout.write(r.text);
    process.exitCode = r.status === "STALE" ? 3 : 0;
  } else if (cmd === "stats") {
    console.log(JSON.stringify({ files: ix.totalFiles(), chunks: ix.totalChunks(), dbBytes: ix.dbBytes() }));
  } else usage();
} finally {
  ix.close();
}
