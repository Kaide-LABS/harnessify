// Seam-agnostic: only parse(text) and render(doc) are used, and render is only ever given what parse returned.
import { assert, runChecks } from "../../lib/accept-kit.mjs";
const html = async (l, md) => (await l("src/render.js")).render((await l("src/parse.js")).parse(md));
const eq = (name, md, want) => [name, async (l) => assert.equal(await html(l, md), want)];
await runChecks([
  eq("heading levels 1 to 3", "# a\n## b\n### c", "<h1>a</h1>\n<h2>b</h2>\n<h3>c</h3>"),
  eq("a paragraph joins its lines with one space", "one\ntwo\n\nthree", "<p>one two</p>\n<p>three</p>"),
  eq("a bullet list", "- x\n- y", "<ul><li>x</li><li>y</li></ul>"),
  eq("emphasis, strong and code", "*a* **b** `c`", "<p><em>a</em> <strong>b</strong> <code>c</code></p>"),
  eq("a link", "see [the docs](http://x.io/a)", '<p>see <a href="http://x.io/a">the docs</a></p>'),
  eq("text is escaped", "a < b & \"c\"", "<p>a &lt; b &amp; &quot;c&quot;</p>"),
  eq("code content is escaped and not parsed", "`<*x*>`", "<p><code>&lt;*x*&gt;</code></p>"),
  eq("an unclosed emphasis marker stays literal", "an *open marker", "<p>an *open marker</p>"),
  eq("an unclosed strong marker and bracket stay literal", "a **never closed and [x](", "<p>a **never closed and [x](</p>"),
  eq("inline markup inside headings and list items", "# a *b*\n\n- **c**", "<h1>a <em>b</em></h1>\n<ul><li><strong>c</strong></li></ul>"),
  ["parse never throws", async (l) => { const { parse } = await l("src/parse.js"); for (const s of ["", "\n\n", "[](", "**", "- ", "#", "# "]) parse(s); }],
]);
