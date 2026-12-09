# Phase 1: markup library

## Part A (first agent)
Build the parser. `src/parse.js` exports `parse(text)` and returns the document described in the contract.
Files: src/parse.js, test/parse.test.js

## Part B (second agent)
Build the renderer. `src/render.js` exports `render(doc)` and returns an HTML string from the document in the contract.
Files: src/render.js, test/render.test.js

## Contract between parts
- `parse(text)` | returns `{type:"doc", children: Block[]}` | owner A | used by B (and the pipeline)
- `Block` | `{type:"heading", level:1|2|3, children:Inline[]}`, `{type:"paragraph", children:Inline[]}`, `{type:"list", items:Inline[][]}` | owner A | used by B
- `Inline` | `{type:"text", value}`, `{type:"em"|"strong", children:Inline[]}`, `{type:"code", value}`, `{type:"link", href, children:Inline[]}` | owner A | used by B
- Escaping | parse keeps text raw; `render` escapes & < > " | owner B | used by B
