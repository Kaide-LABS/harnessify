// The second look: after its picks the scout is shown more of the same files and may add lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Ask } from "./back.ts";
import { WIDE, answer, bench, honest, isAgain, isPicks, live, pick, project, seen } from "./findkit.ts";
import type { Seen } from "./findkit.ts";
import { join } from "node:path";
import { finding, served } from "./layer.ts";
import { layer } from "./state.ts";

/** One long file that holds the words of the question in one function; the others of its functions share no word with it, so they are not on the first list. */
const other = (n: number, more = ""): string => `export function part${n}(x) {\n${Array.from({ length: 8 }, (_, i) => `  x.apple${n}_${i} = ${i};\n`).join("")}${more}  return x;\n}\n\n`;
const LONG = `${Array.from({ length: 30 }, (_, i) => other(i)).join("")}export function renewNow(session) {\n  // a session is renewed before it runs out\n  return part40(session);\n}\n\n${Array.from({ length: 30 }, (_, i) => other(i + 40)).join("")}`;
const files = () => project({ "src/long.js": LONG });
/** Picks `renewNow` in the long file; the second look is answered by the test. */
const scout = (by: (picks: Seen[], more: Seen[], prompt: string) => unknown): Ask => (p, ms) => {
  if (isAgain(p)) return answer(by(numbered(p, "pick"), seen(p), p));
  if (!isPicks(p)) return honest()(p, ms);
  const s = seen(p).find((x) => x.path === "src/long.js" && x.lines.some((l) => l.includes("renewNow(")))!;
  const at = s.from + s.lines.findIndex((l) => l.includes("renewNow("));
  return answer({ parts: [{ part: "a", picks: [{ piece: s.n, from: at, to: at + 3, anchor: "renewNow" }] }] });
};
const numbered = (p: string, what: string): Seen[] => seen(p.slice(0, p.search(/^piece 1: /m)).replaceAll(`\n${what} `, "\npiece "));

test("the scout sees more of the files it picked from, only what it has not seen, within 10,000 bytes, and what it adds is shown", async () => {
  const b = bench(files());
  let first: Seen[] = [];
  let picks: Seen[] = [];
  let more: Seen[] = [];
  const ask = scout((had, s, p) => ((picks = had), (more = s), assert.ok(p.includes(`question: ${WIDE}\n`)), { add: [pick(s.find((x) => x.lines.some((l) => l.includes("part40(x)")))!)] }));
  const { r, text } = await b.go(WIDE, (p, ms) => (isPicks(p) && (first = seen(p)), ask(p, ms)));
  assert.equal(b.calls.length, 3);
  assert.ok(picks.length === 1 && picks[0]!.lines.some((l) => l.includes("renewNow(")));
  assert.ok(more.length > 0 && more.every((p) => p.path === "src/long.js"));
  for (const p of more) assert.ok(!first.some((f) => f.path === p.path && f.from <= p.from && p.to <= f.to), `lines ${p.from}-${p.to} were shown before`);
  assert.ok(more.reduce((n, p) => n + Buffer.byteLength(p.lines.join("\n")), 0) <= 10_000);
  assert.ok(more.some((p) => p.to < picks[0]!.from) && more.some((p) => p.from > picks[0]!.to), "both sides of the pick");
  assert.equal(r.scout, "used");
  assert.match(text, /renewNow\(session\)/);
  assert.match(text, /function part40\(x\)/);
  assert.ok(live(b.d.dir, text) > 0);
  assert.equal(r.searched.pieces, first.length + more.length);
});

test("if the second look fails, is late, or makes no sense, the first picks stand and nothing is asked again", async () => {
  const want = (await bench(files()).go(WIDE, scout(() => ({ add: [] })))).r.ranges.map((x) => [x.path, x.from, x.to]);
  assert.equal(want.length, 1);
  for (const said of ["", "no", "{}", '{"add": 3}', '{"add": [3]}', '{"add": null}', { add: [{ piece: 99, from: 1, to: 2, anchor: "part1" }] }, { add: [], drop: [1] }, { drop: [1] }]) {
    const b = bench(files());
    const { r } = await b.go(WIDE, scout(() => said));
    assert.deepEqual([r.scout, r.reason, r.ranges.map((x) => [x.path, x.from, x.to]), b.calls.length], ["used", "", want, 3], JSON.stringify(said));
  }
  const b = bench(files());
  let limit = 0;
  const { r } = await b.go(WIDE, (p, ms) => (isAgain(p) ? ((limit = ms), Promise.reject(new Error("no answer within 4 s"))) : scout(() => "")(p, ms)));
  assert.deepEqual([r.scout, r.reason, r.ranges.map((x) => [x.path, x.from, x.to])], ["used", "", want]);
  assert.ok(limit > 0 && limit <= 4000, `${limit}`);
  assert.equal((await b.go(WIDE, scout(() => ""))).r.path, 1, "kept without it");
});

test("it is left out when nothing was picked, when the files hold nothing new, and when eight ranges are picked", async () => {
  const none = bench(files());
  await none.go(WIDE, (p, ms) => (isPicks(p) ? answer({ parts: [], none: true }) : honest()(p, ms)));
  const small = bench();
  await small.go(WIDE, honest()); // every piece of these files is on the first list
  const full = bench(files());
  await full.go(WIDE, (p, ms) => (isPicks(p) ? answer({ picks: [...seen(p).filter((x) => x.path === "src/long.js").slice(0, 1), ...seen(p).filter((x, i, all) => x.path !== "src/long.js" && all[i - 1]?.path !== x.path)].slice(0, 8).map((x) => pick(x)) }) : honest()(p, ms)));
  assert.deepEqual([none, small, full].map((b) => b.calls.length), [2, 2, 2]);
});

test("an answer is known again as long as the code of both looks is the same", async () => {
  const b = bench(files());
  let more: Seen[] = [];
  const ask = scout((_, s) => ((more = s), { add: [pick(s[0]!)] }));
  const key = (await b.go(WIDE, ask)).r.key;
  assert.equal((await b.go(WIDE, ask)).r.path, 1);
  assert.equal(finding(b.db!, key)!.first!.length, 1);
  b.d.put({ "src/long.js": `// one line more\n${LONG}` }); // it only moved
  assert.equal((await b.go(WIDE, ask)).r.path, 1);
  assert.equal(served(b.ix, b.db!, key)!.fresh, true);
  const seenOnly = /apple\d+_3/.exec(more.at(-1)!.lines.join("\n"))![0]; // a piece that it saw at the second look and did not take
  b.d.put({ "src/long.js": LONG.replace(`${seenOnly} = 3`, `${seenOnly} = 4`) });
  b.ix.update();
  assert.equal(served(b.ix, b.db!, key)!.fresh, false);
  assert.equal((await b.go(WIDE, ask)).r.path, 5);
});

test("secrets are taken out of what the second look sends", async () => {
  const b = bench(project({ "src/long.js": LONG.replace("x.apple40_2 = 2", 'x.password = "Winter-2024-hush"') }));
  let sent = "";
  await b.go(WIDE, scout((_, __, p) => ((sent = p), { add: [] })));
  assert.match(sent, /x\.password = /);
  assert.doesNotMatch(sent, /Winter-2024/);
});

test("a layer made before the second look is taken over, and what it holds stays known", async () => {
  const b = bench();
  await b.go(WIDE, honest());
  b.db!.exec("ALTER TABLE finding DROP COLUMN first");
  layer({ root: b.d.dir, dir: join(b.d.home, "state/hfy/test"), exclude: null } as never).close();
  assert.equal((await b.go(WIDE, honest())).r.path, 1);
});

test("what the second look adds never takes the room of a first pick, not in the stored answer either", async () => {
  // a first pick that nearly fills the budget, and the function right behind it
  const wide = (n: number): string => `export function step${n}(x) {\n${Array.from({ length: 16 }, (_, i) => `  x.pear${n}_${i} = "${"p".repeat(40)}";\n`).join("")}  return x;\n}\n`;
  const big = `export function renewNow(session) {\n  // a session is renewed before it runs out\n${Array.from({ length: 105 }, (_, i) => `  session.plum${i} = "${"q".repeat(50)}";\n`).join("")}  return session;\n}\n`;
  const b = bench(project({ "src/long.js": `${LONG.slice(0, LONG.indexOf("export function renewNow"))}${wide(1)}${big}${wide(2)}${Array.from({ length: 30 }, (_, i) => other(i + 40)).join("")}` }));
  let from = 0;
  let to = 0;
  let asked = 0;
  const ask: Ask = (p, ms) => {
    if (isAgain(p)) {
      const more = seen(p);
      const add = [...more].filter((x) => x.lines.some((l) => /pear[12]_/.test(l)));
      asked = add.length;
      return answer({ add: add.map((x) => pick(x)) });
    }
    if (!isPicks(p)) return honest()(p, ms);
    const s = seen(p).filter((x) => x.path === "src/long.js" && x.lines.some((l) => /renewNow|plum/.test(l)));
    from = Math.min(...s.map((x) => x.from + Math.max(0, x.lines.findIndex((l) => /renewNow|plum/.test(l)))));
    to = Math.max(...s.map((x) => x.from + x.lines.findLastIndex((l) => /plum/.test(l))));
    return answer({ picks: [{ piece: s[0]!.n, from, to, anchor: "renewNow" }] });
  };
  for (const path of [5, 1]) {
    const { r, text } = await b.go(WIDE, ask);
    assert.equal(r.path, path);
    assert.ok(asked > 0 && to - from > 90, `${asked} added, ${from}-${to}`);
    const shown = new Set(r.ranges.flatMap((x) => Array.from({ length: x.to - x.from + 1 }, (_, i) => x.from + i)));
    for (let l = from; l <= to; l++) assert.ok(shown.has(l), `line ${l} of the first pick ${from}-${to} is gone; shown: ${r.ranges.map((x) => `${x.from}-${x.to}`).join()}`);
    assert.equal(shown.size, r.ranges.reduce((n, x) => n + x.to - x.from + 1, 0), "no line twice");
    assert.ok(live(b.d.dir, text) > 0);
  }
});
