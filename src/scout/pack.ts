// What `hfy pack` and `hfy fetch` add while the scout is on: a finding that answers the same question, the rule for calling a reader, and ids of findings.

import { existsSync, realpathSync } from "node:fs";
import type { FetchResult } from "../fetch.ts";
import type { HfyIndex } from "../index.ts";
import type { SearchResult } from "../search.ts";
import { record } from "./install.ts";
import { evidence, keyOf, served, worth } from "./layer.ts";
import { layer, project } from "./state.ts";

export interface Scout {
  /** A stored finding for this very question, fresh: print it instead of a pack. `note`: why one is not used. */
  known(question: string, current: boolean): { text: string; note: string };
  rule(search: SearchResult): string;
  fetch(id: string): FetchResult;
  close(): void;
}

export function scoutFor(ix: HfyIndex): Scout | null {
  const p = project(ix.repoDir);
  // Findings name their files from the top of the work folder. A pack of a folder below it has other paths, so it gets none.
  if (realpathSync.native(ix.repoDir) !== p.root || !existsSync(p.record)) return null;
  const r = record(p);
  if (r === null) return null;
  const db = layer(p);
  return {
    known(question, current) {
      const id = keyOf(question);
      if (db.prepare("SELECT 1 FROM finding WHERE qid = ? AND eids <> ''").get(id) === undefined) return { text: "", note: "" };
      if (!current) return { text: "", note: `layer: not checked. A finding ${id} exists; it is not served from an index that was not updated.\n` };
      const f = served(ix, db, id);
      if (f?.fresh === true) return { text: f.text, note: "" };
      return { text: "", note: `a finding ${id} exists for this question, but the code changed since; it is not used.\n` };
    },
    rule: (search) => `${worth(search, r.settings)}\n`,
    fetch: (id) => evidence(ix, db, id),
    close: () => db.close(),
  };
}
