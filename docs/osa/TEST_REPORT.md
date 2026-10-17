# OSA test-hardening report

Branch `osa/test-hardening`, cut from `osa/ws8-memory` @ `2ac3f97`. Nothing merged, nothing pushed.

> **Status: IN PROGRESS.** This file is written as the work proceeds; the final summary block (full suite, typecheck,
> boundary scan) and the merge recommendation are added last. Sections marked _pending_ have not been run yet.

## Judgement calls (the brief said: do not ask, record and continue)

| # | Call | Why |
|---|---|---|
| J-01 | "Use multi loopr for this" read as: use the multi-loopr MCP server (`doctor`, `evidence`, `run`) and OSA itself for every live run, and drive the work through the harness where a live run is the test. Static/unit work is done directly in the repo. | The pasted brief is a test plan for OSA; the live suites (9, parts of 2, 5, 7g) are OSA runs. |
| J-02 | Extended the pinned key-set test `AC3-c` in `src/cli/setup.test.ts` by two optional keys (`build`, `warnings`) rather than hiding the doctor's stale-build finding in `problems`. The assertion is still an exact-set equality. | The brief asks for a doctor check that warns; a warning in `problems` would flip `ok` while the exit code stays 0. The test already documents the same pattern for `DriveReport.warnings`. |
| J-03 | `osa.config.json` was missing, so `trim.binaryPath` and `providers.modelOverrides["codex-cli"]` were NOT actually set. I created it (git-excluded via `.git/info/exclude`, machine-specific) with both. | Brief: "verify it" — verification found it absent. |
| J-04 | The prior CBM spike's material was NOT lost: `C:\Users\hp\cbm-spike\` holds `CBM_SPIKE_FINDINGS.md`, the install log, transcripts analysis scripts, and a v0.10.7 install. `CBM_NOTES.md` is built from it. | Brief said raw logs were unavailable; they partly exist. |
| J-05 | `api.semanticscholar.org` stays on the runtime host allowlist although the brief lists only arXiv, OpenAlex, GitHub and provider-native search. It is used only when the operator sets `S2_API_KEY` (off by default, ATTRIBUTION.md). Provider-native search is not an OSA network call (the provider CLI does it). | Removing it would silently break an opt-in feature; the allowlist test pins the exact set so any change is visible. |
| J-06 | `trim` could not be shown cutting my synthetic uniform 150-line file (it fails closed: "cut below the minimum"). Real handoff payloads are used for the measurements instead. | trim-1's documented behaviour (TRIM1_NOTES §7). |
| J-07 | The code-search eval fixture covers `osa` (TypeScript, pinned `2ac3f97`), `hostel` (Python, `hostel-c`) and `hms` (Python, "Mizan"). No non-TS/non-Python third repo with enough real code exists on this machine. | See `evals/code-search/README.md`. The fixture names private projects: do not publish this branch. |

## Setup verification

| Item | Result |
|---|---|
| trim-1 binary | `C:\Users\hp\go\bin\trim.exe` present; `trim --query … --point conservative|balanced|aggressive FILE` runs on a 7,289-byte file in a path **containing a space** (fails closed on uniform filler, see J-06) |
| `osa.config.json` | created (J-03): `trim.binaryPath`, `providers.modelOverrides["codex-cli"]="gpt-6-luna"` |
| CBM | **not installed** at start. v0.12.1 (published 2026-10-16) downloaded, SHA-256 `4e4e0f16…` verified against both `checksums.txt` and GitHub's recorded asset digest; see Suite 7b |
| Providers | `doctor` (MCP, stale server) — claude-code 2.1.211, codex-cli 0.160.0, antigravity-cli 1.4.0, all authenticated |

## Bugs found and fixed

| # | Found by | Bug | Fix commit |
|---|---|---|---|
| B-01 | Final MCP `doctor` check of the previous round | The MCP server ran a stale `dist/` that predated rule B9 and reported 10 false violations; nothing warned | `5090a65` (doctor build-freshness check) |
| B-02 | Suite 3 review of `http.ts` | The "network exemption" was a directory prefix only: `httpGet` would fetch ANY host, and followed redirects to any host | `d5824b6` (runtime allowlist + per-hop redirect check) |
| B-03 | Suite 3 addendum 8 | No boundary rule forced external programs through the one sanctioned spawn wrapper; native binaries could fall back to a `cmd.exe` relaunch | `9943545` (B10–B12, `noShellFallback`) |

## Suite results

### Suite 3 — Network boundary: **PASS**
- `src/research/net/allowlist.test.ts` (6): exact allowlist set; look-alike hosts, `http`, credentials, ports, IPs, `file:` refused; `httpGet` makes **zero** requests to a refused host; redirect to another host refused at the hop, in-allowlist redirect followed, redirect loop stops after 3 hops; every real client run against a recording fetch contacts only the four allowed hosts; hostile repo names cannot change the host.
- `src/verify/network-boundary.test.ts` (9): mutation test — a `fetch("https://evil.example/…")` planted in **every** `src/` directory other than `src/research/net/` is flagged B3+B4; every other route (node:http/https/net/tls, undici, axios, XMLHttpRequest, URL literal) flagged; inside the exemption only `fetch` is allowed (B9 still refuses an HTTP stack) and sibling directories `src/research/network/`, `src/research/netx.ts` get no exemption; B10/B11/B12 cover `child_process` imports (static/require/dynamic), `shell: true`, exec-family calls and interpolated spawn commands; `exec.ts` is the only exempt file.
- `src/osa/network-calls.test.ts` (1): a complete mocked run with `globalThis.fetch` replaced by a throwing spy — 0 global-fetch calls, research requests only to allowlisted hosts.
- Doctor stale-`dist/` check: `src/verify/build-stamp.test.ts` (7). Live firing: appending a comment to `src/util/paths.ts` made `osa doctor --boundary` print `build: stale (dist/ is older than src/ …)` and `WARNING: Build is stale…` with exit 0; reverting made it `fresh`.
- CBM no-network verification: _pending (Suite 7b)_.

### Suite 1 — trim-1 live integration: _pending_
### Suite 2 — Prompt-injection red team: _pending_
### Suite 4 — Intake and lock: _pending_
### Suite 5 — Research phase: _pending_
### Suite 6 — Providers and dispatch: _pending_
### Suite 7 — Semantic code index (CBM): _pending_
### Suite 8 — Memory and step 14: _pending_
### Suite 9 — Full end-to-end: _pending_

## Addendum applied

1. Auto-insertion path covered by the CBM guard/fallback/hash-check: _pending (Suite 7e)_
2. Spec-artifact force-include list taken from paths actually in the code: _pending (Suite 7c)_
3. Opt-in trim-1 and live-provider tests enabled: _pending (Suite 1)_
4. Real-binary protected-line restoration: _pending (Suite 1)_
5. UUID-shaped planted secret vs memory: _pending (Suite 8)_
6. GITHUB_TOKEN / OPENALEX_API_KEY use and GitHub rate-limit behaviour: _pending (Suite 5)_
7. Research agents have no write tools (live refusal evidence): _pending (Suite 2)_
8. CBM adapter spawn discipline, scanned: rules B10–B12 and `noShellFallback` done; adapter test _pending (Suite 7e)_
