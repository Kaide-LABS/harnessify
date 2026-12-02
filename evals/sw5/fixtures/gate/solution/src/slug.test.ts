import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "./slug.ts";

test("slugify lower-cases and joins words with one dash", () => {
  assert.equal(slugify("  Hello, World! "), "hello-world");
  assert.equal(slugify("A  b__c"), "a-b-c");
});

test("slugify of only separators is empty", () => {
  assert.equal(slugify("--"), "");
});
