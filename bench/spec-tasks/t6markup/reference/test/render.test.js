import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "../src/render.js";

const t = (value) => ({ type: "text", value });
test("renders a heading, a paragraph and a list", () => {
  const html = render({ type: "doc", children: [{ type: "heading", level: 2, children: [t("Hi")] }, { type: "paragraph", children: [t("x")] }, { type: "list", items: [[t("a")], [t("b")]] }] });
  assert.equal(html, "<h2>Hi</h2>\n<p>x</p>\n<ul><li>a</li><li>b</li></ul>");
});
test("escapes text and urls", () => {
  const html = render({ type: "doc", children: [{ type: "paragraph", children: [t("a<b & \"c\""), { type: "link", href: "u?a=1&b=\"2\"", children: [t("go")] }] }] });
  assert.equal(html, '<p>a&lt;b &amp; &quot;c&quot;<a href="u?a=1&amp;b=&quot;2&quot;">go</a></p>');
});
