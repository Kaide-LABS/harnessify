# Lean (Job 1 of the big push): what was built

**Built:** `hfy on lean`, `hfy off lean`, `hfy lean status`, `hfy lean allow <tool>`, and the guide [LEAN.md](../LEAN.md). Off by default. No paid call was made. The settings file is changed entry by entry, compared once more and swapped as a whole; if it is not valid, is a link or changed meanwhile, nothing is written. On then off gave the same bytes for nine kinds of file (none, empty, CRLF with a byte-order mark, doubled keys, ...), alone and in eight orders with the scout.

**Different from the plan**

1. **Four tools go off, not 13:** `Workflow`, `ScheduleWakeup`, `ReportFindings`, and `PushNotification` (not seen in this test). Claude Code 2.1.358 already sends only the names of the other nine. In the chat, three tools off made the first request 12,265 characters smaller, all 13 made it 12,316. All 13 go off only where `ENABLE_TOOL_SEARCH` is false (about 41,000 characters). The shared list still has 13 names; Job 2's `--lean` should follow the same rule.
2. No warning at `/code-review`: at low, medium and high its own text says not to call `ReportFindings`. `/loop 5m` needs only `CronCreate`, which stays on, so only `/loop` without a time warns.
3. `allow` gives tools back together that are useless alone. Without git, `NotebookEdit` stays on. The version is read from session records.
4. The note is nearer 100 tokens than 60 when all 13 are off.
5. Lines outside this job's files: `src/cli.ts` (the command), `src/setup/main.ts` (notes before the question), `src/setup/saved.ts` (lean's records), `src/setup/switch.test.ts` (three features); new `.github/workflows/lean.yml`. If the scout was switched on after lean, `off` also corrects the scout's record, or the scout would bring lean's entries back.

**Tests.** 49 for lean, two of them in the real Claude Code with a stand-in model. The whole suite on Linux, before the last small edits to lean: 1,713 tests, 1,644 passed, 69 skipped, none failed. Of 45 planted faults 35 were caught at once and six after stricter tests; four were in lines that repeat what others do: three removed, one kept as a second safeguard. Online: all 50 parts of the last code commit (78d7b2c) are green, on Linux, Windows and macOS.

**Not proven**

- Real tokens and money. By its characters the start shrinks by about 4,400 tokens; P1 asks for 4,000, so it is close.
- Whether work gets worse, and whether Claude really says the sentence.
- `/loop` in the chat was tried by hand on Linux only; the chat on Windows and macOS not at all.
- `hfy remove` does not find a folder that was moved after `on`. Orders of undoing with `adapt` were not tested.
- If git does not ignore the settings file, lean warns, but does not hide it.

**Paid proof P1.** Signed in, with this branch installed. Tried with a stand-in. Each run stops at $0.25; expect $0.50 to $1.00 in all.

```
mkdir p1 && cd p1 && git init -q && git commit -q --allow-empty -m start
size() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const u=JSON.parse(s).usage;console.log(u.input_tokens+u.cache_creation_input_tokens+u.cache_read_input_tokens)})'; }
ask() { claude -p "Reply with the single word OK." --model opus --max-budget-usd 0.25 --output-format json "$@" </dev/null | size; }
lean() { CLAUDE_CONFIG_DIR=$(mktemp -d) hfy on lean --yes >/dev/null; }   # an empty record, so all four go off
A="--setting-sources project,local --strict-mcp-config"; ask $A; lean; ask $A
hfy on search --yes >/dev/null; ask; hfy off lean --yes >/dev/null; ask; hfy off search --yes >/dev/null
```

It prints: plain, lean, lean with search, search. Then the chat: in a second new folder type `claude`, send the same sentence, leave; `lean`; the same again; `hfy lean status` shows both sizes. Last, `hfy job run` without and with `--lean`, once Job 2 is there. **Pass:** each pair differs by 4,000 or more, and Claude Code shows no warning about the entries.

READY FOR REVIEW: YES
