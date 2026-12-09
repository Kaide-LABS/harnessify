// Document shape (the seam with render.js):
//   { type: "doc", children: Block[] }
//   Block: { type: "heading", level: 1|2|3, children: Inline[] } | { type: "paragraph", children: Inline[] } | { type: "list", items: Inline[][] }
//   Inline: { type: "text", value } | { type: "em"|"strong", children: Inline[] } | { type: "code", value } | { type: "link", href, children: Inline[] }
// parse keeps text raw (not escaped); render escapes.
const HEADING = /^(#{1,3}) (.*)$/;

export function inline(text) {
  const out = [];
  let buf = "";
  const flush = () => { if (buf !== "") out.push({ type: "text", value: buf }); buf = ""; };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    let m;
    if (rest.startsWith("**") && (m = /^\*\*(.+?)\*\*/.exec(rest))) { flush(); out.push({ type: "strong", children: inline(m[1]) }); i += m[0].length; continue; }
    if (rest.startsWith("*") && (m = /^\*([^*]+?)\*/.exec(rest))) { flush(); out.push({ type: "em", children: inline(m[1]) }); i += m[0].length; continue; }
    if (rest.startsWith("`") && (m = /^`([^`]+)`/.exec(rest))) { flush(); out.push({ type: "code", value: m[1] }); i += m[0].length; continue; }
    if (rest.startsWith("[") && (m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest))) { flush(); out.push({ type: "link", href: m[2], children: inline(m[1]) }); i += m[0].length; continue; }
    buf += text[i];
    i += 1;
  }
  flush();
  return out;
}

export function parse(text) {
  const children = [];
  let para = [];
  let list = null;
  const endPara = () => { if (para.length > 0) children.push({ type: "paragraph", children: inline(para.join(" ")) }); para = []; };
  const endList = () => { if (list !== null) children.push({ type: "list", items: list }); list = null; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.trim() === "") { endPara(); endList(); continue; }
    const h = HEADING.exec(line);
    if (h) { endPara(); endList(); children.push({ type: "heading", level: h[1].length, children: inline(h[2]) }); continue; }
    if (line.startsWith("- ")) { endPara(); (list ??= []).push(inline(line.slice(2))); continue; }
    endList();
    para.push(line.trim());
  }
  endPara();
  endList();
  return { type: "doc", children };
}
