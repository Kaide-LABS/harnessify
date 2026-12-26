# Fourth review of phase 1, the reader (code `067c501`, head `2e7094d`)

Reviewer: Claude Sonnet 5.6, not the builder. Made-up `claude` and invented text only; no paid call.

**No blocker.** The third review's blocker is gone. Ordinary messages are sent and offered whole, or not at all.

## Blockers

None.

## Fix later

1. **A closing tag inside an editor selection lets selected text pass as your words. CONFIRMED** with `read`. If the added `<ide_selection>` block itself holds a line `</ide_selection>`, only the part up to that line is removed. The rest of the selection is sent with your message. It needs a selection with that literal tag; it shows in `p`.
2. **A block of another name is sent as your words. CONFIRMED** with made-up `<new-diagnostics>`, `<uploaded_files>` and `<system_reminder>` blocks. So the repair report is wrong to say that anything else the program adds is left out: that holds only for the names the code knows. That the real program puts another block into a typed message is only SUSPECTED; I saw no case.
3. **A block you type yourself is cut. CONFIRMED** (the repair report says so). With `<system-reminder>…` or `<ide_…>` on its own lines, first or last, "always push" plus "only on fridays" is sent as "always push".
4. **`forget` mutes less in one layout. CONFIRMED.** Repository in `X/.bare`, `X/.git` pointing to it, `forget` run in worktree `X/w`: words typed in `X` itself are still sent. Before this repair they were not. The screen names only `X/w` and `X/.bare`, and `X` stays a separate project in the list. If you use this layout, run `forget` for `X` too.

## What I checked

- **My own messages:** 67 (code, fences, quotes, images, tags, paths, slash commands, pasted text, secrets, seven languages, hidden characters, line ends, program blocks), each typed, queued and as a content block, with the same result. Typed: 32 sent, 30 exactly as typed (Windows line ends as `\n`, outer blank space off); the 2 others are point 3. The other 35 were left out with a reason. Inline code, indented code and tags in a sentence are sent whole.
- **Offers:** the words shown were the typed messages; a line break shows as a space. The repeated command was not changed by two cut variants of it.
- **`forget`:** worktree, its subfolder and a missing subfolder; bare `.git` layout; moved and moved back; forgotten then moved; a link; the parent folder; recorder on; an unchosen project. Apart from point 4, nothing forgotten or unchosen was sent.
- **Full suite** (Linux, Node 22): `tests 431, suites 7, pass 427, fail 0, cancelled 0, skipped 4, todo 0`.
- **Types:** `tsc` 6.0.3, installed in `/tmp` only: exit 0.
- **Two damages** on copies, layer tests: a program block taken off anywhere, not only on its own lines: `tests 53, pass 52, fail 1`. `forget` no longer knowing a moved folder: `tests 53, pass 52, fail 1`.
- **Online**, public API: run `unit tests` on `2e7094d`, all 16 jobs `completed success`.

## Not checked

No real `claude` session files: what the program adds was judged from made-up ones. Windows and macOS only through the online jobs. The money caps and what the third review held and this repair did not touch were not tried again. Records of other sources (no source now sends typed text that way).

MERGE VERDICT: YES
