import { assert, runChecks } from "../../lib/accept-kit.mjs";
await runChecks([
  ["transliterate removes accents", async (l) => assert.equal((await l("src/transliterate.js")).transliterate("Crème brûlée"), "Creme brulee")],
  ["transliterate maps ß to ss", async (l) => assert.equal((await l("src/transliterate.js")).transliterate("Straße"), "Strasse")],
  ["transliterate maps æ and ø", async (l) => assert.equal((await l("src/transliterate.js")).transliterate("æ ø"), "ae o")],
  ["transliterate leaves plain text", async (l) => assert.equal((await l("src/transliterate.js")).transliterate("plain 42"), "plain 42")],
  ["slugify basic", async (l) => assert.equal((await l("src/slugify.js")).slugify("Hello, World!"), "hello-world")],
  ["slugify trims and collapses", async (l) => assert.equal((await l("src/slugify.js")).slugify("  a  b "), "a-b")],
  ["slugify maxLength cuts", async (l) => assert.equal((await l("src/slugify.js")).slugify("hello-world", { maxLength: 5 }), "hello")],
  ["slugify maxLength leaves no trailing hyphen", async (l) => assert.equal((await l("src/slugify.js")).slugify("hello-world", { maxLength: 6 }), "hello")],
  ["slugify of empty is empty", async (l) => assert.equal((await l("src/slugify.js")).slugify(""), "")],
]);
