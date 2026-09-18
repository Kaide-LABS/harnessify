# context.md

## Current state (single source of 'what's true now')
- Mode: brownfield
- Round reached: 5

## Soft context (boss-said / watch-out / judged-a-failure-if)
- _stated_: One real watch-out, not a boss/political one: this project's own public GitHub Pages site already
frames multi-loopr's architecture as "adapter count, not an architectural ceiling" -- language that
was flagged once before, in this same project's history, as slightly overstating how contained a
third-provider change actually is, given PROVIDER_IDS is a closed, hardcoded enum threaded through
multiple schemas rather than a pure plugin registry. This build is the first real test of that public
claim: if it turns out to require unexpectedly invasive changes beyond the confirmed touched-surface
list, that is itself a finding worth surfacing honestly (e.g. in COMPREHENSION.md's honesty-audit
section), not something to quietly under-report to make the public framing look more accurate than
the code actually is.

Second, narrower watch-out: Antigravity CLI is a brand-new product (announced at I/O 2026); its exact
flag surface, JSON/stdout output shape, and exit-code conventions are known only from public docs and
web research done this session, not from direct hands-on testing of the real binary the way
claude-code.ts and codex-cli.ts's own adapters were presumably validated. The build must treat the
documented CLI contract as provisional until step11 (or whoever implements) actually runs the real
`antigravity` binary and confirms its real invocation/output shape matches what the adapter assumes --
mirroring the existing preflight-based discovery approach the other two adapters already use rather
than hardcoding assumptions from docs alone.

No political constraint, no external deadline. This is otherwise a clean slate.

- _stated_ (2026-09-17, mid-Phase-11 implementation): Resolved, not merely surfaced: the operator
explicitly confirmed wanting Antigravity CLI's own Google Gemini **subscription** auth (a cached
`~/.gemini/oauth_creds.json` OAuth session) recognized as a valid, independently-sufficient
`"authenticated"` state, alongside the originally-specified headless `modelProvider: "gemini"` +
`GEMINI_API_KEY` mode -- not in place of it. This is a deliberate, one-time, explicitly-stated
amendment to PHASE_11_SPEC.md §7's out-of-scope item 3 ("Any interactive browser-OAuth or
system-keyring auth flow... Headless Gemini-API-key mode only") and to AC-A3, both updated in the
spec itself to name the exception explicitly rather than being left silently violated. The
underlying boundary rule B6 (multi-loopr never establishes credentials, only observes them) holds
absolutely and is unamended: the change recognizes the *presence* of an already-established
session (a `refresh_token`'s non-empty presence, never its value or liveness), it does not have
multi-loopr trigger, complete, or repair any auth flow. Implemented in
`interpretAntigravityOAuthCreds`/`interpretAntigravityAuthInputs` (`src/verify/preflight.ts`) and
recorded in PHASE_11_SPEC.md §6.3/§7/AC-A3.
