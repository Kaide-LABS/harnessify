// node runs-full.mjs <src> <KB> <lex|chunk> <languages,comma> : total and slowest
import { pathToFileURL } from "node:url"; const [src, kb, what, langs] = process.argv.slice(2);
const { lex } = await import(pathToFileURL(`${src}/lexer.ts`).href), { chunkFile } = await import(pathToFileURL(`${src}/chunker.ts`).href);
const P = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~aR0 \n\t\r".split("").concat(["é"]); const N = kb * 1000, slow = []; let n = 0; const T = performance.now();
const f = what === "lex" ? lex : chunkFile;
for (const e of langs.split(",")) for (const a of P) for (const b of [""].concat(P)) { if (a === b) continue; const u = a + b; for (const tail of b ? ["\""] : ["", "\"", "a"]) for (const cut of what === "chunk" ? [0, 480] : [0]) { let x = (e === "php" ? "<?php " : "") + u.repeat(N / u.length) + tail; if (cut) x = x.replace(/[^]{480}/g, "$&\n"); const t = performance.now(); f(`a.${e}`, x); const d = performance.now() - t; n++; slow.push([d, `${e} ${JSON.stringify(u)}${tail ? " then " + JSON.stringify(tail) : ""}${cut ? " in lines" : ""}`]); } }
slow.sort((a, b) => b[0] - a[0]); console.log(langs, what, `${n} samples in ${((performance.now() - T) / 1000).toFixed(1)} s; slowest: ` + slow.slice(0, 6).map(([d, s]) => `${s} ${d.toFixed(0)} ms`).join(" | "));
