// Findings of `hfy find` and `hfy get`: what is served is on the disk now, and a kept answer is dropped when its code changed (SPEC 4.7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Ask } from "./back.ts";
import { GOOD, WIDE, bench, chance, honest, isPicks, live, program, project, seen } from "./findkit.ts";
import { get } from "./find.ts";
import { keyOf } from "./layer.ts";
import { desk } from "./testkit.ts";

test("L-1: after random edits, moves, renames and deletions every printed line is on the disk", async () => {
  const b = bench();
  const by = chance(11);
  let printed = 0;
  const keys = new Set<string>();
  const names = () => (b.ix.db.prepare("SELECT path FROM files WHERE path LIKE 'src/%.js' ORDER BY path").all() as { path: string }[]).map((f) => f.path);
  b.ix.update();
  for (let i = 0; i < 120; i++) {
    const f = names()[by(names().length)] as string;
    const at = join(b.d.dir, f);
    const text = readFileSync(at, "utf8");
    if (i % 6 === 0) renameSync(at, join(b.d.dir, `src/moved${i}.js`));
    else if (i % 6 === 1) writeFileSync(at, `// one more line\n${text}`);
    else if (i % 6 === 2) writeFileSync(at, text.replace(/ttl/g, `ttl${i}`));
    else if (i % 6 === 3) rmSync(at);
    else if (i % 6 === 4) writeFileSync(at, text.split("\n").reverse().join("\n"));
    else b.d.put({ [`src/new${i}.js`]: text, ".gitignore": `private/\n*.env\n/${f}\n` });
    // before the index is told: a key must not be served from memory
    for (const k of [...keys].slice(-6)) printed += live(b.d.dir, get(b.ix, b.db, k, by(2) * 3).text);
    const { r, text: out } = await b.go(`${WIDE} number ${i % 4}`, honest(3));
    printed += live(b.d.dir, out);
    for (const x of r.ranges) keys.add(x.key);
  }
  assert.ok(printed > 1000, `${printed}`);
});

test("a file that changes while the scout is asked is left out, or shown where its lines are now", async () => {
  const b = bench();
  const change = (how: (text: string) => string): Ask => (p, ms) => {
    if (isPicks(p)) for (const s of seen(p).slice(0, 1)) writeFileSync(join(b.d.dir, s.path), how(readFileSync(join(b.d.dir, s.path), "utf8")));
    return honest()(p, ms);
  };
  const moved = await b.go(WIDE, change((t) => `\n\n${t}`));
  assert.match(moved.text, /MOVED: /);
  live(b.d.dir, moved.text);
  const gone = await b.go(`${WIDE} then`, change((t) => t.replace(/session/g, "other")));
  assert.deepEqual([gone.r.stale, gone.r.ranges.length], [1, 1]);
  assert.match(gone.text, /ranges=2 shown=1 .*stale=1/);
  live(b.d.dir, gone.text);
});

test("L-2: get is quick, refuses a file over 2 MB and a key it does not know", async () => {
  const b = bench(project({ "big.js": Array.from({ length: 5000 }, (_, i) => `const n${i} = ${i};`).join("\n") }));
  b.ix.update();
  const times: number[] = [];
  for (let i = 1; i < 200; i++) {
    const t = performance.now();
    assert.equal(get(b.ix, b.db, `big.js:${i}-${i + 9}`, 5).code, 0);
    times.push(performance.now() - t);
  }
  times.sort((x, y) => x - y);
  assert.ok((times[Math.floor(times.length * 0.95)] as number) < (process.platform === "linux" ? 50 : 500), `${times[189]}`);
  b.d.put({ "huge.js": "x\n".repeat(1_100_000) });
  assert.deepEqual([get(b.ix, b.db, "huge.js:1-2", 0).code, get(b.ix, b.db, "Edeadbeef", 0).code, get(b.ix, b.db, "Qdeadbeef0000", 0).code, get(b.ix, b.db, "nonsense", 0).code], [4, 1, 1, 1]);
  assert.match(get(b.ix, b.db, "huge.js:1-2", 0).text, /^STALE huge\.js: the file is larger than 2 MB/);
});

test("L-3, L-5: the same question asks no model and prints the same keys; other words or another order do", async () => {
  const b = bench();
  for (let i = 0; i < 40; i++) {
    const q = `${WIDE} round ${i}`;
    const one = await b.go(q, honest());
    const calls = b.calls.length;
    const two = await b.go(`  ${q.toUpperCase().replaceAll(" ", "  ")} ?`, honest());
    assert.deepEqual([b.calls.length, two.r.ranges, two.r.key], [calls, one.r.ranges, one.r.key]);
    const back = q.split(" ").reverse().join(" ");
    assert.notEqual(keyOf(back), keyOf(q));
    await b.go(back, honest());
    assert.ok(b.calls.length > calls);
  }
});

test("L-4, L-9: new code that the question touches asks again, work elsewhere does not", async () => {
  const b = bench();
  for (let i = 0; i < 20; i++) {
    const q = `${WIDE} turn ${i}`;
    await b.go(q, honest());
    b.d.put({ "src/lone/lone1.js": `export const zebra = ${i};\n`, [`docs/note${i}.md`]: `Unrelated words about gardens, number ${i}.\n` });
    let calls = b.calls.length;
    assert.equal((await b.go(q, honest())).r.path, 1, `${i}: work elsewhere`);
    assert.equal(b.calls.length, calls);
    b.d.put({ [`src/renew${i}.js`]: `export function renewSessionBefore(session) {\n  // session renewed before it runs out, turn ${i}\n  return session;\n}\n` });
    const again = await b.go(q, honest());
    assert.equal(again.r.path, 5, `${i}: new code`);
    assert.equal(b.calls.length, calls + 1, "the names are kept, so only the choice is asked again");
    assert.ok(seen(b.calls.at(-1) as string).some((p) => p.path === `src/renew${i}.js`));
  }
  const d = desk(project());
  program(d, GOOD);
  d.hfy("scout", "on", "--yes");
  assert.match(d.hfy("find", WIDE).stdout, /path=5 .*scout=used/);
  const old = d.hfy("find", WIDE, "--no-update").stdout;
  assert.match(old, /^find - path=4 .*scout=off\n[^]*layer: not checked/);
});

test("L-6: the layer does not grow without end", async () => {
  const b = bench();
  await b.go(WIDE, honest());
  const db = b.db!;
  db.exec(`BEGIN; WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60000)
    INSERT INTO evidence SELECT 'X' || i, 'p', 1, 9, 's', 'r', hex(randomblob(90)), 1, 0, '[]' FROM n;
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000) INSERT INTO finding(qid, question, eids, digest, created, used) SELECT 'X' || i, 'q', '', 'd', 0, ${Date.now() - 1000} FROM n; COMMIT;`);
  const t = performance.now();
  await b.go(`${WIDE} now`, honest());
  assert.ok(performance.now() - t < 10_000);
  const count = (table: string): number => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  assert.ok(count("finding") <= 5000 && count("evidence") <= 30_000);
  assert.equal((await b.go(`${WIDE} now`)).r.path, 1);
});

test("code that changes while the scout chooses is asked again next time, also where only a name led to it", async () => {
  const b = bench();
  const q = `${WIDE} meanwhile`;
  await b.go(q, (p, ms) => {
    if (isPicks(p)) for (const s of seen(p).slice(2)) writeFileSync(join(b.d.dir, s.path), readFileSync(join(b.d.dir, s.path), "utf8").replace("renewed before", "renewed long before"));
    return honest()(p, ms);
  });
  assert.equal((await b.go(q, honest())).r.path, 5);
  assert.equal((await b.go(q, honest())).r.path, 1);
});

test("a layer that another process is writing to does not hold a kept answer back", async () => {
  const b = bench();
  await b.go(WIDE, honest());
  const { DatabaseSync } = await import("node:sqlite");
  const other = new DatabaseSync(join(b.d.home, "state/hfy/test/layer.db"));
  other.exec("BEGIN IMMEDIATE");
  b.db!.exec("PRAGMA busy_timeout=200");
  assert.equal((await b.go(WIDE)).r.path, 1);
  assert.match((await b.go(`${WIDE} new`, honest())).text, /path=5 .*scout=used[^]*not kept/);
  other.exec("ROLLBACK");
  other.close();
});
