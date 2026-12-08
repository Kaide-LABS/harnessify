import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/slugify.js";
test("basic", () => assert.equal(slugify("Hello, World!"), "hello-world"));
test("trims and collapses", () => assert.equal(slugify("  a  b "), "a-b"));
test("maxLength without trailing hyphen", () => assert.equal(slugify("hello-world", { maxLength: 6 }), "hello"));
