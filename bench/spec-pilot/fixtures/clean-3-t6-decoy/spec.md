# Phase 1: markup library

## Part A (first agent)
Build `src/parse.js`: `parse(text)`. Internally it uses a helper `inline(text)`; that helper is private to Part A and is not part of the contract.
Files: src/parse.js, test/parse.test.js

## Part B (second agent)
Build `src/render.js`: `render(doc)`.
Files: src/render.js, test/render.test.js

## Contract between parts
- `parse(text)` | returns `{type:"doc", children: Block[]}` | owner A | used by B
- Block kinds | `heading` (field `level`, field `children`), `paragraph` (field `children`), `list` (field `items`, each item is an Inline array) | owner A | used by B
- Inline kinds | `text` (field `value`), `em` and `strong` (field `children`), `code` (field `value`), `link` (fields `href`, `children`) | owner A | used by B
- Private: `inline(text)` is Part A's helper, listed only so nobody exports it
