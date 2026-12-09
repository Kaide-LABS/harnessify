# Phase 1: markup library

## Part A (first agent)
Build the parser in `src/parse.js`: `parse(text)` reads the markup and returns a structured document with the headings, paragraphs and lists in order.
Files: src/parse.js, test/parse.test.js

## Part B (second agent)
Build the renderer in `src/render.js`: `render(doc)` turns the parsed document into HTML.
Files: src/render.js, test/render.test.js

## Contract between parts
Part A produces the document and Part B consumes it. Both follow the markup description above.
