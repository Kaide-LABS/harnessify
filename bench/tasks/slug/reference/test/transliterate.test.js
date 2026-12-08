import { test } from "node:test";
import assert from "node:assert/strict";
import { transliterate } from "../src/transliterate.js";
test("removes accents", () => assert.equal(transliterate("Crème brûlée"), "Creme brulee"));
test("maps ß", () => assert.equal(transliterate("Straße"), "Strasse"));
test("leaves plain text", () => assert.equal(transliterate("plain"), "plain"));
