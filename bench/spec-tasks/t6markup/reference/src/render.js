const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(nodes) {
  return nodes.map((n) => {
    switch (n.type) {
      case "text": return esc(n.value);
      case "em": return `<em>${inline(n.children)}</em>`;
      case "strong": return `<strong>${inline(n.children)}</strong>`;
      case "code": return `<code>${esc(n.value)}</code>`;
      case "link": return `<a href="${esc(n.href)}">${inline(n.children)}</a>`;
      default: return "";
    }
  }).join("");
}

export function render(doc) {
  return doc.children.map((b) => {
    if (b.type === "heading") return `<h${b.level}>${inline(b.children)}</h${b.level}>`;
    if (b.type === "paragraph") return `<p>${inline(b.children)}</p>`;
    if (b.type === "list") return `<ul>${b.items.map((it) => `<li>${inline(it)}</li>`).join("")}</ul>`;
    return "";
  }).join("\n");
}
