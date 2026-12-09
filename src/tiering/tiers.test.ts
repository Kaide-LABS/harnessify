import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";

// The tier tooling is plain .mjs under scripts/; load it dynamically so tsc needs no type declarations.
const lib: any = await import(pathToFileURL(join(import.meta.dirname, "..", "..", "scripts", "lib", "tiers.mjs")).href);

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "tiers-"));
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), body);
  }
  return root;
}

const FILES = {
  "src/a/leaf.ts": "export const x = 1;\n",
  "src/a/mid.ts": 'import { x } from "./leaf.ts";\nexport const y = x;\n',
  "src/a/mid.test.ts": 'import { y } from "./mid.ts";\n',
  "src/a/slowA.test.ts": 'import { y } from "./mid.ts";\n',
  "src/b/other.ts": "export const z = 1;\n",
  "src/b/slowB.test.ts": 'import { z } from "./other.ts";\n',
  "src/b/dyn.test.ts": 'await import("./other.ts");\n',
  "src/c/spawn.test.ts": 'const p = "../b/other.ts";\n',
  "src/c/dist.test.ts": 'const p = join("dist", "cli", "main.js");\n',
  "src/cli/main.ts": "export {};\r\n",
  "docs/used.md": "x\n",
  "notes/unused.md": "x\n",
  "src/d/doc.test.ts": 'readFileSync("docs/used.md");\n',
  "package.json": "{}\n",
  "src/e/gold.golden.json": "{}\n",
};
const ALL_SLOW = ["src/a/slowA.test.ts", "src/b/slowB.test.ts", "src/b/dyn.test.ts", "src/c/spawn.test.ts", "src/c/dist.test.ts", "src/d/doc.test.ts"];
const timings: Record<string, number> = { "src/a/mid.test.ts": 0.5 };
for (const f of ALL_SLOW) timings[f] = 60;

function setup() {
  const root = fixture(FILES);
  const files = lib.discoverTests(root);
  const manifest = lib.buildManifest({ files, timings, thresholdSeconds: 10 });
  return { root, files, manifest };
}
const sel = (r: any) => [...r.selected.keys()].sort();

test("manifest: threshold splits fast and slow, override wins, unmeasured is unclassified", () => {
  const files = ["a.test.ts", "b.test.ts", "c.test.ts", "d.test.ts"];
  const m = lib.buildManifest({ files, timings: { "a.test.ts": 1, "b.test.ts": 10, "c.test.ts": 1 }, overrides: { "c.test.ts": "slow" }, thresholdSeconds: 10 });
  assert.equal(m.files["a.test.ts"].tier, "fast");
  assert.equal(m.files["b.test.ts"].tier, "slow");
  assert.equal(m.files["c.test.ts"].tier, "slow");
  assert.equal(m.files["c.test.ts"].reason, "override");
  assert.equal(m.files["d.test.ts"].tier, "slow");
  assert.equal(m.files["d.test.ts"].reason, "unmeasured");
  assert.equal(JSON.stringify(m), JSON.stringify(lib.buildManifest({ files: [...files].reverse(), timings: { "c.test.ts": 1, "b.test.ts": 10, "a.test.ts": 1 }, overrides: { "c.test.ts": "slow" }, thresholdSeconds: 10 })), "deterministic");
});

test("manifest check: an unlisted test file fails, a complete manifest passes, stale entries only warn", () => {
  const { root, files, manifest } = setup();
  assert.deepEqual(lib.checkManifest(manifest, files).unclassified, []);
  writeFileSync(join(root, "src/b/new.test.ts"), "");
  const r = lib.checkManifest(manifest, lib.discoverTests(root));
  assert.deepEqual(r.unclassified, ["src/b/new.test.ts"]);
  rmSync(join(root, "src/b/dyn.test.ts"));
  const r2 = lib.checkManifest(manifest, lib.discoverTests(root));
  assert.deepEqual(r2.stale, ["src/b/dyn.test.ts"]);
  assert.equal(lib.tierOf(manifest, "src/b/new.test.ts"), "slow", "unlisted defaults to the slow/full tier");
});

test("selection: a changed leaf selects the slow tests that transitively import it, not unrelated ones", () => {
  const { root, manifest } = setup();
  const r = lib.selectAffected({ root, changed: ["src/a/leaf.ts"], manifest });
  assert.equal(r.all, false);
  assert.ok(sel(r).includes("src/a/slowA.test.ts"));
  assert.ok(!sel(r).includes("src/b/slowB.test.ts"));
  assert.ok(!sel(r).includes("src/a/mid.test.ts"), "fast tests are not part of the slow selection");
});

test("selection: dynamic imports and path literals are followed; a test that runs dist depends on all src", () => {
  const { root, manifest } = setup();
  const o = lib.selectAffected({ root, changed: ["src/b/other.ts"], manifest });
  assert.deepEqual(sel(o), ["src/b/dyn.test.ts", "src/b/slowB.test.ts", "src/c/dist.test.ts", "src/c/spawn.test.ts"]);
  const d = lib.selectAffected({ root, changed: ["src/cli/main.ts"], manifest });
  assert.ok(sel(d).includes("src/c/dist.test.ts"), "a test that runs dist depends on all of src");
});

test("selection: a changed test file selects itself", () => {
  const { root, manifest } = setup();
  const r = lib.selectAffected({ root, changed: ["src/b/slowB.test.ts"], manifest });
  assert.deepEqual(sel(r), ["src/b/slowB.test.ts"]);
});

test("selection: unmappable files select every slow test and are reported", () => {
  const { root, manifest } = setup();
  for (const f of ["package.json", ".github/workflows/ci.yml", "tsconfig.json", "src/e/gold.golden.json"]) {
    const r = lib.selectAffected({ root, changed: [f], manifest });
    assert.equal(r.all, true, f);
    assert.deepEqual(sel(r), [...ALL_SLOW].sort(), f);
    assert.equal(r.unmappable[0].file, f);
  }
});

test("selection: docs are mapped by path mention; unreferenced docs select nothing; CRLF changed lists work", () => {
  const { root, manifest } = setup();
  assert.deepEqual(sel(lib.selectAffected({ root, changed: ["docs/used.md"], manifest })), ["src/d/doc.test.ts"]);
  const u = lib.selectAffected({ root, changed: ["notes/unused.md"], manifest });
  assert.deepEqual(sel(u), []);
  assert.equal(u.all, false);
  assert.deepEqual(sel(lib.selectAffected({ root, changed: ["src\\b\\slowB.test.ts"], manifest })), ["src/b/slowB.test.ts"]);
});

test("selection: an unclassified test file is always selected", () => {
  const { root, manifest } = setup();
  writeFileSync(join(root, "src/b/new.test.ts"), "");
  const r = lib.selectAffected({ root, changed: [], manifest });
  assert.deepEqual(sel(r), ["src/b/new.test.ts"]);
});

test("sharding: every file lands in exactly one shard, deterministically", () => {
  const { files, manifest } = setup();
  const seen = [1, 2, 3].flatMap((i) => lib.shardFiles(files, manifest, i, 3));
  assert.deepEqual([...seen].sort(), [...files].sort());
  assert.deepEqual(lib.shardFiles(files, manifest, 2, 3), lib.shardFiles(files, manifest, 2, 3));
});
