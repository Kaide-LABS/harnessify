// WS9 live-run companion: did the spec chain's Ultimate PRD actually differ from what the previous single spec author would have written?
// Re-runs ONLY the old single-author spec step (the pre-chain path) on the SAME locked PRD, research report and documentation sources of a finished run,
// and writes its plan next to the chain's, so the two can be compared. Spends one model call.
//
//   node scripts/spec-compare.ts --repo-dir <dir> [--provider claude-code]       (writes runs/<id>/spec/single-author/PHASE_1_SPEC.md + context.md)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { makeTextCall } from "../src/dispatch/text-call.ts";
import { defaultOsaConfig } from "../src/domain/osa-config.ts";
import { MemoryEventSink } from "../src/osa/events.ts";
import { buildSpecPrompt, parseSpecReply } from "../src/osa/spec.ts";
import type { DocsReport } from "../src/research/docs.ts";
import type { ProviderId } from "../src/domain/run.ts";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const repoDir = arg("repo-dir");
if (repoDir === undefined) throw new Error("--repo-dir is required");
const provider = (arg("provider") ?? "claude-code") as ProviderId;
const runId = readdirSync(`${repoDir}/runs`).find((d) => readdirSync(`${repoDir}/runs/${d}`).includes("baby-prd.md"));
if (runId === undefined) throw new Error("no OSA run in " + repoDir);
const base = `${repoDir}/runs/${runId}`;
const spec = readFileSync(`${base}/spec/PHASE_1_SPEC.md`, "utf8");
const urls = [...new Set((spec.match(/https?:\/\/[^\s)>\]"']+/g) ?? []).map((u) => u.replace(/[.,;]+$/, "")))];
const docs: DocsReport = { sources: urls.slice(0, 20).map((url, i) => ({ title: `source ${String(i + 1)}`, url, itemSlug: "docs" })), covered: [], uncovered: [] };
const prompt = buildSpecPrompt({ prdMarkdown: readFileSync(`${base}/baby-prd.md`, "utf8"), reportMarkdown: readFileSync(`${base}/research/report.md`, "utf8"), flaggedClaims: [], docs });
const events = new MemoryEventSink();
const call = makeTextCall({ events, modelOverrides: { "codex-cli": "gpt-6-luna" } });
const r = await call(provider, { prompt, cwd: repoDir, timeoutMs: 900_000, tier: "research-grade", webSearch: false, modelOverride: null }, "spec");
if (!r.outcome.ok || r.outcome.text === null) throw new Error(`the single author failed: ${r.outcome.failure?.message ?? "no text"}`);
const parsed = parseSpecReply(r.outcome.text);
mkdirSync(`${base}/spec/single-author`, { recursive: true });
writeFileSync(`${base}/spec/single-author/PHASE_1_SPEC.md`, `${parsed.specMd}\n`);
writeFileSync(`${base}/spec/single-author/context.md`, `${parsed.contextMd}\n`);
process.stdout.write(`single author (${provider}): ${String(parsed.totalPhases)} phase(s); spec ${String(parsed.specMd.length)} chars, context ${String(parsed.contextMd.length)} chars -> ${base}/spec/single-author/\n`);
