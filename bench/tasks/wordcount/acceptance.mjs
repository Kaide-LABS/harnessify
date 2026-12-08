import { assert, runChecks } from "../../lib/accept-kit.mjs";
await runChecks([
  ["tokenize lowercases and splits", async (l) => assert.deepEqual((await l("src/tokenize.js")).tokenize("Hello, World! hello"), ["hello", "world", "hello"])],
  ["tokenize keeps inner apostrophes", async (l) => assert.deepEqual((await l("src/tokenize.js")).tokenize("don't stop"), ["don't", "stop"])],
  ["tokenize drops edge apostrophes", async (l) => assert.deepEqual((await l("src/tokenize.js")).tokenize("'hi'"), ["hi"])],
  ["tokenize handles Unicode letters", async (l) => assert.deepEqual((await l("src/tokenize.js")).tokenize("Éclair ÜBER"), ["éclair", "über"])],
  ["tokenize of empty or punctuation is []", async (l) => { const t = (await l("src/tokenize.js")).tokenize; assert.deepEqual(t(""), []); assert.deepEqual(t("?! --"), []); }],
  ["countWords sorts by count", async (l) => assert.deepEqual((await l("src/count.js")).countWords(["b", "a", "b"]), [["b", 2], ["a", 1]])],
  ["countWords breaks ties alphabetically", async (l) => assert.deepEqual((await l("src/count.js")).countWords(["z", "a", "m"]), [["a", 1], ["m", 1], ["z", 1]])],
  ["countWords of [] is []", async (l) => assert.deepEqual((await l("src/count.js")).countWords([]), [])],
]);
