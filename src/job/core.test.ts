// The text and the count, with made-up results and records. Nothing is started here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEXT, count, lineOf, resultOf, withText } from "./core.ts";

const usage = (n: number) => ({ inputTokens: n, outputTokens: 10 * n, thinkingTokens: 5 * n, cacheCreationInputTokens: 100 * n, cacheReadInputTokens: 1000 * n });
const made = (more: object = {}) => ({ type: "result", subtype: "success", is_error: false, result: "All done.", session_id: "s", total_cost_usd: 0.294, modelUsage: { big: usage(100), small: usage(1) }, ...more });
const answer = (id: string, more: object = {}, model = "big") => JSON.stringify({ type: "assistant", version: "2.1.358", effort: "medium", ...more, message: { id, model, usage: { input_tokens: 2, cache_creation_input_tokens: 30, cache_read_input_tokens: 400, output_tokens: 1 } } });

test("R1: the text is the one of the spec, behind one empty line", () => {
  assert.equal(TEXT, readFileSync(new URL("fixtures/text-a.txt", import.meta.url), "utf8").replaceAll("\r", "").trimEnd());
  assert.equal(withText("Do it.\n\n\n"), `Do it.\n\n${TEXT}`);
});

test("R3: several models, helpers, and several lines of one answer are added up once", () => {
  const record = [answer("a"), answer("a"), JSON.stringify({ type: "user", message: { id: "u" } }), answer("b"), answer("x", {}, "<synthetic>"), '{"cut o'].join("\n");
  const c = count(made(), record, [[answer("h1", {}, "small"), answer("h1", {}, "small")].join("\n"), answer("h2", { effort: "low" }, "small")]);
  assert.deepEqual(c, { model: "big", effort: "medium", version: "2.1.358", output: 1010, thinking: 505, cache_write: 10100, cache_read: 101000, input: 101, requests: 4, start: 432, dollars: 0.294, ok: true });
  assert.equal(lineOf(c), "hfy-job: 1,010 output tokens (thinking 505), 10,100 written to the cache, 4 requests, effort medium. 0.29 dollars at list price.");
  assert.equal(count(made(), [answer("a"), answer("b", { effort: "low" })].join("\n"), []).effort, "mixed");
});

test("R4: what is missing is not known, and never 0", () => {
  const none = count(null, null, []);
  assert.deepEqual(none, { model: null, effort: null, version: null, output: null, thinking: null, cache_write: null, cache_read: null, input: null, requests: null, start: null, dollars: null, ok: false });
  assert.equal(lineOf(none), "hfy-job: output tokens: not known (thinking: not known), written to the cache: not known, requests: not known, effort not known. Dollars at list price: not known.");
  const { thinkingTokens: _, ...old } = usage(1);
  const c = count(made({ modelUsage: { big: usage(100), small: old } }), answer("a"), []);
  assert.deepEqual([c.output, c.thinking], [1010, null], "one model without the figure makes the sum unknown");
  assert.equal(count(made({ modelUsage: {} }), "", []).output, null);
  assert.equal(count(made({ is_error: true }), "", []).ok, false);
});

test("the result is found in one object and in the list of a verbose run", () => {
  assert.equal(resultOf(JSON.stringify(made())).result, "All done.");
  assert.equal(resultOf(JSON.stringify([{ type: "system" }, made()])).result, "All done.");
  for (const bad of ["", "null", "[]", '{"type":"res', "Error: x"]) assert.equal(resultOf(bad), null);
});

test("less than half a cent is not shown as nothing, and nothing is", () => {
  const money = (total_cost_usd: number): string => / ([^.]*\.\d+ dollars) at list price\.$/.exec(lineOf(count(made({ total_cost_usd }), "", [])))![1]!;
  assert.deepEqual([0, 0.000216, 0.00499, 0.005, 0.0149, 1.2].map(money), ["0.00 dollars", "less than 0.01 dollars", "less than 0.01 dollars", "0.01 dollars", "0.01 dollars", "1.20 dollars"]);
});
