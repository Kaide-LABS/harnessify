// One full build in a fresh process, so peak RSS is that build's own. Prints one JSON line.
//   node --no-warnings bench/build-one.ts <repoDir> <dbPath>
import { rmSync } from "node:fs";
import { HfyIndex } from "../src/index.ts";

const [repo, db] = process.argv.slice(2) as [string, string];
for (const e of ["", "-wal", "-shm"]) rmSync(db + e, { force: true });
const cpu0 = process.cpuUsage();
const t0 = performance.now();
const ix = new HfyIndex(repo, db);
const s = ix.update();
const wall = performance.now() - t0;
const cpu = process.cpuUsage(cpu0);
const lines = (ix.db.prepare("SELECT sum(lines) AS l FROM files").get() as { l: number }).l;
ix.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
console.log(JSON.stringify({ repo, wallMs: wall, cpuMs: (cpu.user + cpu.system) / 1000, peakRssMB: process.resourceUsage().maxRSS / 1024, files: s.files, chunks: s.chunks, lines, bytesRead: s.bytesRead, scanMs: s.scanMs, workMs: s.workMs, dbBytes: ix.dbBytes() }));
ix.close();
