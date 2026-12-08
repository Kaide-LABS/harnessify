import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryEventSink } from "../osa/events.ts";
import { CrosscheckVerdictSchema, TARGET_CLAIMS, crossCheckReport, fitVerdict } from "./crosscheck.ts";
import type { CrosscheckInput } from "./crosscheck.ts";

const claim = (n: number, status = "supported"): Record<string, string> => ({ claim: `claim ${String(n)}`, status, note: "n" });
const reply = (claims: unknown[]): Record<string, unknown> => ({ verdict: "issues", summary: "s", claims });

test("a reply within the limits is unchanged", () => {
  const raw = reply([claim(1), claim(2, "unsupported")]);
  assert.deepEqual(fitVerdict(raw), { value: raw, dropped: 0 });
});

test("past the target only supported claims are dropped; every problem claim is kept, in order", () => {
  const raw = reply([...Array.from({ length: 70 }, (_, i) => claim(i)), claim(100, "contradicted"), claim(101, "unverifiable")]);
  const r = fitVerdict(raw);
  const claims = CrosscheckVerdictSchema.parse(r.value).claims;
  assert.equal(claims.length, TARGET_CLAIMS);
  assert.equal(r.dropped, 12);
  assert.deepEqual(claims.slice(-3).map((c) => c.claim), ["claim 57", "claim 100", "claim 101"]);
});

test("more problem claims than the target are all kept", () => {
  const raw = reply([...Array.from({ length: 80 }, (_, i) => claim(i, "unsupported")), claim(200)]);
  const r = fitVerdict(raw);
  assert.equal(CrosscheckVerdictSchema.parse(r.value).claims.length, 80);
  assert.equal(r.dropped, 1);
});

test("over-long text is cut with a visible marker", () => {
  const r = fitVerdict({ verdict: "pass", summary: "x".repeat(2000), claims: [{ claim: "y".repeat(900), status: "supported", note: "z".repeat(900) }] });
  const v = CrosscheckVerdictSchema.parse(r.value);
  assert.equal(v.summary.length, 1500);
  assert.match(v.claims[0]?.claim ?? "", /\[cut\]$/);
  assert.equal(v.claims[0]?.note.length, 800);
});

test("a malformed reply is left for the schema to refuse", () => {
  assert.equal(CrosscheckVerdictSchema.safeParse(fitVerdict({ verdict: "pass", summary: "s", claims: "none" }).value).success, false);
  assert.equal(CrosscheckVerdictSchema.safeParse(fitVerdict(reply([claim(1, "maybe")])).value).success, false);
});

test("a 90-claim reply passes the check on the first attempt and records what was dropped", async () => {
  let calls = 0;
  const textCall = (async () => {
    calls++;
    return { outcome: { ok: true, text: JSON.stringify(reply(Array.from({ length: 90 }, (_, i) => claim(i, i === 89 ? "unsupported" : "supported")))), failure: null } };
  }) as unknown as CrosscheckInput["textCall"];
  const events = new MemoryEventSink();
  const r = await crossCheckReport({ reportMd: "r", researcher: "claude-code", reviewer: "opencode-cli", reviewerHasWebSearch: false, textCall, cwd: ".", timeoutMs: 1000, events });
  assert.equal(calls, 1);
  assert.deepEqual(r.flagged.map((c) => c.claim), ["claim 89"]);
  const ev = events.events.find((e) => e.event === "research_crosscheck")?.data;
  assert.equal(ev?.["claimsChecked"], 90);
  assert.equal(ev?.["supportedClaimsDropped"], 30);
});
