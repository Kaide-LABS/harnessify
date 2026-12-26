# Third review of `adapt pack look` (very short)

2026-12-26. Only what the second repair changed (code `5c05681`). No product code changed here. **No blocker.** But joining with `feat/adapt` needs four small edits by hand, although git reports no conflict.

1. **Forms and promise: hold.** All four forms are named. A made harmless pack and three real ones (anthropics, kepano, vercel-labs) stay quiet. Screen, help and guide all say that no list is complete.
2. **Links: hold in ordinary use.** 13 cases. Quiet only when the target is a read text in the pack; links out of it, chains, circles, missing, huge or unreadable targets are named. One gap, see below.
3. **awesome-copilot: good enough.** The screen says "75 places", shows three extensions and points to `--details`, where all 20 helpers stand. The three shown lie in `.github/extensions`, a serious kind. Before, 4 of 7 were hidden too. Settings that can not be read still come first, also before 48 extensions (tried).
4. **Damaged and huge files: hold** (15 to 25 MB, 7 s in all). **Hostile text: not quick**, see below.
5. **Online run: green**, 16 of 16 jobs for `5c05681`, second attempt.

**Joining.** With `origin/main` alone: nothing to do; types clean, 78 of 78 pack tests pass. With `feat/adapt` (its tip `1a8c790`, reports on top of `504c87d`) also no conflict, but `adapt pack look` then answers "Too many words", and one test is red. Whoever joins second does this (tried):
- `src/adapt/main.ts`: `process.argv[2] === "check-skills" || process.argv[2] === "pack" ? …`
- `src/adapt/collect/cli.ts`, help, below `check-skills`: `  adapt pack look FOLDER   what is in a pack that somebody else made, and what of it runs by itself (pack --help)`
- `src/adapt/layer/held.test.ts`: in `WORDS` `pack: [["pack", "--help"]],`; in `judge` let `"pack"` go the way of `"check-skills"`
- there, in `USED`: `pack: async (d) => assert.equal(spawnSync(process.execPath, ["--no-warnings", CLI, "pack", "look", d.project], { cwd: d.home, env: d.env, timeout: 60_000 }).status, 0),`

*Tests on the join of all three:* types clean. Full suite once, with only the first edit, in four parts: 1314, 1262 passed, 49 skipped, 3 failed. One is the red test above. The other two are not the code: a time limit (54 ms) while I ran other tests beside it, 3 of 3 passed alone; and a test that needs a folder open to other users, which passed in the normal folder (on this branch). With all edits I ran the tests they touch, not the full suite again: every test of `held.test.ts` passed, the last one after the `USED` edit, and so did five neighbouring files.

## Fix later
- **Slow on hostile text.** 1 MB of bare carriage returns in `.codex/environments/a.toml` or `.github/github-app.yml` uses up the 58 seconds. The fault is older (`config.toml` did it before), the change spreads it to more file names. No blocker: no ordinary file looks so, commands in settings are still shown, and the screen says "The look is not whole". *Repair, tried:* `[ \\t]` for every `[^\\S\\n]` in `forms.json`; 0.3 s, all 78 pack tests pass.
- `CLAUDE.md -> x/../AGENTS.md`, where `x` is itself a link out of the pack, is quiet although it leads outside. Both links are still listed as not followed.
- Count the unread places by kind ("48 extensions, 20 helpers, …") instead of showing the first three.

**Not checked:** whether the tools really start these forms; Windows and macOS beyond the online run; the full suite with all four edits.

MERGE VERDICT: YES
