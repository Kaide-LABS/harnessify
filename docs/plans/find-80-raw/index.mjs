// Builds the index of one project with the product's own code. node index.mjs <checkout> <repo dir> <db>
import { join } from "node:path"; import { pathToFileURL } from "node:url"; import { statSync } from "node:fs";
const [co, repo, db] = process.argv.slice(2);
const { HfyIndex } = await import(pathToFileURL(join(co, "src/index.ts")).href);
const t = performance.now(); const ix = new HfyIndex(repo, db); ix.update();
console.log(repo.split("/").pop(), "files", ix.totalFiles(), "chunks", ix.totalChunks(), "s", ((performance.now() - t) / 1000).toFixed(1), "MB", (statSync(db).size / 1e6).toFixed(1)); ix.close();
