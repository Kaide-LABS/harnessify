# Implementation plan: Harnessify desktop app

Rules for this plan:

- Each task is **one pull request**.
- Tasks run in order. Within a milestone, tasks that do not depend on each other may run in parallel.
- Each task cites the requirements it satisfies (`_Requirements: n.m_`). Engine gaps are named in `design.md` § 14.
- A task blocked by a gap ships only its app side. It shows the documented "until the gap closes" behaviour.
- Tick a task only when its PR is merged and its checks pass.

Every milestone ends with a **Checks** list. Each check is a yes or no question that a teammate answers by running the app. Each check has an end-to-end test where one is possible.

## v0.1: Read-only run viewer (Kiroween demo target)

- [ ] 1. Repository scaffold
  - Create the Electron 45.x + TypeScript + React app, built with electron-builder 26.x.
  - Add a LICENSE, a README, a root `/.kiro` (copied from `docs/desktop-app/.kiro` of the OSA repo) and `docs/KIRO_USAGE.md`.
  - Add CI on Windows, macOS and Linux: lint, typecheck, Vitest and Playwright.
  - Add a lint rule banning `dangerouslySetInnerHTML` outside `SafeMarkdown`, and banning `shell: true`.
  - _Requirements: 18.1, 21.1, 21.2_

- [ ] 2. Hardened window and IPC gate
  - Set `contextIsolation`, `sandbox` and `nodeIntegration: false`.
  - Serve the UI from the `app://` protocol, with the CSP sent as a response header.
  - Deny navigation and window opening. Add the link confirmation dialog, which opens `https:` addresses only.
  - Write a typed preload exposing `DesktopApi` read methods only.
  - Check the sender and validate the arguments of every handler.
  - Set the fuses.
  - _Requirements: 7.4, 7.5, 7.6, 18.2_

- [ ] 3. Fixture runs
  - Build `completed-run`, `failed-run`, `cancelled-run`, `gate-run`, `no-final-state`, `large-run` (100,000 events) and `hostile-run` from OSA run `94f78d8c` and synthetic data.
  - Remove anything secret-shaped.
  - _Requirements: 7.10, 21.3, 3.6, 4.6_

- [ ] 4. EngineLocator and the no-engine mode
  - Resolve node plus the entry, never the `.cmd` shim. Check the Node version and run `--version`.
  - Disable command controls with a reason when no engine is found.
  - Read the engine's `version --json` if present (GAP-17).
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ] 5. Run library
  - The user picks folders. Scan `.osa/runs/*` and `runs/*`, reading only the head and tail of each log.
  - Sort live runs first. Mark unreadable files without crashing.
  - Use `runs --json` when GAP-07 lands.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 6. RunWatcher (the event tailer)
  - Follow the log by byte offset with a carry buffer, a UTF-8 stream decoder and CR stripping.
  - Show bad lines as warnings, and re-read with a warning if the file shrinks.
  - Use a file watcher with a 250 ms poll fallback, and send batches to the renderer at most every 100 ms.
  - Add fast-check property tests for chunking.
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 7. Timeline view
  - A windowed list with generic rows for unknown events and local time plus UTC.
  - Make it a `role=log` region with Pause, Resume and Jump to latest controls.
  - _Requirements: 3.5, 3.6, 3.7, 20.3_

- [ ] 8. Status derivation and the DONE or FAILED line
  - Derive status from `mcp-result.json`, `progress.json`, the stored report (GAP-02) and the last event, labelled "derived by the app".
  - Show the exit-code name table.
  - Show the no-recent-activity estimate.
  - Use `status --json` when GAP-01 lands.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 10.11_

- [ ] 9. SafeMarkdown and safe text components
  - Markdown with HTML escaped, then DOMPurify 3.x as the last step. Images become text.
  - Strip ANSI codes (SGR maps to classes; OSC 8 and OSC 52 are stripped).
  - Show bidi and invisible characters as tokens.
  - Untrusted text goes in a labelled container, capped at 20,000 characters.
  - Add fast-check property tests.
  - _Requirements: 7.1, 7.2, 7.3, 7.7, 7.8, 7.9, 7.11_

- [ ] 10. Plan and assumptions view
  - Show `baby-prd.md` with an outline, and list assumptions by tag with risky ones first.
  - Show the lock state and hash.
  - List spec assumptions separately, and show accepted and corrected assumptions.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 11. Artifacts view
  - Research report with the cross-check verdict pinned at the top.
  - Spec, plus critic notes labelled as outside the hash.
  - Decisions view, labelled "collected by the app" (GAP-18).
  - Handoff cards.
  - Step 14 notes.
  - Evidence (`osa evidence --json` when an engine is present).
  - Path guard using realpath, with the 5 MB cap.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7, 6.8, 6.9_

- [ ] 12. Build view (read-only) and diffs
  - Turns per seat and phase from `build-turns.json`.
  - Suite runs, the fix turn and the reviewer card.
  - Continuity failures from the exit code.
  - The stage rail.
  - `git diff` through argv arrays between ledger commits.
  - _Requirements: 6.6, 10.3, 10.4, 10.5, 10.6, 10.7, 10.12_

- [ ] 13. Research, spec, warnings and usage panels
  - Research items grouped by provider, and spec critics (or "skipped: no pool").
  - De-duplicated warnings.
  - Token usage, with "credits: not recorded by the engine".
  - _Requirements: 10.1, 10.2, 10.8, 10.9_

- [ ] 14. Accessibility pass for v0.1
  - A status region and alert rules, and the APG tree navigator.
  - Contrast, forced colours, reduced motion and 24 px targets.
  - axe-core in the end-to-end tests, and a manual NVDA and Narrator log.
  - _Requirements: 20.1, 20.2, 20.4, 20.5, 20.6, 20.7_

- [ ] 15. Unsigned release, checksums and demo
  - Unsigned NSIS, DMG, ZIP, AppImage and .deb builds, with SHA-256 checksums and GitHub attestations.
  - The update check opens the release page only.
  - Judge instructions and the demo video, under 180 seconds.
  - _Requirements: 18.1, 18.4, 18.5, 18.7, 19.1, 19.2, 19.3, 21.3, 21.4, 21.5_

**v0.1 checks (yes or no, by running the app):**

- With no engine installed, does opening the fixture folder show `completed-run` with its events and a DONE line?
- Does `failed-run` show a FAILED line with the exit code name?
- Does `no-final-state` show "running" with "no recent activity (app estimate)", and never DONE?
- Does `large-run` open and scroll with input answered within one second?
- Does a folder with 200 runs list without the window freezing?
- Does the research report show the cross-check verdict "issues" at the top?
- Does a fixture event with an unknown name appear as a generic row?
- **Security:** when `hostile-run` is opened, is there no script execution, no network request, no clipboard change and no navigation, and are the hidden characters visible?
- **Security:** is an artifact path outside the run folder, or reached through a symlink, refused?
- **Accessibility:** can the whole viewer be used with the keyboard only, and does NVDA announce DONE once?
- **Privacy:** does a network capture during a session with the update check off show zero requests?

## v0.2: Start, approve, cancel, resume

- [ ] 16. CommandRunner
  - Spawn with argv arrays and no shell, with hidden windows, both streams drained, a concurrency cap of 4, timeouts, and exit-code mapping.
  - _Requirements: 8.1, 8.6, 8.7_

- [ ] 17. Start-run form
  - Prompt, files (count and size), level, and stop-at-gate (default) or stop-after-spec.
  - Refuse reserved words and a leading `-` until `--prompt-file` exists (GAP-19).
  - No `--yes` by default. An explicit unattended opt-in applies to one run only.
  - Detect the new run id from the new `.osa/runs/<id>/`.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.8_

- [ ] 18. Approval gate view (blocked by GAP-04)
  - Show the GateView: TL;DR, spec hash, risky plan and spec assumptions, and seats.
  - Accept or correct each risky assumption. Approve is enabled only when every risky assumption is resolved.
  - Check the hash. Handle the SEATS_CHANGED_AT_GATE refusal. Decline keeps the run resumable.
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 9.9_

- [ ] 19. Change seats at the gate
  - The seat and model picker writes the change through the ConfigStore (task 24 provides the minimal writer early), then approves.
  - Show `seats_resolved.reseated` with the previous and new seats.
  - _Requirements: 9.6, 13.4_

- [ ] 20. Cancel (blocked by GAP-01 and GAP-05)
  - Show "cancel requested" until the engine reports cancelled. Never kill processes and never edit files.
  - _Requirements: 11.1, 11.2_

- [ ] 21. Carry on, re-attach and the close-window notice
  - Record runs the app started (pid). On close, show Cancel run and Keep running. On launch, re-attach.
  - Carry on from `build_paused`.
  - _Requirements: 11.3, 11.4, 11.7_

- [ ] 22. Resume (blocked by GAP-01)
  - Enabled only for failed or cancelled runs. Show the reason from `build_resume_refused`. Show the cut-off commit and ask before accepting it.
  - _Requirements: 11.5, 11.6_

- [ ] 23. Notifications
  - Off by default. Fixed titles. Body holds the id and verification values only. Activating it opens the run. Covers the gate and the end of a run.
  - _Requirements: 10.10, 12.1, 12.2, 12.3, 12.4_

**v0.2 checks:**

- Does a run started with default options stop at the gate without building?
- Is a prompt of only `cancel`, or one starting with `--accept-risky`, refused or passed safely, and never read as a verb or flag?
- Is Approve disabled until every risky plan and spec assumption is accepted or corrected?
- After changing the reviewer model at the gate, does the timeline show `seats_resolved` with `reseated: true`?
- Does closing the window during a live run show the "keeps using provider usage" notice?
- After a cancel, does the run show "cancel requested" and then "cancelled"?
- Is Resume disabled on a completed run, with a reason?
- **Security:** does the process list show no shell (`cmd.exe` or `sh -c`) parenting any engine process?
- **Accessibility:** is "Approval needed" announced as an alert, and is the gate fully usable by keyboard?

## v0.3: Providers, models and config

- [ ] 24. ConfigStore
  - Load, validate (app schema generated from `osa-config.ts`, or `config validate --json` once GAP-12 lands), and preserve unknown keys without showing their values.
  - Detect mtime conflicts and save atomically through temp-and-rename.
  - Errors name the field and never include its value.
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [ ] 25. SecretStore
  - `safeStorage` encrypted blobs. Refuse to store on `basic_text`.
  - "Set" or "Not set" only, with write-only Replace and Clear, and env injection into engine spawns.
  - _Requirements: 14.8, 14.9, 14.10_

- [ ] 26. Seat and pool editor
  - Edit `pair`, `seatModels`, `pool` (1 to 3 entries, `maxConcurrent` 1 to 4, must include both pair providers), `fallback`, `independence` and `roles`.
  - Show independence notes inline.
  - _Requirements: 14.7, 13.4_

- [ ] 27. Providers page
  - Doctor `--providers --json` and `--live` on request. Show the version, whether it is in range, and auth state, with UNKNOWN shown as "could not confirm".
  - Give sign-in instructions only.
  - _Requirements: 13.1, 13.2_

- [ ] 28. Models, credit multipliers and flags (blocked by GAP-10)
  - Show the model catalogue with multipliers and flags. Until GAP-10 lands, show the free-text doctor warnings, labelled as such.
  - _Requirements: 13.3_

- [ ] 29. Opt-in providers and the Kiro caveat
  - Opt-in acknowledgement. Verbatim caveat text plus the "unverified" sentence. Web-search seat warning. Use `providers --json` once GAP-14 lands.
  - _Requirements: 13.5, 13.6, 13.7_

- [ ] 30. Credit usage (blocked by GAP-11)
  - Show credits per provider when recorded.
  - _Requirements: 10.9_

**v0.3 checks:**

- Is saving a config with `pool` of 4 entries refused, with the field named?
- Is an unknown key kept unchanged after a save, with its value never shown?
- If the file is edited in a text editor while the editor is open, is the save refused with a reload prompt?
- **Security:** after Replace on `GITHUB_TOKEN`, is the value absent from `osa.config.json`, the app logs and the renderer's DevTools memory snapshot?
- Does a Linux session with no keyring refuse to store a secret?
- With `kiro-cli` in a seat, does the caveat text appear verbatim?
- **Accessibility:** do validation errors move focus to the field and announce it?

## v0.4: Swarm views and memory

- [ ] 31. Swarm lanes
  - One lane per part from `parts.json`, with turns filtered by `part`.
  - Combine step, overlap and merge result, single suite run and review.
  - Show the reason when a phase fell back to sequential.
  - Label the swarm "in progress, off by default".
  - _Requirements: 15.1, 15.2, 15.3, 15.4_

- [ ] 32. Per-part live events (blocked by GAP-16) and agent activity (blocked by GAP-09)
  - _Requirements: 15.5, 10.3_

- [ ] 33. Memory page
  - Show project memory, search with the global and project scopes, save, and forget with a confirmation.
  - Show memory counts per run.
  - Use paged global listing when GAP-15 lands.
  - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_

- [ ] 34. Decisions artifact
  - Switch to `decisions.md` when GAP-18 lands.
  - _Requirements: 6.3_

**v0.4 checks:**

- Does the `swarm-run` fixture show two lanes and a combine step?
- Does forgetting a project's memory require a confirmation that names the project?
- **Security:** is memory text rendered through the safe text components?
- **Accessibility:** can the lanes be navigated as a tree with the arrow keys?

## Later: Backlog features

- [ ] 35. Roadmap page with status labels from `design.md` § 13. No controls for planned features.
  - _Requirements: 17.1, 17.2, 17.3_

- [ ] 36. Signed releases
  - Use the SignPath Foundation tier or the Azure Artifact Signing tier, then enable in-app update install when the publisher matches.
  - _Requirements: 18.3, 18.5, 18.6_

- [ ] 37. Skills and plugins view
  - Inspect, scan and approve, once `osa adapt inspect` exists in the engine (backlog item 8, § U, § FF).
  - _Requirements: 17.1_

- [ ] 38. Model router view (backlog § BB), context layer browser (§ DD3), harness network (§ S), specialty per work folder (harnessify-v1.md) and teams.
  - Each is specified in its own Kiro spec once the engine work exists.
  - _Requirements: 17.1_
