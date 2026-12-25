# `hfy cost`: the exact rules behind every figure

`hfy cost` follows these rules. `bench/cost_check.py` is a second script written from them; on made-up records both give the same figures. How to run the tool: [COST.md](COST.md).

## 1. Reading

- All files ending `.jsonl` under the records folder, at any depth, in order of their relative path (with `/`). Symlinks are not followed.
- Lines end at `\n`. A byte-order mark at the start of a file (also of the price file) is ignored. A line that is empty after trimming white space is not counted. Every other line counts in `lines`. A line that is not a JSON object is *broken* (`brokenLines`), except a last line of a file that has no line end: that is `cutOffLastLines`.
- Project of a file: its folder. If a part of the path is `subagents`, the project is the folder above the session folder that holds `subagents`.
- Only these records matter: `type` = `assistant`, `user`, or `system` with `subtype` = `compact_boundary`. Unknown fields and types are ignored.
- **Conversation (chain)**: one per file, plus one per `agentId` for lines with `isSidechain: true`. A chain is a *sub-agent* chain if its lines are sidechain lines, or the file is under `subagents/`, or its name starts with `agent-`. All others are *main* chains.
- **Request**: all `assistant` lines of a file with the same `message.id` (else `requestId`, else `uuid`, else the line itself). Lines without `message.usage`, and lines whose token counts are all zero, are skipped. Model, time (`timestamp`) and chain are those of the first line; the usage is that of the **last** line.
- Usage: `input_tokens`, `cache_read_input_tokens`, `output_tokens`; 1-hour writes are `cache_creation.ephemeral_1h_input_tokens`; 5-minute writes are `cache_creation.ephemeral_5m_input_tokens` plus whatever `cache_creation_input_tokens` holds beyond both. Missing, negative or non-numbers count as 0.
- Session of a request: the folder above `subagents`, else the line's `sessionId`, else the file name without `.jsonl`.
- Content blocks of all lines of a request count once each: a text or thinking block by its type and text, a tool call by its id.
- A tool result (`tool_result` block in a `user` line) belongs to the request that made the call with that `tool_use_id`, in the same file; each id once. Its size in tokens is counted over its `content` as below.
- **A message of the person**: a `user` line without `isMeta` and `isCompactSummary`, with no `tool_result` block, whose text (a string, or the `text` blocks joined with `\n`) is not empty and does not start with `<local-command-stdout>` or `[Request interrupted`. The next new request of that chain is marked *person* and every later new request of that chain keeps that text as its task, until the next one.
- *compacted*: the next new request of a chain after a `compact_boundary` line or a line with `isCompactSummary`.
- String lengths are UTF-16 code units.

### Tokens of a tool result

Data sent as base64 is never counted by its length. Going through `content`:

- a string: length / 4. A list: the sum of its items. Numbers, true, false and null: 0.
- an object with `type` = `image`: a *picture*, its data is `source.data`, else `data`.
- an object with `type` = `document`: `source.type` = `text`: the tokens of `source.data`; `content`: the tokens of `source.content`; anything else: a *PDF*, its data is `source.data`.
- an object with `type` = `base64` or `audio`: *encoded*, media type `media_type` (else `mimeType`), data `data`.
- an object that has a `mimeType` or `media_type` field (whatever it holds) and a string `data` or `blob`, or that has a string `blob` alone: *encoded*; media type `mimeType` (else `media_type`), data `data` if it is a string, else `blob`. A `blob` is always base64.
- any other object: the sum of the tokens of its values.

*Encoded*: media type `application/pdf` (any case): a PDF. Media type starting `image/`: a picture. Anything else: 1,600.

*Picture*: width and height are read from the decoded bytes (b[i] is byte i; BE/LE is the byte order):

- PNG (bytes 1–3 are `PNG`, at least 24 bytes): width BE32 at 16, height BE32 at 20.
- GIF (starts `GIF`, at least 10): width LE16 at 6, height LE16 at 8.
- WebP (starts `RIFF`, `WEBP` at 8, at least 30), by the four characters at 12: `VP8 `: LE16 at 26 and at 28, each the low 14 bits. `VP8L`: bits = LE32 at 21; width = low 14 bits + 1, height = next 14 bits + 1. `VP8X`: LE24 at 24 and at 27, each + 1. Anything else: unknown.
- JPEG (starts FF D8): from at = 2, while at + 9 ≤ length: if b[at] is not FF, unknown. m = b[at+1]. m = FF: at + 1. m in C0–CF but not C4, C8, CC: height BE16 at at+5, width BE16 at at+7. m = 01 or D0–D9: at + 2. Else at + 2 + BE16 at at+2.

Unknown size (also no data, or a width or height of 0): 1,600. Else s = min(1, 2576 / longer edge), w = floor(width × s), h = floor(height × s), tokens = min(4784, ceil(w / 28) × ceil(h / 28)). (The provider's rule for Claude 4.7 and later.)

*PDF*: 1,500 × max(1, the number of matches of `/Type\s*/Page(?![A-Za-z])` in the decoded bytes read as Latin-1). (1,500 is the least the provider states for the text of a page; the picture of the page is not added.)

## 2. Once over all files

- Files are ordered by (earliest timestamp of any line, latest timestamp, relative path). A file without any timestamp counts as earliest = +infinity, latest = -infinity.
- A request id belongs to the first file in that order. In later files it is a **copy**: it is part of that file's chain (it is what came before the next request) but is counted nowhere. A copy takes everything (tools, sizes, flags, model, session) from the owner. If a copy has more output tokens than the owner, the owner and all copies take the copy's usage.
- Chains are processed in file order, and within a file in order of first appearance.
- `--since`: requests older than the date are treated as copies.
- A session with no counted request does not exist.

## 3. Prices

`src/cost/prices.json`. A model name is looked up in lower case, without a trailing `[1m]` and then without a trailing `-YYYYMMDD`. Not there: no price. Haiku 5.5: if input + read + writes of a request is above 100,000, all its prices are 5 times higher. Money of a request = input × input price + read × read price + 5m writes × write5m + 1h writes × write1h + output × output price.

## 4. Tools and kinds

- *edit*: `Edit`, `Write`, `MultiEdit`, `NotebookEdit`. *look*: `Read`, `Grep`, `Glob`, `LS`, `NotebookRead`, `WebFetch`, `WebSearch`, `ToolSearch`, or a `Bash`/`PowerShell` command that only reads. *run*: any other `Bash`/`PowerShell` call. *other*: any other tool.
- A command only reads if it holds no `>`, and every piece between `&&`, `||`, `;`, `|` and line ends (empty pieces dropped, at least one left) starts with: `ls cat head tail grep rg find wc pwd tree stat file dir type echo cd get-content get-childitem select-string` (any case); or `git` followed by `status log diff show blame grep ls-files`; or `sed` with `-n` and without `-i`; `find` must have neither `-delete` nor `-exec`.
- **Kind of a request**: edit if it has an edit call, else other, else run, else look, else *talk* (no call).
- A request has *run a test* if a shell command matches `\b(npm (run )?test|pnpm (run )?test|yarn (run )?test|pytest|node [^\n]*--test|go test|cargo test|make test|mvn test|gradle test|dotnet test|vitest|jest)\b`, and *committed* if one matches `\bgit\b[^\n;&|]*\bcommit\b`.
- Code characters of an edit call: all strings under fields named `new_string`, `old_string`, `content`, `new_source`, at any depth. Note characters: all other strings in any call's input, plus text blocks.
- The *signature* of a look call is its name and its input, whatever the order of fields.

## 5. Each request in its chain

`ctx` = input + read + writes. `written` = 5m + 1h writes. `prev` = the request before it in the chain (copies included).

- gap = seconds since prev (0 if either has no time, or there is no prev). Below zero: counts 1 in `clockBackwards` and is taken as 0.
- *shortened*: prev exists and (compacted, or ctx < 0.7 × prev.ctx).
- *model changed*: prev exists and the looked-up names differ.
- **Stored again**: if shortened, `again` = written, cause `Other`. Else if prev exists, `again` = min(written, max(0, prev.ctx − read)); cause `Model` if changed, else `Pause1h` if gap > 3600, else `Pause5m` if gap > 300 and life (next line, the value of this request) is not 3600, else `Other`. Else 0.
- **lifetime** (`life`): 3600 or 300, by the last earlier request of the chain with writes (3600 if it had a 1h write). If there is none: 3600 if this request has a 1h write, else 300.
- **lifetime after** a request: 3600 or 300 by the writes of this or the last earlier request that had any; 300 if none had.
- What a request's tool results brought (`own` = the sum of their tokens). `next` = the request after it in the chain. If there is none or it is shortened: `brought` = `left` = own. Else grew = max(0, next.ctx − ctx − output); `left` = min(own, grew); `brought` = own if next is *person*, else max(own, grew).
- **write price** (`wp`): the mean price of this request's writes; with no writes, the 1h price if life = 3600, else the 5m price.
- *dirty*: files changed and not committed since. After each request: an edit call sets it, then a commit clears it. **boundary** = person and not dirty (before this request).

## 6. Shares, kinds, tokens

For every counted request: `requests`, `tokens.input/read/write/output`, `output.*` (section 10) and `clockBackwards`. A model without price adds only these, plus `unpriced.requests` and `unpriced.tokens` (ctx + output); it adds nothing to any money figure. With a price:

- `cost`; `share.input`, `share.read`, `share.output` are those parts; `share.storeNew` = write money − again × wp; `share.storeAgain<cause>` = again × wp; `share.readBeyond50k/100k/200k` = max(0, read − threshold) × read price.
- **Origins.** The tokens of a conversation belong to `start`, `person` or a kind. Kept for every chain, copies included:
  - first request: `start` = ctx, and that is *new*.
  - shortened: `start` = min(old start, ctx), `talk` = ctx − that, all other origins 0; nothing is new.
  - else if ctx ≥ prev.ctx: growth = ctx − prev.ctx is *new*; of it, if person, min(growth, prev's output) belongs to prev's kind and the rest to `person`; else all to prev's kind. The old tokens stay.
  - else: every old origin is multiplied by ctx / prev.ctx; nothing is new.
- Money of a counted request: `kind.<own kind>.steps` +1 and `.doing` + output money. *fresh* = input money + (written − again) × wp goes to the new tokens' origins, in proportion, as `.storing` (with no new tokens: to the old ones as `.carrying`). *carried* = read money + again × wp goes to the old tokens' origins as `.carrying` (with no old tokens: to the new ones as `.storing`).

## 7. A conversation with fewer tokens

`carried(request, off)`: for off ≥ 0: r = min(off, read); s = min(max(0, off − r), again); value = r × read price + s × wp. A negative `off` gives a cost: off × wp if again > read, else off × read price.

A **replay with restarts** walks a chain with `off` = 0 and a flag *at boundary* = false. For each request: if shortened, off = 0. No price: skip. size = prev.ctx − off. If prev exists, the request is not shortened, size > 30,000 + N and the rule says so: fresh = written − again; actual = input money + read money + write money; warm = not changed and not lost; whole = size × (read price if warm else wp); find = 2 × ((30,000 + N) × read price + 400 × output price); after = input money + wp × (N + fresh + (0 if warm else 30,000)) + read price × (30,000 if warm else 0) + find; saving = actual − after; off = max(0, ctx − 30,000 − N − fresh); flag = boundary. Otherwise saving = carried(request, off) if off > 0, else 0. The saving is counted if the request is not a copy. *lost* = gap > life − 60. The **noted** saving is the saving, minus on a restart whole + 4,000 × output price: the model writes the note (otherwise the note is free).

The same walk with the *built-in shortening* (N = 4,000): after = input money + wp × (30,000 + N + fresh) + whole + N × output price + find. It has no noted form.

## 8. Replays R1 to R3

- **R1**, main chains, three times: `r1.small` (N = 10,000), `r1.large` (N = 22,000), `r1.sameModel` (N = 10,000 on a chain where each request with cause `Model` is first rewritten: read + again; writes scaled by (written − again)/written, or 0 if written is 0; again 0; not changed; money recomputed). `saving` is split into `atBoundary` or `inside` by the flag; the noted saving likewise, under `r1.<name>.noted`. `r1.sameModel.cost` = the rewritten money of counted requests.
  - Rule: if changed and size ≥ 80,000: yes. Else if lost and size ≥ 80,000 (100,000 if life = 300): yes. Else if changed or lost: no. Else if boundary: size ≥ 100,000. Else size ≥ 150,000, size > 30,000 + N and K ≥ 2 × Kmin, with Kmin = (N × w + 2 × ((30,000 + N) × read price + 400 × output price)) / ((size − 30,000 − N) × read price), w = the 1h or 5m write price by life.
  - K: a *job* is the counted requests of a main chain from one boundary (or the first) to the next. Take the job lengths of the previous 20 main chains of the same project that had any. Fewer than 5 such chains: K = 20. Else K = max(5, median of all those lengths − since), where `since` = counted requests since the last boundary before this one (0 at the start; after each counted request with a price, 1 if it was a boundary, else +1).
  - `r1.pauses`: counted requests with prev, lost and prev.ctx ≥ 80,000; `r1.alreadyShortened`: those that are shortened. (No price needed.)
- **R2**, all chains: a run is a longest row of look requests with no *person* mark after the first. If it has 3 or more and their `left` tokens add up to 4,000 or more, `r2.runCost` += the money of its counted, priced requests. `r2.lookCalls` / `r2.repeats`: every look call of a counted request; a repeat if its signature was seen before in the project.
- **R3**, main chains: walking all requests, copies too. At a boundary, or the first request of the chain: *easy* = the project (any chain) has run a test, and the task text is easy. At any other *person* request: *easy* stays only if it was and this task text is easy. `r3.easyCost` += money of counted priced requests while easy. Easy text: at most 1,200 long, at most 3 different matches of `` `[^`\n]+`|[\w./\\-]*\w\.[A-Za-z]{1,5}\b|\b\w+\(\)|\b[a-z]+[A-Z]\w*\b|\b[A-Za-z]+_\w+\b `` (ASCII `\w`, `\b`), and no match of `auth|crypt|secret|password|payment|billing|migration|schema|deploy|\.github/|infra/` (any case).
- **Advice.** `advice.explorer.<case>`: sub-agent chains where every request is look or talk: money × (1 − redo) − the same tokens at Haiku 5.5 prices (its long-prompt rule applies), for counted priced requests not already on Haiku 5.5; redo: bad 0.5, likely 0.25, good 0.1. `advice.shorten`: main chains, built-in shortening when size ≥ 150,000. `advice.freshPerJob` and `advice.freshPerJobNoted` (noted saving): main chains, restart (N = 5,000) at every boundary.
- **Not switching**, all chains. home = the model of the chain's first request. For each counted priced request whose cause is `Model` or whose looked-up model is not home's: same = the request, or for cause `Model` the rewritten one of `r1.sameModel`. For cause `Model`, `noSwitch.reread` += money − money of same. If home has a price (at same's ctx): `noSwitch.repriced` += money − the tokens of same at home's prices.

## 9. Helper (b): `helper.<case>`, main chains

| case | start | more | redo | ask | report |
|---|---:|---:|---:|---:|---:|
| bad | 20000 | 1.5 | 0.5 | 500 | 200 |
| likely | 10000 | 1.2 | 0.25 | 300 | 200 |
| good | 5000 | 1.0 | 0.1 | 200 | 200 |

*Strong* request: priced and not Haiku 5.5. A **row** is a longest row of 2 or more strong requests of kind look or run; no request after the first is person, shortened or changed. Walk the chain with off = 0 (0 again when shortened). Every counted priced request adds carried(request, off). After the last request of a row, with `first` = its first request and `last` = its last:

- brought = sum of `brought`; gone = sum of `left`; written = sum of output tokens;
- was = Σ over the row (money − carried(x, off)) + wp of last × `left` of last (this last part only if a request follows last and is not shortened);
- ask = money of first − carried(first, off) − output money of first + ask × (output price of first + wp of first) + report × wp of first;
- **breaks that stay.** next = the request after last, if there is one and it is not *person*. end = next, else last. idle = end time − first time (0 if either has no time). The main conversation waits: wait = (wp of first − read price of first) × max(0, ctx of first − off + ask + report) if idle > (lifetime after first) − 60, else 0; also 0 if next exists and is a pause (cause `Pause1h` or `Pause5m`, again > 0, priced), has cause `Model`, or is shortened: it is paid there. The helper waits: waits = how many of the requests after first in the row, and next, have gap > 240 (a sub-agent is stored for 5 minutes).
- helper: n = ceil(rows × more) + 1 where rows = requests in the row; size_k = start + ask + k × g, g = (brought + written) × more / n, k = 0..n−1; at Haiku 5.5 prices for size_k: (start + ask if k = 0 else g) × write5m + (size_k − that) × read + (written × more / n) × output; the last also report × output + waits × size × (write5m − read);
- saving = was × (1 − redo) − ask − wait − helper, counted if `first` is not a copy (also `helper.rows` +1 and `helper.steps` + rows, once);
- off += (1 − redo) × (gone + written) − ask − report.

## 10. Code, notes, thinking; typist (c): `typist.<case>`, all chains

code = code characters / 4, notes = note characters / 4; if their sum is above the output tokens, both are scaled down to it; thinking = output − code − notes. `output.code/notes/thinking` for every counted request.

| case | notes | fails | readBack | context |
|---|---:|---:|---:|---:|
| bad | 0.5 | 0.3 | 1 | 10000 |
| likely | 0.35 | 0.15 | 0.5 | 6000 |
| good | 0.2 | 0.05 | 0 | 3000 |

Walk each chain with off = 0 (0 when shortened). Only strong requests: smaller = carried(request, off) (0 if off is 0). Every try costs its notes and is read back; a failed one is then typed by the strong model as before. If code > 0:

- gone = (1 − notes − readBack − fails) × code (below zero: the conversation gets longer);
- stored = wp × gone; if no request follows, or the next is shortened, stored = min(0, stored);
- again = fails × read price × max(0, ctx − off): one more request to see the failure;
- prompt = context + notes × code;
- part = output price × (1 − notes − fails) × code + stored − again − (prompt × Haiku input + code × Haiku output, at Haiku prices for `prompt`); then off += gone.

`typist.<case>` += smaller + part (part 0 without code). Counted if not a copy. `typistAfter.<case>` (the typist after the helper, for the combined figure; all chains) += smaller' + part, where in a main chain smaller' = share × (carried(request, h + off) − carried(request, h)), h = the helper's off when that request was walked, share = redo of the case for the second and later requests of a row, else 1; in a sub-agent chain smaller' = smaller.

## 11. Pauses (d): `keep.<case>`, `keepAfter.<case>`, main chains

A **pause** is a priced request with cause `Pause1h` or `Pause5m` and again > 0. `pauses.count`, `pauses.cost` (= again × wp), and the `pauses` list (main chains, counted): minutes = gap / 60, tokens = again, storedAgain, reads = floor(gap / 3300), keptInstead = reads × read(prev.ctx) + read price × again, where read(size) = max(0, size) × read price + 10 × output price.

Cases: a pause of at most 3 reads is bridged (bad, likely), or any (good). In a longer pause up to `pays` reads are paid for nothing: 10 (bad), 3 (likely). So the bad case never saves more than the likely one on the same pauses. `keep` is alone. `keepAfter` is after (b) and (c): off = helper off + typist off as they were when that request was walked (before its own row or code was added), share = redo of the case for the second and later requests of a row, else 1 (`keep`: off 0, share 1). For each priced request of the chain:

- if a pause: again' = share × max(0, again − max(0, off)); n = floor(gap / 3300); c = read(prev.ctx − off); restore = (wp − read price) × again'. good: max(0, restore − n × c). Else: restore − n × c if n ≤ 3, else −min(n, pays) × c.
- not a pause, bad and likely, with prev and gap ≥ 3300: − min(floor(gap / 3300), pays) × read(prev.ctx − off): the reads are also paid in a break after which nothing would have been stored again.
- always: − 5m writes × (write1h − write5m price) (one-hour storing is needed).

bad and likely also add, at the last request of the chain if it has a price, −pays × read(ctx − its off). good counts the chain only if the sum of all these values is above 0. Values on copies are not counted (they are part of that sum).

`combined.<case>` = helper + typistAfter + keepAfter.

## 12. Output

Every sum above, under `all` and `withoutLargest` (the session with the largest `cost` left out; ties by more requests, then first seen), and the same pair per model under `byModel`. A model name of the shape of a public Claude model name (the pattern in `printable`: `^claude-(?:(?:opus|sonnet|haiku|fable|mythos|instant)-)?\d{1,2}(?:-\d{1,2})?(?:-(?:opus|sonnet|haiku))?(?:-\d{8}|-latest)?(?:\[1m\])?$`) is printed in its looked-up form, and models with the same printed name are one. Any other is `unnamed-model-1`, `-2`, … in the order of the sorted raw names. `modelsWithoutPrice`; `byProject` (random label, cost); `bySession` sorted like the largest (session = rank); `pauses` with that session rank. `records`: files, filesNotRead, lines, brokenLines, cutOffLastLines, sessions.

`bySession` holds `restartSaving` (noted) and `restartSavingFreeNote`.

`passMarks`: if `unpriced.tokens` is more than 5% of all tokens (input + read + write + output), all four are null: too much is unpriced to judge (the text then prints no shares either). Else R1 = `r1.small.noted.saving` ≥ 15% of cost without the largest session; R1insideJobs = `r1.small.noted.inside` ≥ 5% of it; R2 = `r2.runCost` ≥ 8% of all cost; R3 = `r3.easyCost` ≥ 15% of all cost.
