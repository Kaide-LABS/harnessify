// The first question when the files outside the index are binary (tar, .gem, .so): 20 files of 4.9 MB.   node binaries.mjs <src dir>
import { mkdtempSync, writeFileSync, rmSync } from "node:fs"; import { randomBytes } from "node:crypto"; import { join } from "node:path"; import { tmpdir } from "node:os"; import { pathToFileURL } from "node:url";
const i = (x) => import(pathToFileURL(`${process.argv[2]}/${x}`).href), { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"); const T = mkdtempSync(join(tmpdir(), "hb-")), R = join(T, "r"); (await import("node:fs")).mkdirSync(R); writeFileSync(join(R, "a.py"), "def target_fn(x):\n    return x\n");
for (let k = 0; k < 20; k++) writeFileSync(join(R, `x${k}.gem`), Buffer.concat([Buffer.from("data.tar.gz\0\0"), randomBytes(4_900_000)]));
for (const w of ["first", "second"]) { const t = performance.now(), ix = new HfyIndex(R, join(T, "db")); ix.update(); const s = buildPack(ix, "what calls target_fn()?", { save: false }).notes[0]; ix.close(); console.log(`${w} question: ${Math.round(performance.now() - t)} ms, ${Math.round(process.resourceUsage().maxRSS / 1024)} MB | ${s.slice(0, 150)}`); }
rmSync(T, { recursive: true });
