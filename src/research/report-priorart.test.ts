import { test } from "node:test";
import assert from "node:assert/strict";
import type { Outline } from "../domain/research.ts";
import type { PriorArtRepo, PriorArtResult } from "./github-lookup.ts";
import { compileReport } from "./report.ts";

const outline = { topic: "t", items: [], execution: { timeRange: "now" } } as unknown as Outline;
const docs = { sources: [], uncovered: [] } as never;

const repo = (i: number, description: string): PriorArtRepo => ({
  fullName: `o/r${String(i)}`,
  description,
  stars: 10,
  language: "TypeScript",
  url: `https://github.com/o/r${String(i)}`,
  updatedAt: "2026-01-01T00:00:00Z",
  license: "MIT",
  readmeExcerpt: null,
  keyFiles: [],
});

const priorArt = (repos: PriorArtRepo[]): PriorArtResult => ({ queries: [], repos, summary: null, notes: [], problems: [] });

const render = (p: PriorArtResult): string => compileReport({ outline, outcomes: [], docs, academic: null, priorArt: p, generatedAt: "2026-01-01T00:00:00Z", researcher: "test" });

const section = (md: string): string => md.slice(md.indexOf("## Prior art"), md.indexOf("## Open uncertainties"));

test("a normal prior-art list renders exactly as before", () => {
  const md = render(priorArt([repo(1, "one"), repo(2, "two")]));
  assert.equal(section(md), "## Prior art\n\n- [o/r1](https://github.com/o/r1) -- 10 stars, TypeScript, licence MIT. one\n- [o/r2](https://github.com/o/r2) -- 10 stars, TypeScript, licence MIT. two\n\n");
});

test("a prior-art section longer than 8000 characters is cut, says how much was left out, and the rest of the report is kept", () => {
  const long = "d".repeat(300);
  const md = render(priorArt(Array.from({ length: 40 }, (_, i) => repo(i + 1, long))));
  const s = section(md);
  assert.ok(s.length <= 8000, `section is ${String(s.length)} characters`);
  assert.match(s, /o\/r1\]/);
  assert.doesNotMatch(s, /o\/r40\]/);
  assert.match(s, /left out/);
  assert.match(s, /\d+ characters/);
  assert.match(md, /## Open uncertainties/);
});
