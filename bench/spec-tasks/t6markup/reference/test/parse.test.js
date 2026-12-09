import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parse.js";

test("headings, paragraphs and lists become blocks in order", () => {
  const doc = parse("# Title\n\nsome text\nmore text\n\n- a\n- b\n");
  assert.deepEqual(doc.children.map((b) => b.type), ["heading", "paragraph", "list"]);
  assert.equal(doc.children[0].level, 1);
  assert.equal(doc.children[2].items.length, 2);
});
test("an unclosed marker stays literal and parse never throws", () => {
  assert.doesNotThrow(() => parse("*oops **x `y [z]("));
  assert.deepEqual(parse("*oops").children[0].children, [{ type: "text", value: "*oops" }]);
});
test("inline markers are parsed", () => {
  const kinds = parse("a *b* **c** `d` [e](u)").children[0].children.map((n) => n.type);
  assert.deepEqual(kinds, ["text", "em", "text", "strong", "text", "code", "text", "link"]);
});
