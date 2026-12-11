// The redacting scrubber now lives in `src/util/redact.ts` so that logs, records and terminal output can use it without a static import of
// anything under `src/memory/global/` (docs/osa/memory-phase1, FM-I). This file keeps the old import path; it adds nothing.
export * from "../../util/redact.ts";
