# Research report -- Cheap, high-recall code search for a leading coding model: what works around the model without trained weights

Generated 2026-12-27T03:16:13.481Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years, with older foundational papers on retrieval where needed.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Claude Haiku 5.5 models and pricing
*Find the OFFICIAL documentation for "Claude Haiku 5.5 models and pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

Claude Haiku 5.5 (`claude-haiku-5-5`, released October 7, 2026) is Anthropic's current Haiku model, and the official pages confirm the repository's prices: $0.10 input, $0.01 cache read and $0.50 output per million tokens, each five times higher for any request whose prompt exceeds 100,000 tokens. Nothing is installed to enable it: call the Messages API with that model ID, or pin it in Claude Code. The main traps for `hfy find` are thinking being on by default, rejected Haiku 4.5 parameters, about 30% more tokens for the same text, and the 100k price cliff. No official page I read publishes Haiku 5.5 latency figures, so the 5-second limit has to be measured; this is a documentation item, so no retrieval papers are used.

**Key findings**
- Version and status: `claude-haiku-5-5`, released 2026-10-07, listed as Active (latest), retirement not sooner than 2027-10-07. It is a fixed ID with no date suffix.
- Limits: 1M-token context, 128k max output, default effort `medium`, adaptive thinking on by default, reliable knowledge cutoff June 2026.
- Price per million tokens, prompt up to 100,000: input $0.10, cache read $0.01, 5-minute cache write $0.125, 1-hour cache write $0.20, output $0.50. Read 2026-12-26.
- Price per million tokens, prompt over 100,000: input $0.50, cache read $0.05, 5-minute write $0.625, 1-hour write $1.00, output $2.50. Prompt length counts all input, including cache reads and writes, and each request is priced on its own.
- The repository's price file is confirmed for input, cache read, output and the 5x long-prompt tier. The brief does not mention cache-write prices, which the plan needs. US-only inference (`inference_geo: us`) multiplies all of them by 1.1.
- Calculated: $0.015 buys at most 150,000 uncached input tokens with zero output at the low tier. In general, input tokens + 5 x output tokens <= 150,000. Thinking tokens count as output.
- Calculated: an uncached request just over 100,000 tokens costs at least 100,000 x $0.50/1M = $0.05 (5 cents), more than three times the 1.5-cent limit. Only a heavily cached prompt above 100k could fit.
- Calculated (illustrative sizes): 10 parallel calls of 10,000 input and 500 output tokens each cost 10 x ($0.001 + $0.00025) = $0.0125, or 1.25 cents.
- Minimum cacheable prompt is 512 tokens (4,096 on Haiku 4.5). The default TTL is 5 minutes, with 1 hour optional. A cache entry is available only after the first response starts, so calls launched together do not share a cache that is not already warm.
- Standard rate limits for Haiku 5.5 (requests, input tokens, output tokens per minute): Start 4,000 / 2M / 400k; Build 10,000 / 5M / 1M; Scale 13,000 / 10M / 2M. Cache reads do not count toward the input limit. New organizations may start below Start tier.
- Thinking can be turned off on the direct API with `thinking: {type: 'disabled'}` at effort `high` or below. `xhigh` or `max` with disabled returns 400.
- In Claude Code, thinking cannot be turned off on Haiku 5.5; only the effort level changes how much it thinks. This differs from the direct API.
- Structured outputs are stable on Haiku 5.5 through `output_config.format`. A schema is compiled before the model runs, which can add latency, and is cached for up to 24 hours since last use.
- Token counting (`/v1/messages/count_tokens`) is free, has its own rate limit (5,000 requests per minute at Start tier) and returns an estimate.
- Latency: the docs rank Haiku 5.5 'Fastest' and the announcement calls it the 'fastest model to date' (vendor claim). I found no tokens-per-second or time-to-first-token figures on the pages read, so they do not replace the repository's 1.3-second-per-sequential-call figure.
- Vendor claim, not independently confirmed: Haiku 5.5 costs about 75% less to run on average than Haiku 4.5.
- Retention: the privacy page says API inputs and outputs are deleted within 30 days by default, with exceptions; content flagged by safety systems may be kept up to 2 years. Zero data retention is a separate arrangement. Haiku 5.5 is not on the list of models that require 30-day retention.

**Recommendations**
- Treat the price question as confirmed. Cite the official pricing page with the date 2026-12-26 and add the cache-write prices to the cost table.
- Set a hard per-request prompt cap well below 100,000 tokens (for example 90,000, an estimate that leaves counting margin). Include system prompt, schema overhead and cache reads in the count. Split a 10,000-file listing into parallel shards instead of one long prompt.
- Start the scout with `thinking: {type: 'disabled'}` on the direct API, or `output_config.effort: 'low'` with adaptive thinking. Compare the two as a separate plan step, measuring recall, cost and time.
- Before comparing with the 70.9% baseline, check which model, effort and thinking setting produced it. If it was Haiku 4.5 or an unset default, re-baseline first; token counts and behaviour differ.
- Re-measure token counts with `model: claude-haiku-5-5`. Do not carry over Haiku 4.5 counts.
- Pin the full ID `claude-haiku-5-5`. Do not use the `haiku` alias, which still resolves to Haiku 4.5 on several third-party providers.
- Never send `temperature`, `top_p`, `top_k`, `budget_tokens` or an assistant prefill. Votes among many Haikus cannot be diversified by temperature, so vary the input (shard, order or prompt) and test whether the votes differ at all.
- Read content blocks by `type`, and check `stop_reason` for `refusal` and `max_tokens` before parsing. On failure, fall back to the local candidate list.
- For output, use one fixed JSON schema (for example an array of candidate numbers), validate IDs and lines in code, and re-read the files so every shown line exists now. Do not build a per-question enum of paths or symbols.
- For parallel calls that share a prefix, either accept cache writes on all of them (1.25x input price) or warm the cache first with `max_tokens: 0`. A warm-up in the question path is an extra sequential step and must be counted in the 5 seconds. Pre-warming cannot be combined with structured outputs or streaming.
- Set a client timeout and retry limit that fit 5 seconds. The TypeScript SDK defaults are 10 minutes and 2 retries.
- Avoid adding a heavy default dependency: call `/v1/messages` with Node's built-in `fetch`, or keep the SDK only if the repository already ships it. SDK 1.25.0 is listed at about 23 MB unpacked in the npm registry.
- If `hfy` calls the model through Claude Code instead, use `--bare` (needs `ANTHROPIC_API_KEY`), `--tools ''`, `--system-prompt`, `--model claude-haiku-5-5`, `--effort low`, `--no-session-persistence` and `--output-format json`. Measure startup overhead separately.
- For paid tests, set a Console spend limit as a second stop behind each test's stop amount. Handle the resulting 400, or the 429 without `retry-after` for tier caps. Do not use the Batch API to time anything.
- In the privacy table, state that code goes to the provider the user has switched on, under that account's retention terms. Do not put code or private paths into JSON schema property names, enums or patterns, which are cached separately for up to 24 hours.

**current version:** Model claude-haiku-5-5 (released 2026-10-07). API version header 2026-10-21 (2023-06-01 is still listed). TypeScript SDK @anthropic-ai/sdk 1.25.0 per the npm registry.

**api surface**
- POST https://api.anthropic.com/v1/messages
- Headers: `content-type: application/json`, `anthropic-version: 2026-10-21`, and `x-api-key` or `Authorization: Bearer <key>`
- Body: `model: 'claude-haiku-5-5'`, `max_tokens`, `system`, `messages` (must end with a user turn)
- `thinking: {type: 'disabled'}` or `{type: 'adaptive'}`
- `output_config: {effort: 'low'|'medium'|'high'|'xhigh'|'max', format: {type: 'json_schema', schema: {...}}}`
- `cache_control: {type: 'ephemeral'}` (optionally `ttl: '1h'`), up to 4 explicit breakpoints; pre-warm with `max_tokens: 0`
- Response fields: `content[].type`, `stop_reason`, `stop_details.category`, `usage.input_tokens`, `usage.cache_creation_input_tokens`, `usage.cache_read_input_tokens`, `usage.output_tokens`
- POST /v1/messages/count_tokens (free, estimate)
- GET /v1/models/claude-haiku-5-5 (capabilities and limits)
- Optional SDK: `npm install @anthropic-ai/sdk` (Node.js 20 LTS or later), with `maxRetries` and `timeout` options
- Claude Code route, only if `hfy` uses it (not known to me [uncertain]): `claude --bare -p --model claude-haiku-5-5 --effort low --tools '' --system-prompt ... --output-format json --json-schema ... --no-session-persistence`

**pitfalls**
- Breaking from Haiku 4.5: `thinking: {type: 'enabled', budget_tokens: N}` returns 400; assistant prefill returns 400 even with thinking off; `temperature`, `top_p` and `top_k` must be removed (API version 2026-10-21 rejects them on every model).
- Thinking is on by default. Responses can start with thinking blocks, and a small `max_tokens` can end the reply before any text.
- The same text is about 30% more tokens than on Haiku 4.5.
- Crossing 100,000 prompt tokens reprices the whole request at 5x. Cached tokens count toward the threshold.
- Safety classifiers can return `stop_reason: 'refusal'` (categories include `cyber` and `frontier_llm`), with no server-side fallback. Security or ML repositories could trigger this on a code search (my inference). Resending the same request usually refuses again.
- Prompts asking the model to write out its reasoning can be refused as `reasoning_extraction`.
- With thinking off plus structured outputs plus your own tools, the model may skip a needed tool call.
- Structured outputs do not enforce numeric limits or array limits beyond `minItems` 0 or 1, so cap the result count in code. Changing the schema triggers recompilation and can cause `schema_compilation_rate_limit_exceeded` (429) or 529.
- Changing `output_config.format`, top-level effort or the thinking type between requests can invalidate the prompt cache.
- A sudden burst of parallel calls can hit a ramp limit (429, `ramp_limit_exceeded`) even under the per-minute limits.
- A monthly tier-cap 429 has no `retry-after`, and retrying fails until access resumes. A self-set spend limit returns 400 instead.
- SDK major versions released 2026-10-21 (TypeScript 1.0.0) are breaking: the key is sent as `Authorization: Bearer`, which affects proxies that read `X-Api-Key`, and a client holds one credential.
- TypeScript SDK timeouts and connection errors are retried twice by default, which can silently exceed the 5-second limit.
- Claude Code: without `--bare`, `claude -p` loads the project's hooks, MCP servers and CLAUDE.md, even in an untrusted folder. This matters for the secrets and private-code rules.
- Claude Code: thinking cannot be switched off for Haiku 5.5. Whether `MAX_THINKING_TOKENS=0` has any effect on it is unclear [uncertain].
- Claude Code: the `haiku` alias is Haiku 5.5 on the Anthropic API but Haiku 4.5 on Bedrock, Google Cloud, Foundry and Claude Platform on AWS.

*As of: 2026-12-26 (pages read on this date; the newest release-note entry seen was dated 2026-12-22)*

**Sources**
- [Claude Haiku 5.5 model overview](https://platform.claude.com/docs/en/models/haiku-5-5/overview) (official-docs) -- "Latest. Released October 7, 2026. ... The minimum cacheable prompt length is 512 tokens."
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes. Each request is priced on its own"
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "For high-volume, latency-sensitive tasks such as classification, extraction, and routing"
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "the same input text produces approximately 30 percent more tokens on Claude Haiku 5.5 than on Claude Haiku 4.5"
- [What's new in Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5) (official-docs) -- "Adaptive thinking is on by default."
- [Prompting Claude Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5) (official-docs) -- "Claude Haiku 5.5 has no server-side fallback."
- [Effort](https://platform.claude.com/docs/en/build-with-claude/effort) (official-docs) -- "Claude Haiku 5.5 supports all five effort levels, and medium is the default."
- [Turn off thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/turn-off) (official-docs) -- "Claude Haiku 5.5 and Claude Opus 5 take disabled, at high effort or lower."
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "A cache entry becomes available only after the first response starts."
- [Rate limits](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "The API's default ITPM rate limits count only uncached input tokens."
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) (official-docs) -- "The API compiles a JSON output schema before Claude runs, which can add latency for a large schema."
- [Structured outputs schema rules](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules) (official-docs) -- "Array constraints beyond minItems of 0 or 1"
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) (official-docs) -- "Token counting is free to use but subject to requests per minute rate limits"
- [Claude API errors](https://platform.claude.com/docs/en/api/errors) (official-docs) -- "Claude 4.6 and later models and Claude Mythos Preview do not support prefilling assistant messages."
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The temperature, top_p, and top_k request parameters are removed."
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21) (official-docs) -- "[removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]"
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "API version 2026-10-21 was released; TypeScript SDK 1.0.0 sends it by default and includes breaking changes."
- [TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript) (official-docs) -- "By default, the SDK retries certain errors up to two times (three attempts in all)."
- [Reducing latency](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency) (official-docs) -- "For speed-critical applications, Claude Haiku 5.5 offers the fastest response times"
- [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) (official-docs) -- "if a chat or session is flagged, Anthropic may retain inputs and outputs for up to 2 years."
- [How long do you store my organization's data?](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) (official-docs) -- "within 30 days of receipt or generation"
- [Claude Code model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "You can't turn thinking off on Opus 5.5 and later, Sonnet 5.5 and later, Haiku 5.5, or the Fable models."
- [Claude Code: run programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "If you omit --bare, claude -p runs the hooks in a project's .claude/settings.json and connects the MCP servers in its .mcp.json"
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Use "" to disable all"
- [Introducing Claude Haiku 5.5 (announcement)](https://www.anthropic.com/claude-haiku-5-5) (article) -- "fastest model to date"
- [npm registry: @anthropic-ai/sdk latest](https://registry.npmjs.org/@anthropic-ai/sdk/latest) (other) -- "version 1.25.0"


### Official documentation: Grok Build
*Find the OFFICIAL documentation for "Grok Build": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

Grok Build is SpaceXAI's coding agent, with a terminal UI (`grok`) and a desktop app (the former Cursor) that are documented separately; on 2026-12-26 the installer feed for the unified terminal CLI returned 2.0.25, and the newest desktop release listed was 3.35 (2026-12-16). For this build it is reference material only, not a dependency, and no `hfy find` code needs to install or call it. The documented ideas that need no trained weights are bounded ripgrep search, a size-budgeted directory map with collapsed summaries, a separate read-only Explore context running searches in parallel, a local n-gram text index and a tree-sitter code graph. Ignore-file behavior differs between the surfaces and should not be taken as a secrets safeguard.

**Key findings**
- Versions: https://x.ai/cli/unified/latest returned 2.0.25 on 2026-12-26. The changelog view on grok.com showed 2.0.13 (2026-12-05) as its newest CLI entry, so it lags the feed or was shown only in part.
- A legacy channel still exists: https://x.ai/cli/stable returned 1.0.116, and the npm package @xai-official/grok has `latest` = 1.0.116 and `alpha` = 1.0.121. 2.0.5 (2026-11-30) is the unified release that merged Grok Build with Cursor's agent harness.
- Desktop app: 3.35 (2026-12-16), 3.34 (2026-12-10), 3.33 (2026-12-09), per the grok.com changelog.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Desktop (Agents Window) docs: Instant Grep is 'a custom search engine that outperforms ripgrep on large codebases'. This is a VENDOR CLAIM; the pages opened give no figures and I found no independent confirmation.
- The same page says Instant Grep builds and queries its index on the user's machine, supports full regex, and that Grok Build 'does not store embeddings of your codebase for search'. A file the agent opens can still be sent in the model request.
- The vendor's engineering post (Cursor, 2026-03-23) describes the index as sparse n-grams, stored as a memory-mapped hash lookup table plus a postings file. It reports `rg` calls over 15 seconds but states no numeric speed-up in the text. My inference: an exact-match index changes search latency, not which matches are found, so it is not by itself a recall gain.
- Desktop Explore subagent (vendor docs): its own context window, 'a faster model' that is not named, many parallel searches. The vendor gives '10 parallel searches in the time a single main-agent search would take' and says five subagents use roughly five times the tokens of one agent. Neither figure was independently confirmed.
- Terminal CLI `explore` is a built-in read-only subagent. The repo user guide says it inherits the parent session's model unless `[subagents.models]` overrides it, and that subagents nest only one level.
- Public CLI source: the grep tool runs the `rg` binary, not an index (unless the file system supplies its own content search). Timeout is 20 s (60 s under WSL). `head_limit` defaults to 200 lines (max 2,000) in content mode and 500 entries (max 10,000) in file or count mode. Lines are capped at 1,000 characters and output at 40 KB by default.
- Public CLI source: `list_dir` builds a breadth-first tree within 10,000 characters. A directory that does not fit is collapsed to a count with its top 3 extensions, for example `[50 files in subtree: 50 *.rs]`. It needs no model call.
- The CLI repo has an `xai-codebase-graph` crate: tree-sitter parsing, a scope graph for go-to-definition, a disk cache and incremental updates from file events. The configuration guide lists `[features] codebase_indexing` ('code graph indexing', default true). I did not confirm that the agent's search tools use this graph [uncertain].
- The CLI source is public at github.com/xai-org/grok-build, with first-party code under Apache-2.0. The newest commits shown were dated 2026-09-29 and the version crate declares 1.0.45, so source-derived facts describe the 1.0.x line. Whether they still hold in the 2.0 harness is [uncertain].
- None of the pages opened publishes recall or precision for Grok Build code search, or per-search cost or latency for Explore.

**Recommendations**
- In the spec's research section, give terminal and desktop Grok Build separate entries, each with a source link and 'opened 2026-12-26'.
- Label the Instant Grep speed statement and the Explore parallel-search and token figures as vendor claims.
- Copy as ideas, without trained weights: (a) bounded ripgrep output with explicit 'at least N' truncation counts; (b) a character-budgeted directory map with collapsed subtree summaries; (c) parallel searches in a context separate from the leading model; (d) a tree-sitter definition index as a candidate source. Each still needs its own test on this repository's stored material; Grok Build's docs give no recall evidence for any of them.
- Do not treat an n-gram index as a recall step. Consider it only if measured search time on the 10,000-file project threatens the 5-second limit.
- Do not add Grok Build or its Rust crates as a dependency of `hfy find`. It is a separate binary, and the brief rules out heavy default installs.
- Do not run Grok Build over private code for comparison unless xAI is the AI service the user has switched on.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Cite the version by channel and date (for example 'CLI 2.0.25, unified feed, 2026-12-26'), and mark source-code observations as '1.0.x public source'.

**current version:** Grok Build CLI 2.0.25 (unified feed, read 2026-12-26). Legacy channel 1.0.116. Desktop 3.35 (2026-12-16, newest listed in the changelog).

**api surface**
- No runtime use: the build is a written spec about `hfy find`; Grok Build is studied, not called or installed.
- Desktop behaviors to cite: Instant Grep (local index, regex and word-boundary matching); Explore subagent (separate context, faster model, parallel searches).
- Terminal tools to cite from public 1.0.x source: `grep` (ripgrep wrapper with `head_limit` and output caps), `list_dir` (10,000-character budgeted tree), `xai-codebase-graph` with `[features] codebase_indexing`.
- Terminal subagent settings: `explore` type, `[subagents.models]`, `[subagents.toggle]`, `GROK_SUBAGENTS`.
- Ignore and secret controls: `[tools] respect_gitignore`, `GROK_RESPECT_GITIGNORE`, sandbox `deny` lists in `sandbox.toml`, desktop `.cursorignore` and `.cursorindexingignore`.
- Only if someone later runs a paid comparison (not needed for the spec): `grok -p "<prompt>" --output-format json --no-auto-update`, with `-m`, `--tools`, `--disallowed-tools`, `--max-turns`, `--cwd`.

**pitfalls**
- Two channels with different version lines: npm `latest` and x.ai/cli/stable give 1.0.116, while the unified feed gives 2.0.25. Quoting npm as current would be wrong.
- The repo README still shows `x.ai/cli/install.sh`, while the docs overview shows `x.ai/cli/unified/install.sh`. The README path probably installs the legacy line [uncertain].
- The 2.0 change (2026-11-30) swaps in a newer agent harness. The what's-new page lists no breaking changes or removals, but does say Rhai workflows are converted to `.js` and offers a rollback command.
- The 2.0 installer can also create `agent` and `cursor-agent` command names, which matters on machines that have the old Cursor CLI.
- The terminal settings reference gives `respect_gitignore` a default of false, while the grep tool description says it respects `.gitignore` unless a broad glob is passed, and `list_dir` source defaults gitignore filtering on. Behavior differs by tool.
- Desktop docs say `.gitignore` and `.env*` are ignored by default, but terminal commands and MCP tools can still read them. The Terminal UI reads neither `.cursorignore` nor `.cursorindexingignore`.
- Built-in sandbox profiles do not deny `.env`. On Linux, custom deny globs are expanded at launch, so matching files created later are not covered.
- The docs disagree on CLI `explore`: the docs site says no shell, while the repo user guide says it runs shell commands.
- Instant Grep is documented on the desktop (Agents Window) pages. Do not assume the terminal CLI has it; the public 1.0.x grep source shows ripgrep.
- Breaking-change history is incomplete: x.ai/changelog/build and x.ai/build/changelog returned HTTP 403, and the grok.com mirror collapses 198 older releases, so the last two years were not fully reviewed [uncertain].
- The 2.0 'cloud send' feature pushes uncommitted files and unpushed commits to a new branch, a risk for private code and secrets.

*As of: 2026-12-26*

**Sources**
- [Grok Build overview (official docs)](https://docs.grok.com/build/overview) (official-docs) -- "It downloads the latest stable release and adds `grok` to your `PATH`"
- [Unified CLI version feed](https://x.ai/cli/unified/latest) (official-docs) -- "2.0.25"
- [Unified install script](https://x.ai/cli/unified/install.sh) (official-docs) -- "latest=$(download_file "${BASE_URL}/latest" 2>/dev/null) || latest="""
- [Legacy stable version feed](https://x.ai/cli/stable) (official-docs) -- "1.0.116"
- [npm registry: @xai-official/grok](https://registry.npmjs.org/@xai-official/grok) (other) -- "dist-tags: latest 1.0.116, alpha 1.0.121"
- [Grok Build changelog](https://grok.com/product/build/changelog) (official-docs) -- "Switch from the legacy Grok CLI with `grok update --channel unified`"
- [What's new in Grok Build 2.0](https://docs.grok.com/build/whats-new.md) (official-docs) -- "(paraphrase) Merges the legacy Grok CLI and `agent` CLI; roll back with `grok update --legacy-stable`"
- [Search (Agents Window)](https://docs.grok.com/build/agents-window/agent/tools/search.md) (official-docs) -- "a custom search engine that outperforms ripgrep on large codebases"
- [Subagents (Agents Window)](https://docs.grok.com/build/agents-window/subagents.md) (official-docs) -- "This enables running 10 parallel searches in the time a single main-agent search would take."
- [Subagents (Terminal UI)](https://docs.grok.com/build/features/subagents.md) (official-docs) -- "Read, list, and search only (no shell, no edits)"
- [Repo user guide: subagents](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md) (official-docs) -- "Searches, reads, greps, and runs shell commands, but does not edit files."
- [Settings reference (Terminal UI)](https://docs.grok.com/build/settings/reference.md) (official-docs) -- "(paraphrase) `[tools] respect_gitignore` default false; when true, search and read tools skip gitignored files"
- [Repo user guide: configuration](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md) (official-docs) -- "code graph indexing (default: true)"
- [Ignore files reference (Agents Window)](https://docs.grok.com/build/agents-window/reference/ignore-file.md) (official-docs) -- "The Terminal UI has no equivalent and does not read either file"
- [Repo user guide: sandbox](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md) (official-docs) -- "(paraphrase) Built-in profiles do not deny .env; a custom `deny` list is kernel-enforced, and on Linux needs bubblewrap"
- [Headless and scripting](https://docs.grok.com/build/cli/headless-scripting.md) (official-docs) -- "(paraphrase) `-p`, `--output-format plain|json|streaming-json`; use `--no-auto-update` in automation"
- [CLI reference](https://docs.grok.com/build/cli/reference.md) (official-docs) -- "--tools <LIST>, --disallowed-tools <LIST>, --max-turns <N>"
- [Repo user guide: headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md) (official-docs) -- "(paraphrase) JSON output includes `usage`, `modelUsage`, `total_cost_usd`; cost is omitted when marked partial"
- [xai-org/grok-build repository](https://github.com/xai-org/grok-build) (repo) -- "Grok Build is SpaceXAI's terminal-based AI coding agent."
- [grok-build commit history](https://github.com/xai-org/grok-build/commits/main) (repo) -- "(paraphrase) newest commits shown dated 2026-09-29"
- [xai-grok-version manifest](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-version/Cargo.toml) (repo) -- "version 1.0.45"
- [grep tool source](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-tools/src/implementations/grok_build/grep/mod.rs) (repo) -- "(paraphrase) spawns `rg`; 20 s timeout, 60 s on WSL; head_limit 200 content, 500 files/count"
- [list_dir tool source](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-tools/src/implementations/grok_build/list_dir/mod.rs) (repo) -- "[50 files in subtree: 50 *.rs]"
- [xai-codebase-graph source](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-codebase-graph/src/lib.rs) (repo) -- "(paraphrase) tree-sitter code graph with go-to-definition, disk cache and incremental IndexManager"
- [Fast regex search: indexing text for agent tools (Cursor, 2026-03-23)](https://cursor.com/blog/fast-regex-search) (article) -- "routinely see `rg` invocations that take more than 15 seconds"


### Official documentation: Claude Code headless mode
*Find the OFFICIAL documentation for "Claude Code headless mode": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

'Headless mode' is now documented as 'Run Claude Code programmatically': `claude -p` (`--print`), included in any Claude Code install, with latest 2.1.358 and stable 2.1.352 on 2026-12-26. If `hfy find` calls its Haiku scout this way, it should pin `claude-haiku-5-5`, pass the prompt on stdin, turn off tools, project settings, MCP servers, hooks and session saving, and parse JSON output. The main traps are that plain `-p` runs a repository's hooks and `.mcp.json` servers even in an untrusted folder, while `--bare` prevents this but does not work with a subscription login and is announced as the future default for `-p`. The official price page confirms the repository's Haiku 5.5 prices, and no official figure for `claude -p` start-up latency was found on the pages opened.

**Key findings**
- Versions: npm dist-tags show latest 2.1.358 and stable 2.1.352. The changelog dates 2.1.358 to 2026-12-24. The stable channel is typically about one week old.
- Install: native installer (install.sh, install.ps1, install.cmd), Homebrew, WinGet, apt/dnf/apk, or `npm install -g @anthropic-ai/claude-code` (Node 18+; it installs a native binary). Supported: macOS 13+, Windows 10 1809+, Ubuntu 20.04+, Debian 10+, Alpine 3.19+, 4 GB+ RAM, x64 or ARM64. Headless mode needs no separate switch.
- Exit code is 0 on success and non-zero on failure. With `--output-format json` the answer is in `result`, schema output in `structured_output`, and cost in `total_cost_usd` plus a per-model breakdown.
- On an API error such as failed sign-in or rate limit, `is_error` is true while `subtype` is still 'success'.
- `--bare` (added in v2.1.81, 20 March 2026) skips discovery of hooks, skills, commands, subagents, MCP servers, auto memory and CLAUDE.md to reduce start-up time. It does not use claude.ai login, Console login or CLAUDE_CODE_OAUTH_TOKEN; the Anthropic API then needs ANTHROPIC_API_KEY or apiKeyHelper. The docs say it will become the default for `-p` in a future release.
- Without `--bare`, `-p` in a never-trusted folder still uses settings-file hooks, the settings `env` block and helpers, and connects `.mcp.json` servers without asking. Project `permissions.allow` rules are not used.
- Piped stdin is capped at 10 MB; above that Claude Code exits with an error.
- Haiku 5.5 official price, opened 2026-12-26, for prompts up to 100,000 tokens: input $0.10, output $0.50, cache read $0.01, 5-minute cache write $0.125, 1-hour cache write $0.20 per million tokens. Over 100,000: $0.50, $2.50, $0.05, $0.625, $1.
- The repository's three figures (input, cached input, output) and its five-times tier are confirmed; the cache-write prices are extra. Prompt length counts cache reads and writes, and each request is priced separately. US-only inference multiplies token prices by 1.1.
- Haiku 5.5 was released 2026-10-07, ID `claude-haiku-5-5`, 1M context, 128k maximum output. It counts about 30% more tokens than Haiku 4.5 for the same text. Its comparative latency is listed as 'Fastest', with no seconds figure.
- The `haiku` alias resolves to Haiku 5.5 on the Anthropic API but to Haiku 4.5 on Bedrock, Google Cloud, Microsoft Foundry and Claude Platform on AWS. Calculated: Haiku 4.5 list price ($1 in, $5 out) is 10 times Haiku 5.5 at or below 100k.
- Thinking: adaptive and on by default, default effort medium, and thinking tokens count toward max_tokens. The API accepts `thinking: {type: 'disabled'}` at effort high or below; the Claude Code model page says thinking cannot be turned off for Haiku 5.5 in Claude Code.
- Prompt caching: minimum 512 tokens on Haiku 5.5, default lifetime 5 minutes. A cache entry is usable only after the first response starts, so simultaneous identical calls do not hit each other's cache.
- Calculated illustration, not a measurement: three parallel uncached calls of 40,000 input and 1,000 output tokens (thinking included) cost 3 x (40,000 x 0.10 + 1,000 x 0.50) / 1,000,000 = $0.0135, under the 1.5 cent limit. Claude Code's own added tokens are not included.
- In `-p`, ANTHROPIC_API_KEY is always used when present, even if the user also has a subscription login.
- The API returns `stop_reason: 'refusal'` when Haiku 5.5's safety classifiers decline; categories include `cyber` and `frontier_llm`, and there is no server-side fallback.

**Recommendations**
- Decide first whether the scout calls the Messages API directly or spawns `claude -p`. Direct calls give control of thinking, max_tokens and cache breakpoints with no CLI start-up. Use `claude -p` only for users whose switched-on service is Claude Code itself. This is a design judgement from the documented differences, not a measured comparison.
- Candidate subscription-compatible call, untested as a combination [uncertain]: `claude -p --model claude-haiku-5-5 --effort low --output-format json --json-schema <schema> --system-prompt-file <file> --tools "" --strict-mcp-config --setting-sources user --settings '{"disableAllHooks":true}' --no-session-persistence`, with question and candidates on stdin.
- For API-key users, add `--bare` and keep `--tools ""`. Do not add `--bare` for subscription users, and set the flags explicitly so a change of default does not silently alter behaviour.
- Measure wall time and input tokens of this call before planning rounds. Set the earlier report's 'at least 1.3 s per sequential call' against a fresh `claude -p` timing; no official start-up figure was found. A short paid test is enough.
- Check whether `--json-schema` adds a model turn and whether CLAUDE.md files still load under `--setting-sources user` [uncertain]. Read the turn count and input tokens in the JSON output.
- Pin the full model ID and set CLAUDE_CODE_EFFORT_LEVEL deliberately in the child environment, because it overrides `--effort`. On providers where Haiku 5.5 is absent or named differently, report the model and price actually used.
- Filter secret and ignored files inside `hfy` before anything is sent. Do not rely on Claude Code deny rules or `.claudeignore`. Verify every returned line against the file on disk.
- Keep each request at or below 100,000 prompt tokens, including cache reads and CLI overhead.
- For 'many Haikus with a vote', budget parallel calls as uncached, or send one first and wait for its response to begin, which costs sequential time.
- Require `is_error` false, `structured_output` present and exit code 0. Handle refusals, retries and timeouts by falling back to the local candidate list. Enforce your own deadline under 5 s; to stop a run, send SIGINT before SIGTERM.
- For paid tests, use `--max-budget-usd` as a guard but keep your own stop total, since spend can pass the cap and costs are client-side estimates.
- Do not make Claude Code a new default dependency, do not collect or relay claude.ai credentials, and have the owner check the legal page before shipping a feature that spends a user's subscription through `claude -p` [uncertain].

**current version:** Claude Code 2.1.358 (latest, 2026-12-24); 2.1.352 (stable channel)

**api surface**
- `claude -p` / `--print`: non-interactive run; prompt as argument and/or piped stdin (10 MB cap)
- `--model claude-haiku-5-5`
- `--effort low|medium|high|xhigh|max`
- `--output-format text|json|stream-json`
- `--json-schema '<schema>'` with json output: read `structured_output`
- `--system-prompt` / `--system-prompt-file`: replaces the default prompt and also drops the git status snapshot
- `--tools ""`: disables all built-in tools
- `--strict-mcp-config`, `--setting-sources user`, `--settings '{"disableAllHooks":true}'`: limit what the repository can run
- `--bare`: API key or apiKeyHelper only
- `--no-session-persistence`: no transcript saved to disk
- `--max-turns N` and `--max-budget-usd X`: print mode only
- `--permission-prompts none` (v2.1.259+) if any tool is ever enabled
- Result fields: `is_error`, `subtype`, `result`, `structured_output`, `total_cost_usd`, `modelUsage`, `duration_api_ms`
- Environment: ANTHROPIC_API_KEY, CLAUDE_CODE_EFFORT_LEVEL, ANTHROPIC_DEFAULT_HAIKU_MODEL, API_TIMEOUT_MS (default 600000), CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

**pitfalls**
- Plain `-p` can execute a repository's hooks and connect its MCP servers with no trust prompt. This matters for a tool run over arbitrary projects.
- `--bare` breaks subscription sign-in and is announced as the future default for `-p`.
- Before v2.1.286, `--bare` limits held only partly: system reminders were still sent and background tasks stayed available.
- v2.1.302+: `-p` with no permission mode starts in Manual mode, so calls needing approval are denied; earlier versions could start in auto mode in some setups.
- `--json-schema` regressions were fixed in 2.1.354 (false success on a content-filter stop, among others). The stable channel (2.1.352) predates that release.
- A successful-looking `subtype` can accompany `is_error: true`; `structured_output` can be absent.
- Read deny rules do not reliably stop Bash from reading secrets (for example `grep -r`), and `.claudeignore` has no effect.
- Session transcripts, which may contain private code, are stored in plaintext locally for 30 days by default unless persistence is off.
- Calling by alias can select Haiku 4.5 on third-party providers, at 10 times the list price (calculated) and with a different tokenizer and API behaviour.
- Haiku 5.5 versus 4.5: `budget_tokens`, non-default sampling parameters and assistant prefill can return errors; responses may begin with thinking blocks; about 30% more tokens for the same text.
- `total_cost_usd` is a client-side estimate. Whether it applies the over-100k Haiku tier was not verified [uncertain].
- The default API timeout and automatic retries are far longer than a 5 s budget, so `hfy` needs its own deadline.
- The Claude Code SDK was renamed to the Claude Agent SDK; its v0.1.0 stopped using Claude Code's system prompt by default. This affects SDK users, not the CLI call.
- v2.1.348: `-p` stops before a Claude plan's chat continues on a Console API key. This affects resumed sessions, not independent one-shot calls.

*As of: 2026-12-26 (all pages opened that day; Claude Code latest 2.1.358, stable 2.1.352)*

**Sources**
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Restrict which built-in tools Claude can use. Use "" to disable all"
- [Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "The npm package requires Node.js 18 or later"
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "(fetch-tool summary) 2.1.354: fixed `claude -p --json-schema` reporting success when the content filter stopped the reply (regression in 2.1.353)."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "latest: 2.1.358, stable: 2.1.352, next: 2.1.358"
- [Claude Code release v2.1.81](https://github.com/anthropics/claude-code/releases/tag/v2.1.81) (repo) -- "Added `--bare` flag for scripted `-p` calls"
- [Permissions](https://code.claude.com/docs/en/permissions) (official-docs) -- "(fetch-tool summary) Servers in .mcp.json: connected without asking. .claudeignore has no effect."
- [Permission modes](https://code.claude.com/docs/en/permission-modes) (official-docs) -- "(fetch-tool summary) In v2.1.302 and later, `claude -p` runs with no permission mode set start in Manual mode."
- [Authentication](https://code.claude.com/docs/en/authentication) (official-docs) -- "In non-interactive mode (`-p`), the key is always used when present."
- [Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "(fetch-tool summary) haiku resolves to Haiku 5.5 on the Anthropic API and Haiku 4.5 on other providers; thinking can't be turned off on Haiku 5.5."
- [Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "(fetch-tool summary) CLAUDE_CODE_EFFORT_LEVEL overrides --effort and /effort."
- [Data usage](https://code.claude.com/docs/en/data-usage) (official-docs) -- "Claude Code clients store session transcripts locally in plaintext under `~/.claude/projects/` for 30 days by default"
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview) (official-docs) -- "Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products"
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The Claude Code SDK has been renamed to the Claude Agent SDK"
- [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance) (official-docs) -- "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Claude Haiku 5.5 overview](https://platform.claude.com/docs/en/models/haiku-5-5/overview) (official-docs) -- "Released October 7, 2026."
- [What's new in Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5) (official-docs) -- "you can still turn thinking off with `thinking: {"type": "disabled"}` at `high` effort or below"
- [Prompting Claude Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5) (official-docs) -- "`low` is the cheapest and fastest level."
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "(fetch-tool summary) A cache entry becomes available only after the first response starts."
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "For high-volume, latency-sensitive tasks such as classification, extraction, and routing"


### Official documentation: Claude API prompt caching
*Find the OFFICIAL documentation for "Claude API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

Claude prompt caching is a generally available Messages API feature with nothing to install: add `cache_control: {"type":"ephemeral"}` to a content block, or once at the top level of the request. For `claude-haiku-5-5` the official pricing page confirms $0.10 input, $0.01 cache read and $0.50 output per MTok, five times those above 100,000 prompt tokens, plus cache-write prices ($0.125 for 5 minutes, $0.20 for 1 hour) that the plan must also count. For `hfy find`, caching helps only if an identical prefix of at least 512 tokens sits before an explicit breakpoint and is reused within the TTL. Parallel calls fired together on a cold cache do not share it, so cost and latency must be stated both cold and warm.

**Key findings**
- Price, Haiku 5.5 with prompts up to 100,000 tokens, per MTok (official pricing page, read 2026-12-26): input $0.10, 5-minute cache write $0.125, 1-hour write $0.20, cache read $0.01, output $0.50.
- Price over 100,000 prompt tokens: input $0.50, 5-minute write $0.625, 1-hour write $1.00, read $0.05, output $2.50. Prompt length includes cache reads and writes, and each request is priced on its own, so caching does not keep a large request in the cheap tier.
- The brief's repository price figures ($0.10 / $0.01 / $0.50, five times dearer above 100,000) are confirmed. Cache writes are a separate rate, 1.25x input for 5 minutes and 2x for 1 hour.
- Minimum cacheable prefix on Haiku 5.5 is 512 tokens (Haiku 4.5: 4,096). Shorter prefixes are processed without caching and return no error.
- Up to 4 breakpoints per request; automatic caching uses one of them. A write happens only at a breakpoint. A read looks back at most 20 blocks from a breakpoint.
- The default TTL is 5 minutes, refreshed on each use; `ttl: "1h"` is available. The lifetime is measured from the start of the request, so generation time counts against it. There is no way to clear the cache manually.
- Hits need a 100% identical prefix in the order tools, system, messages. A change at one level invalidates it and everything after it.
- A cache entry becomes available only after the first response starts. To get hits on parallel calls, send one, wait for its response to begin, then send the rest.
- Pre-warming uses `max_tokens: 0`: no output is billed, but a cache write is charged if the prefix is not already cached. It is rejected with `stream: true`, `thinking.type: "enabled"`, structured outputs, `tool_choice` of `tool` or `any`, and in Message Batches.
- Usage fields: total input = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`. `input_tokens` counts only what follows the last breakpoint.
- Calculated break-even against no caching (price multiples of input): 5-minute TTL, 1.25 + 0.1(N-1) < N, so it pays from the 2nd request; 1-hour TTL, 2 + 0.1(N-1) < N, so from the 3rd.
- Calculated budget ceiling: $0.015 / ($0.10 per 1,000,000) = 150,000 uncached input tokens per question, or 30,000 output tokens, not both. This holds only if each request stays at or below 100,000 prompt tokens.
- Calculated illustration (input only; 8 calls and a 50,000-token shared prefix are assumed sizes): all fired cold without caching = $0.040; all fired cold with `cache_control`, each writing = $0.050; one write then 7 reads = $0.00975. The first two exceed 1.5 cent.
- Haiku 5.5 was released 2026-10-07. Model ID `claude-haiku-5-5`, 1M context, adaptive thinking on by default, default effort `medium`, retirement not sooner than 2027-10-07.
- Cache-read tokens do not count toward input-tokens-per-minute limits; cache writes and uncached input do. Haiku 5.5 Start tier: 4,000 requests, 2,000,000 input tokens and 400,000 output tokens per minute. Separate ramp limits can return 429 after a sharp burst.
- Caches are never shared across organizations; on the Claude API they are also isolated by workspace. The docs say raw prompt and response text is not stored (subject to model-specific retention rules and legal or misuse exceptions), and KV representations and hashes are held in memory only.
- Dates from the release notes: caching beta 2024-08-14; generally available 2024-12-17; automatic read of the longest cached prefix 2025-01-15; 1-hour TTL without a beta header 2025-08-13; automatic caching 2026-02-19; cache diagnostics out of beta 2026-09-23. Workspace-level isolation is reported to date from 2026-02-05 [uncertain] (seen only in a search summary).
- The latest `anthropic-version` is `2026-10-21`; `2023-06-01` is still listed. No latency figure for cached Haiku 5.5 requests was found on the pages read. The 'up to 80 percent' latency reduction is a vendor claim from the 2024 release notes.

**Recommendations**
- Use an explicit breakpoint at the end of the last stable block (instructions, then file map or other project material in a fixed order) and put the question and any per-call variation after it.
- Do not rely on top-level automatic caching for one-shot questions. It marks the last cacheable block, which here would be the changing question, so each call would pay the 1.25x write and might never read it back.
- State cost and time per question cold and warm, and require the 1.5 cent and 5 second limits to hold cold. Questions more than 5 minutes apart will not find a 5-minute entry.
- For voting or fan-out, do not fire N identical-prefix calls at once on a cold cache with `cache_control`. Either stream one and start the rest when its response begins, or send them uncached. Measure the added delay, since this is a serial dependency and the repository reports at least 1.3 seconds for a full extra sequential call.
- Count a pre-warm as a paid call in the cost table. Use it only where a later read is likely, and give it the same model, system, tools, thinking and effort as the real calls.
- Keep each request at or below 100,000 prompt tokens, counting cached tokens. Split large projects into shards below that size, and check sizes with token counting for `claude-haiku-5-5`.
- Set `thinking` and `output_config.effort` explicitly and hold them fixed. Test `thinking: {"type":"disabled"}` against low effort for cost, time and recall; this is a proposed test, not a documented gain.
- Log all three input usage fields, output tokens and `stop_reason` for every call in every paid test, and compute cost from them. Use cache diagnostics only when debugging unexpected misses.
- Do not design vote diversity around `temperature`, `top_p` or `top_k`; Haiku 5.5 requests should omit them. Vary the text after the breakpoint instead.
- Treat caching as a cost and latency measure only; the docs say it does not change output. Claim no recall or precision gain from it. Still check every shown line against the file on disk.
- Confirm how `hfy` reaches the model (direct API, cloud platform or a subscription tool) before assuming `cache_control` can be set. Bedrock `bedrock-runtime` rejects the top-level form with a 400.

**current version:** Generally available Messages API feature with no beta header and no separate feature version; cache type `ephemeral`; latest `anthropic-version` header is 2026-10-21.

**api surface**
- POST https://api.anthropic.com/v1/messages with headers `x-api-key` and `anthropic-version: 2026-10-21`
- `model: "claude-haiku-5-5"`
- Block-level breakpoint: `"cache_control": {"type": "ephemeral"}` on the last stable `system` or content block
- Optional `"ttl": "1h"` inside `cache_control` (longer-TTL entries must come before shorter ones)
- Optional top-level `cache_control` (automatic caching; not recommended for one-shot questions)
- Pre-warm: the same request prefix with `max_tokens: 0`, non-streaming
- `thinking: {"type": "adaptive"}` or `{"type": "disabled"}`, and `output_config.effort`, held constant across calls
- `usage.input_tokens`, `usage.cache_creation_input_tokens`, `usage.cache_read_input_tokens`, `usage.output_tokens`, and `usage.cache_creation.ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens`
- Debugging only: `diagnostics: {"previous_message_id": null or the previous response id}`
- Token counting endpoint with `model: "claude-haiku-5-5"` to size shards
- No install step: a JSON field on an HTTP request that Node can send directly

**pitfalls**
- Parallel calls sent together on a cold cache do not read each other's entry; with `cache_control` each can pay the write premium.
- A breakpoint on a block that changes every call (question, timestamp) writes every time and never hits.
- A prefix under 512 tokens is silently not cached; check that both cache usage fields are not zero.
- The 100,000-token price step counts cached tokens, and above it cache reads cost $0.05 instead of $0.01 per MTok.
- Changing tools, system, thinking or effort between calls can invalidate the cache. Non-deterministic ordering of file lists or JSON keys breaks the exact-prefix match.
- Haiku 5.5 runs adaptive thinking by default. Thinking is billed as output and counts toward `max_tokens`, so a small limit can stop before any text; select content blocks by `type`.
- Haiku 5.5 rejects assistant prefill and `thinking: {type: "enabled", budget_tokens}` with a 400; omit `temperature`, `top_p` and `top_k`.
- The same text is about 30% more tokens on Haiku 5.5 than on Haiku 4.5, so older token and cost estimates need recounting.
- Haiku 5.5 can return `stop_reason: "refusal"` and has no server-side fallback. Prompts asking it to write its reasoning in tags may be declined.
- API version 2026-10-21 returns a 400 for `temperature`, `top_p` or `top_k` on every model.
- Since 2025-05-01, `cache_control` for tool results and document sources belongs on the parent content block; elsewhere inside them it is a validation error.
- Automatic (top-level) caching returns a 400 on Amazon Bedrock `bedrock-runtime`. Bedrock and Google-managed Google Cloud isolate caches by organization only.
- A burst of fan-out calls can hit ramp limits (429 `ramp_limit_exceeded`) even under the per-minute limits; cache writes count toward them.

*As of: 2026-12-26 (official Claude Platform docs opened on that date; latest API version 2026-10-21; Claude Haiku 5.5 released 2026-10-07). No older retrieval papers were needed for this documentation item.*

**Sources**
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Cache writes occur only at the block you mark. Place it on the last block that stays identical across requests, and every subsequent request reads that same entry."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request’s prompt length counts all of its input tokens, including cache reads and cache writes. Each request is priced on its own"
- [Claude Haiku 5.5 overview - Claude Platform Docs](https://platform.claude.com/docs/en/models/haiku-5-5/overview) (official-docs) -- "The minimum cacheable prompt length is 512 tokens."
- [Claude Haiku 5.5 migration guide - Claude Platform Docs](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "Adaptive thinking is on unless you turn thinking off with thinking: {"type": "disabled"}."
- [Models overview - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "For high-volume, latency-sensitive tasks such as classification, extraction, and routing"
- [Thinking context and caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/context-and-caching) (official-docs) -- "Plan as if any change to the thinking type, the budget, or the top-level effort invalidates the whole cache."
- [Rate limits - Claude Platform Docs](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "The API’s default ITPM rate limits count only uncached input tokens."
- [Cache diagnostics - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "For each request that includes the diagnostics object, the API stores a lightweight fingerprint keyed by the response id."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We’ve launched automatic caching for the Messages API. Add a single cache_control field to your request body"
- [API versions - Claude Platform Docs](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The temperature, top_p, and top_k request parameters are removed. A request that sends any of them returns a 400 error on every model."


### Official documentation: Claude API Message Batches
*Find the OFFICIAL documentation for "Claude API Message Batches": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

The Claude Message Batches API is generally available without a beta header and costs half the synchronous price, but it is asynchronous: most batches finish within 1 hour, they expire at 24 hours, and no seconds-level latency is promised. So `hfy find` cannot use it on the query path under the 5-second limit; it fits only offline work, such as free-to-wait paid evaluation runs or optional one-time project preparation (summaries, guessed questions). The official pricing page (opened 2026-12-26) confirms the brief's Haiku 5.5 prices and the 5x tier above 100,000 prompt tokens, with batch prices of $0.05 input and $0.25 output per million tokens. It is not eligible for zero data retention and stores requests and responses for up to 29 days.

**Key findings**
- Status and enablement: the Batches API entered beta on 2024-10-08 and has needed no beta header since 2024-12-17. A delete endpoint was added on 2024-12-19, and better prompt-cache hit rates on 2025-01-10.
- Batch limits: 100,000 requests or 256 MB per batch, whichever comes first. Most batches finish within 1 hour, unfinished requests expire at 24 hours, and results can be downloaded for 29 days after creation.
- `custom_id` must be unique within the batch and match `^[a-zA-Z0-9_-]{1,64}$`. Results come back in any order.
- Haiku 5.5 synchronous price per million tokens, prompts up to 100,000 tokens: input $0.10, 5-minute cache write $0.125, 1-hour cache write $0.20, cache read $0.01, output $0.50. This matches the brief's price file.
- Haiku 5.5 above 100,000 prompt tokens: input $0.50, cache read $0.05, output $2.50. Prompt length counts all input tokens, including cache reads and writes, and each request is priced on its own.
- Haiku 5.5 batch price per million tokens: $0.05 input and $0.25 output up to 100,000 prompt tokens, $0.25 and $1.25 above. Batch and prompt-caching discounts stack.
- Calculated from estimated sizes: preparing 10,000 files at 2,000 input and 150 output tokens per file is 20M input and 1.5M output tokens. In batch that is 20 x $0.05 + 1.5 x $0.25 = $1.375; synchronously it is $2.75. Refreshing 100 edited files is about $0.014 in batch. The token sizes are estimates, with no thinking and no caching.
- Batch limits on the Start tier are separate from Messages limits and shared across models: 1,000 RPM, 200,000 requests in the processing queue, 100,000 per batch. Batches are not subject to ramp limits.
- Synchronous Haiku 5.5 limits on the Start tier: 4,000 RPM, 2,000,000 input tokens per minute, 400,000 output tokens per minute. Ramp limits can still return 429 on sudden bursts, and new organizations may start below these limits.
- Unsupported in batch requests: `stream: true`, `speed`, `fallbacks`, `server_timeout_minutes`, `max_tokens: 0` and async tools. Normal system prompts, tool use and thinking work.
- Prompt caching in batches is best-effort: the docs report typical hit rates of 30% to 98%, and suggest the 1-hour cache for shared context.
- Haiku 5.5's minimum cacheable prompt is 512 tokens. A cache entry becomes available only after the first response starts, so calls fired in parallel (such as many Haikus voting) do not hit each other's fresh cache.
- Data handling: not eligible for zero data retention or HIPAA. Request and response data is stored up to 29 days; a batch can be deleted after processing with `DELETE /v1/messages/batches/{batch_id}`, and an in-progress one must be cancelled first.
- The current API version header is `2026-10-21`; the previous one is `2023-06-01`. The version history lists no batch-endpoint change for the new version, and batch results use the version of the request that created the batch.
- The batch docs list the Claude API, Claude Platform on AWS and Claude on Google Cloud (Anthropic managed) as supported platforms.

**Recommendations**
- Do not put batches in the interactive `hfy find` path. Use synchronous Messages calls there and measure latency on synchronous calls only, since batch timing says nothing about the 5-second limit.
- Use batches for paid quality-only tests to halve their price. State each test's stop amount as a client-side cap computed before submission (request count x worst-case tokens x price), not only as a Console spend limit.
- For any preparation step (file summaries, guessed questions), make batch optional and opt-in. Tell the user that code is stored up to 29 days, delete the batch once results are saved, and offer a synchronous path for users with zero-retention arrangements or on platforms without batches.
- Apply the secret and ignored-file filters before building the JSONL requests. Key each request by an opaque hash in `custom_id` (file paths with `/` or `.` are invalid), and keep the hash-to-path map locally.
- Store a content hash with every prepared entry, discard entries whose hash no longer matches, and re-read the shown lines from the live file so that no line that has disappeared is ever printed.
- Call the HTTP endpoints with Node's built-in `fetch` rather than adding the SDK to the default install (this is a design judgement). If the SDK is used, pin a version and note that 1.x moves to API version 2026-10-21.
- Set thinking explicitly on Haiku 5.5 (`thinking: {"type":"disabled"}` or a low `output_config.effort`), send no sampling parameters, and pick content blocks by `type`.
- Keep each request at or below 100,000 prompt tokens, counting cached tokens, by splitting or truncating large files.
- Handle each result type (`succeeded`, `errored`, `canceled`, `expired`) and `stop_reason` values `refusal` and `max_tokens`. Resubmit failed items and report how many were missing instead of scoring them silently.
- Recount tokens with `claude-haiku-5-5` before reusing any cost figure measured on Haiku 4.5. This item needed no retrieval papers.

**current version:** Message Batches API: generally available, no beta header; current `anthropic-version` is 2026-10-21. Latest TypeScript SDK on npm: @anthropic-ai/sdk 1.25.0.

**api surface**
- POST /v1/messages/batches with body {"requests":[{"custom_id":"...","params":{"model":"claude-haiku-5-5","max_tokens":N,"system":...,"messages":[...],"thinking":{"type":"disabled"}}}]}
- GET /v1/messages/batches/{message_batch_id}: poll `processing_status` (`in_progress`, `canceling`, `ended`), `request_counts`, `expires_at`, `results_url`
- GET /v1/messages/batches/{message_batch_id}/results: JSONL, one {custom_id, result} per line, where result.type is succeeded, errored, canceled or expired
- POST /v1/messages/batches/{message_batch_id}/cancel
- DELETE /v1/messages/batches/{message_batch_id}
- Headers: `anthropic-version: 2026-10-21`, `content-type: application/json`, and the API key (`x-api-key` or `Authorization: Bearer`, as the official examples show)
- Per-result `usage` (input, output, cache creation and cache read tokens, `service_tier: "batch"`) for the actual cost figures
- Optional SDK calls: client.messages.batches.create / retrieve / results / cancel

**pitfalls**
- No latency guarantee: processing can slow with demand, and requests can expire at 24 hours.
- Batches can go slightly over a workspace spend limit because of concurrent processing.
- Not zero-data-retention eligible: private code and replies are stored up to 29 days unless the batch is deleted.
- Since 2026-12-10 the API emits OpenTelemetry spans for batch requests; with Full content they include prompts and replies. A `traceparent` header with the sampled flag off on the create request turns them off.
- Haiku 5.5 breaks Haiku 4.5 code: `budget_tokens`, `temperature`, `top_p`, `top_k` and assistant prefill return 400.
- Haiku 5.5 has adaptive thinking on by default. Thinking counts toward `max_tokens` and output cost, and a small limit can stop before any text.
- Haiku 5.5 uses a tokenizer that yields about 30% more tokens than Haiku 4.5 for the same text.
- Haiku 5.5 can return `stop_reason: "refusal"`, and batches do not accept the `fallbacks` parameter.
- API version 2026-10-21 removes `temperature`, `top_p` and `top_k` for every model. The matching SDK major versions also change credential handling: an API key now travels in `Authorization`, and a client holds one credential.
- The docs advise dry-running one request shape on the synchronous Messages API, to catch validation errors before a whole batch is submitted.
- Whether a Claude subscription login, as opposed to API credentials, can call the Batches API was not checked [uncertain].

*As of: 2026-12-26 (date all pages were opened; API version 2026-10-21; newest batch release note seen is dated 2026-12-10)*

**Sources**
- [Batch processing (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/batch-processing) (official-docs) -- "A Message Batch is limited to either 100,000 Message requests or 256 MB in size, whichever is reached first."
- [Pricing (Claude API docs)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 (for prompts up to 100,000 tokens) | $0.05 / MTok | $0.25 / MTok"
- [Create a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/create) (official-docs) -- "^[a-zA-Z0-9_-]{1,64}$"
- [Retrieve a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/retrieve) (official-docs) -- "the Message Batch will expire and end processing, which is 24 hours after creation."
- [Retrieve Message Batch results (API reference)](https://platform.claude.com/docs/en/api/messages/batches/results) (official-docs) -- "Results are not guaranteed to be in the same order as requests."
- [Rate limits (Claude API docs)](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "The Message Batches API has its own set of rate limits, which are shared across all models."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "The following features are now available in the Claude API without a beta header"
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed."
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21) (official-docs) -- "An API key and an authentication token now share a header, so an SDK client holds one credential."
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "Thinking counts toward `max_tokens`."
- [Prompt caching (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "A cache entry becomes available only after the first response starts."
- [@anthropic-ai/sdk latest (npm registry)](https://registry.npmjs.org/@anthropic-ai/sdk/latest) (other) -- "1.25.0"


### Official documentation: SQLite FTS5
*Find the OFFICIAL documentation for "SQLite FTS5": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

SQLite's latest release is 3.55.0 (2026-12-07), but the Node.js LTS releases I checked (22.24.0, 24.24.0, 26.15.1) bundle 3.54.1. FTS5 needs no install through `node:sqlite`: it is compiled into Node 22.16.0's build and absent from 22.15.0's, and the 24.0.0 release notes list the commit that enabled it. For `hfy find` it is a free, local BM25 candidate generator, but it needs a runtime probe with a fallback, identifier splitting done in JavaScript, OR-style queries of quoted terms, and a check of every hit against the file on disk. I found no official figure for how much recall it would add, so that must be measured.

**Key findings**
- SQLite 3.55.0 is dated 2026-12-07. Its one FTS5 change: setting `secure-delete` on a contentless-delete table is now an error (it was silently ignored before).
- Bundled `SQLITE_VERSION` is 3.54.1 in Node v22.24.0, v24.24.0 and v26.15.1, read from each tag's `deps/sqlite/sqlite3.h`. The Node releases page lists all three lines as LTS and Node 20 as EOL.
- `deps/sqlite/sqlite.gyp` at v22.15.0 has no `SQLITE_ENABLE_FTS5`; at v22.16.0 and on main it does. The v22.16.0 and v24.0.0 release notes both list 'sqlite: enable common flags' (nodejs/node#57621).
- `node:sqlite` was added in 22.5.0 and has needed no flag since 22.13.0 and 23.4.0. Docs show stability 1.1 (experimental) on 22.x and 1.2 (release candidate) from 24.15.0.
- `lib/sqlite.js` at v22.24.0 calls `emitExperimentalWarning('SQLite')`; at v24.24.0 it does not.
- `bm25()` uses fixed k1=1.2 and b=0.75 and returns the score times -1, so ascending order is best first. Column weights are its trailing arguments and default to 1.0.
- In the bm25 source, column weights are added into term frequency before saturation, and document length is the token count of the whole row, not of each column. An IDF of zero or less (term in half the rows or more) is set to 1e-6.
- Default tokenizer `unicode61` treats only Unicode categories L*, N* and Co as token characters, so `_` separates words. It has no camelCase splitting option (inference from its documented option list). `porter` stemming is English-oriented.
- `trigram` gives substring matching, but full-text terms under 3 characters match nothing. With `detail=column` or `detail=none`, full-text tokens longer than 3 characters are not allowed.
- `detail=column` removes phrase and NEAR queries; `detail=none` also removes column filters. In SQLite's one email test (1636 MiB of data) the index was 743 MiB (full), 340 MiB (column) and 134 MiB (none). This is not a code corpus.
- `content=''` with `contentless_delete=1` (3.43.0 and later) supports DELETE and INSERT OR REPLACE without storing column text. UPDATE must supply every user column, and reading a column returns NULL.
- Research, not about FTS5: a May 2026 preprint (NDCG@10, 50K docs per language) reports that indexing whole identifiers plus sub-tokens beat the default BM25 pipeline by 27.8% on Java and 22.5% on Ruby, but only 0.3% on Python.
- Research, not about FTS5: a November 2026 preprint on file-level code search reports that whole-file BM25 narrows the embedding lead to +0.034 on curated queries (+0.121 with 1,000-character chunks). It also reports that expanding queries with LLM-written identifiers helps BM25 far more than embeddings.

**Recommendations**
- Use the built-in `node:sqlite` FTS5 and add no native or downloaded dependency. Probe at run time by creating a temporary FTS5 table inside try/catch, and fall back to the current search or a small pure-JavaScript BM25 if it fails.
- State the Node floor for this feature as 22.16.0 (or 24.0.0). Do not assume that a working `require('node:sqlite')` means FTS5 is there.
- Index one row per 'place' (function, class or block), keyed by rowid to an ordinary table holding path, line range and content hash. Suggested columns: path, symbol name, split identifiers, comments, body.
- Split camelCase and snake_case in JavaScript and index both the whole name and its parts. Use `tokenize="unicode61 tokenchars '_'"` so whole snake_case names survive, and apply the same splitting to queries. Test this per language; the preprint gain was near zero on Python.
- Never pass the raw question to MATCH. Extract terms, wrap each in double quotes (doubling any inner quote), and join them with OR. Bind the string as a parameter.
- Keep `detail=full` and `columnsize=1`. Rank with `WHERE t MATCH ? AND rank MATCH 'bm25(w1, w2, ...)' ORDER BY rank LIMIT k`. Treat the weights and k as tunables, set only on the used-up question sets and judged on new questions.
- To keep 'every line shown exists now', compare each hit's file hash (or re-read the lines) before showing it, and drop or re-index stale rows. The index is never the source of the shown text.
- Cheapest proof first (free, local): measure whether FTS5 top-k contains any of the places the current list never lists (46 in the brief), and how long build and query take at 50 and 10,000 files. Drop the step if it adds too few at an acceptable list length. Both numbers are unknown until measured.
- Feed only files that have already passed the ignore and secret filters. If a file that is now ignored or secret was indexed, delete the database file and rebuild. A logical DELETE does not guarantee the tokens are gone from disk.
- Test a porter or trigram index as a separate table and a separate step against the plain unicode61 baseline. Do not bundle them into the first step.

**current version:** SQLite 3.55.0 (2026-12-07); FTS5 as shipped in Node.js LTS is SQLite 3.54.1

**api surface**
- Load: `const sqlite = require('node:sqlite'); const Database = sqlite.Database ?? sqlite.DatabaseSync; const db = new Database(path_or_':memory:')`
- `db.exec(sql)`, `db.prepare(sql)` then `.run()`, `.all()`, `.get()`; `db.close()`
- Probe: `CREATE VIRTUAL TABLE temp.probe USING fts5(x)` inside try/catch
- `CREATE VIRTUAL TABLE places_fts USING fts5(path, symbol, idents, comments, body, content='', contentless_delete=1, tokenize="unicode61 tokenchars '_'")`
- `INSERT INTO places_fts(rowid, path, symbol, idents, comments, body) VALUES (?,?,?,?,?,?)`; `DELETE FROM places_fts WHERE rowid = ?`
- `SELECT rowid, rank FROM places_fts WHERE places_fts MATCH ? AND rank MATCH 'bm25(w1,w2,w3,w4,w5)' ORDER BY rank LIMIT ?`
- Query syntax used: double-quoted strings, `OR`, `column : term`, prefix `term*` (outside the quotes), optional `prefix='2 3'` index
- Maintenance: `INSERT INTO t(t) VALUES('integrity-check')`, `INSERT INTO t(t) VALUES('optimize')`; `'rebuild'` works only on tables that are not contentless
- Optional term statistics: `CREATE VIRTUAL TABLE v USING fts5vocab('places_fts','row')` gives term, doc, cnt
- Optional substring index, tested separately: `tokenize='trigram'`

**pitfalls**
- Whitespace between terms means AND. A natural-language question passed as is will usually match nothing. AND binds tighter than NOT, and `(a OR b) c` is a syntax error.
- Unquoted punctuation such as `.`, `-` or `:` in a term can raise a syntax error or be read as query syntax. `AND`, `OR` and `NOT` are reserved.
- FTS5 is missing from Node builds before the flags were enabled (checked: 22.15.0). Distribution or custom builds linked to another SQLite may differ [uncertain].
- Node 22 emits an ExperimentalWarning when `node:sqlite` loads. Make sure it cannot pollute output that the leading model or a script parses, and do not suppress unrelated warnings.
- The unversioned Node docs mark `DatabaseSync` as a deprecated alias of `Database` (DEP0210). The release that introduced this, and whether it warns at run time, were not checked [uncertain]. The 22.x docs show only `DatabaseSync`.
- On a contentless table, `detail=column` or `detail=none` makes `xInstCount` return 0. Since bm25 counts term instances, ranking would be meaningless (inference from docs and source). Keep `detail=full`.
- A contentless table returns NULL for columns, so take displayed text from disk. It supports no `'rebuild'` and no `'delete'` command, and UPDATE needs all user columns.
- An external-content table goes silently inconsistent unless every change updates it; triggers do not backfill existing rows, and REPLACE is handled as ABORT.
- Deleted or replaced rows can leave tokens on disk from which text can be reconstructed. `secure-delete` is not allowed on contentless-delete tables (an error from 3.55.0, silently ineffective on Node's 3.54.1).
- bm25 normalises by whole-row length, so a long body can dilute a match in the symbol column. A term found in half or more of the rows adds almost nothing, which is noticeable in very small projects.
- `rank` and `bm25()` values are negative and lower is better; sorting DESC returns the worst matches. `columnsize=0` slows or breaks the length lookup that bm25 needs.
- Tokens longer than 32768 bytes are silently truncated; skip minified or generated files.
- `node:sqlite` calls are synchronous, so a large first build blocks the event loop. Its time at 10,000 files is unmeasured here.
- WAL-mode databases had a rare corruption bug through SQLite 3.51.2, fixed in 3.51.3 (also 3.50.7 and 3.44.6). Older Node releases may bundle affected versions; WAL also does not work on network filesystems.
- Recent FTS5 changes: `insttoken` for prefix queries (3.48.0), `locale=1`, `contentless_unindexed=1` and the v2 tokenizer API (3.47.0), BLOB UPDATE fix (3.50.2), corrupt-index memory-error fix (3.50.3). Do not rely on anything newer than the bundled 3.54.1.

*As of: 2026-12-26: SQLite 3.55.0 (2026-12-07); Node.js 22.24.0, 24.24.0 and 26.15.1 (bundled SQLite 3.54.1)*

**Sources**
- [SQLite FTS5 Extension](https://www.sqlite.org/fts5.html) (official-docs) -- "It is the responsibility of the user to ensure that an FTS5 external content table ... is kept consistent with the content table itself"
- [SQLite Release 3.55.0](https://www.sqlite.org/releaselog/current.html) (official-docs) -- "Setting the secure-delete option on a contentless-delete table is now an error."
- [SQLite Release History](https://www.sqlite.org/changes.html) (official-docs) -- "3.50.2: Fixed a problem with UPDATEs on FTS5 tables that contain BLOB values."
- [SQLite Write-Ahead Logging (WAL-reset bug)](https://www.sqlite.org/wal.html) (official-docs) -- "Fixed in 3.51.3 (2026-03-13) and later; backports for 3.44.6 and 3.50.7."
- [SQLite fts5_aux.c (bm25 implementation)](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_aux.c) (repo) -- "if( idf<=0.0 ) idf = 1e-6;"
- [Node.js API: SQLite (unversioned)](https://nodejs.org/api/sqlite.html) (official-docs) -- "DatabaseSync is a deprecated alias for Database (DEP0210)"
- [Node.js 22.x API: SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) (official-docs) -- "no longer behind --experimental-sqlite but still experimental"
- [Node.js 24.x API: SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) (official-docs) -- "Stability: 1.2 Release candidate; became a release candidate in v24.15.0"
- [Node.js 22.16.0 release notes](https://nodejs.org/en/blog/release/v22.16.0) (official-docs) -- "sqlite: enable common flags (Edy Silva) #57621"
- [Node.js 24.0.0 release notes](https://nodejs.org/en/blog/release/v24.0.0) (official-docs) -- "sqlite: enable common flags (Edy Silva) #57621"
- [Node.js previous releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "Production applications should only use Active LTS or Maintenance LTS releases."
- [Node v22.15.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v22.15.0/deps/sqlite/sqlite.gyp) (repo) -- "defines list: SQLITE_DEFAULT_MEMSTATUS=0, SQLITE_ENABLE_MATH_FUNCTIONS, SQLITE_ENABLE_SESSION, SQLITE_ENABLE_PREUPDATE_HOOK"
- [Node v22.16.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v22.16.0/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [Node main sqlite.gyp](https://github.com/nodejs/node/blob/main/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [Node v22.24.0 sqlite3.h](https://raw.githubusercontent.com/nodejs/node/v22.24.0/deps/sqlite/sqlite3.h) (repo) -- "#define SQLITE_VERSION        "3.54.1""
- [Node v24.24.0 sqlite3.h](https://raw.githubusercontent.com/nodejs/node/v24.24.0/deps/sqlite/sqlite3.h) (repo) -- "#define SQLITE_VERSION        "3.54.1""
- [Node v26.15.1 sqlite3.h](https://raw.githubusercontent.com/nodejs/node/v26.15.1/deps/sqlite/sqlite3.h) (repo) -- "SQLITE_VERSION is defined as "3.54.1""
- [Node v22.24.0 lib/sqlite.js](https://raw.githubusercontent.com/nodejs/node/v22.24.0/lib/sqlite.js) (repo) -- "emitExperimentalWarning('SQLite');"
- [Node v24.24.0 lib/sqlite.js](https://raw.githubusercontent.com/nodejs/node/v24.24.0/lib/sqlite.js) (repo) -- "module.exports = internalBinding('sqlite');"
- [Improving BM25 Code Retrieval Under Fixed Generic Tokenization (arXiv 2605.18561v1, May 2026)](https://arxiv.org/html/2605.18561v1) (paper) -- "T2: identifier-aware, emitting both the whole identifier and its sub-tokens"
- [Embeddings vs. Grep: Rethinking the Dense Advantage in Code Search (arXiv 2611.20455v1, Nov 2026)](https://arxiv.org/html/2611.20455v1) (paper) -- "Expanding the query with LLM-written identifiers (generate-then-grep) helps BM25 far more than dense retrieval."
- [Integrating the Probabilistic Models BM25/BM25F into Lucene (2009, older foundational)](https://ar5iv.labs.arxiv.org/html/0911.5046) (paper) -- "First we obtain the accumulated weight of a term over all fields"


### Official documentation: Transformers.js
*Find the OFFICIAL documentation for "Transformers.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

Transformers.js is the npm package `@huggingface/transformers`, stable version 4.3.2 (2026-10-28), Apache-2.0. It can run local embedding and reranking models in Node with code staying on the machine, but it must be a strictly optional, size-announced download: its four largest packages alone are about 475 MB unpacked on Linux x64 (calculated), before models and any CUDA binaries. Its pinned `onnxruntime-node` 1.30.0 ships no Intel Mac (darwin/x64) binary, which conflicts with the build's macOS requirement unless that platform falls back to non-local ranking. Nothing was installed or run, so latency, memory and ranking quality for this build are unmeasured.

**Key findings**
- Version: npm `latest` is 4.3.2, published 2026-10-28 (GitHub releases API). A `next` prerelease 4.4.0-next.2 exists. The docs' CDN example shows 4.4.0-next.1, so the docs site may describe unreleased behaviour.
- History: v3 (blog dated 2024-10-22) renamed `@xenova/transformers` to `@huggingface/transformers` and replaced the `quantized` boolean with `dtype`. v4.0.0 was released 2026-03-30; the v4 announcement is dated 2026-02-09. The 4.0.0 release notes label no breaking changes and give no migration guide.
- 4.3.2 dependencies (npm registry): `onnxruntime-node` 1.30.0 (exact pin), `onnxruntime-web` 1.31.0-dev.20260914-8d85527a0 (a dev build), `sharp` ^0.35.4, `@huggingface/tokenizers` ^0.2.0, `@huggingface/jinja` ^0.5.10. The package declares no `engines` field.
- Node version: the official Node tutorial asks for Node 20+ and npm 10+. `sharp` 0.35.4 declares `node >=20.9.0`, so 20.9 is the practical floor (inferred from the two).
- Unpacked sizes (npm registry): transformers 9.99 MB, onnxruntime-node 301.07 MB, onnxruntime-web 144.90 MB, sharp-libvips linux-x64 18.63 MB (LGPL-3.0-or-later). Calculated sum: 9.99+301.07+144.90+18.63 = 474.59 MB. This excludes smaller dependencies, models and CUDA files; the libvips figure differs on other platforms.
- On linux/x64, `onnxruntime-node` has a postinstall that by default fetches CUDA provider libraries from NuGet. Windows, macOS and linux/arm64 have no such manifest. It can be skipped with `--onnxruntime-node-install=skip` or `ONNXRUNTIME_NODE_INSTALL=skip`. The size of the CUDA download was not checked [uncertain].
- The `onnxruntime-node` 1.30.0 file listing contains darwin/arm64, linux/x64, linux/arm64, win32/x64 and win32/arm64, with no darwin/x64. The ONNX Runtime README still lists macOS x64 as supported. A maintainer wrote on 2026-09-12 (issue #27961) that the team decided not to provide official x86_64 Mac builds.
- In Node the default device is `cpu` and the default dtype on CPU is `fp32` (4.3.2 source). `q8` is the default only for WASM.
- ONNX weight sizes (Hub file API, weights only): Xenova/all-MiniLM-L6-v2 q8 23.0 MB, fp32 90.4 MB. mixedbread-ai/mxbai-rerank-xsmall-v1 quantized 87.2 MB, fp32 284.2 MB. jinaai/jina-embeddings-v2-base-code quantized 161.9 MB, fp32 641.5 MB.
- Two Apache-2.0 models with Transformers.js examples on their cards: jina-embeddings-v2-base-code (code embedder, 161M parameters, 8192-token limit, mean pooling) and mxbai-rerank-xsmall-v1 (general-purpose cross-encoder reranker, not shown here to be good at code).
- The v4 announcement claims about 4x speedup for BERT-based embedding models from the MultiHeadAttention operator. This is a vendor claim, not independently confirmed, and should not be assumed to apply to Node CPU inference.

**Recommendations**
- Keep it out of both `dependencies` and `optionalDependencies`, since npm installs optional dependencies by default. Install it only on explicit opt-in into an hfy-owned user directory, pinned to 4.3.2, and load it with a dynamic `import()` inside try/catch.
- Set `ONNXRUNTIME_NODE_INSTALL=skip` for that install so Linux users do not pull CUDA files for a CPU-only feature.
- State the size before downloading: about 475 MB of packages on Linux x64 (calculated, lower bound) plus the chosen model. Measure the real installed size on each OS before putting a number in the product.
- Treat Intel Mac as unsupported for local models in 4.3.2: detect `process.platform==='darwin' && process.arch==='x64'` and fall back to the non-local path. Pinning onnxruntime-node 1.23.2 is a downstream workaround reported elsewhere; do not rely on it without testing.
- Before any install work, the spec should test whether local embedding or reranking raises recall at all, on stored candidate lists, labelled as used-up sets. A one-off research script is enough for that.
- Always pass `dtype: 'q8'` and `device: 'cpu'` explicitly. Omitting dtype on Node selects fp32 (641.5 MB for the jina code model).
- Pin `revision` to a commit hash. Set `env.cacheDir` to a per-user directory outside `node_modules`. After the first download set `env.allowRemoteModels = false` or `local_files_only: true`.
- Set `env.hfToken = null` so an `HF_TOKEN` in the user's environment is not sent to the Hub. Set `env.remoteHost` deliberately, because it otherwise follows `HF_ENDPOINT`.
- For embeddings pass `{ pooling: 'mean', normalize: true }`. For reranking use `AutoTokenizer` with `text_pair` plus `AutoModelForSequenceClassification`, with `truncation: true`, because the text-classification pipeline docs show no text-pair input.
- Benchmark cold process start, model load, per-chunk embedding time and per-pair rerank time on CPU against the 5 s budget, on 50-file and 10,000-file projects. No official latency figures for this use were found.
- If vectors are cached per project, key them by file content hash, model id, revision and dtype, and re-read the lines from disk before showing them so stale entries cannot produce lines that no longer exist.

**current version:** 4.3.2 (@huggingface/transformers, released 2026-10-28)

**api surface**
- Install, opt-in only: `npm i @huggingface/transformers@4.3.2` into an hfy-owned directory, with `ONNXRUNTIME_NODE_INSTALL=skip`
- Load: `const { pipeline, env, AutoTokenizer, AutoModelForSequenceClassification, ModelRegistry } = await import('@huggingface/transformers')`
- `env.cacheDir`, `env.allowRemoteModels`, `env.localModelPath`, `env.remoteHost`, `env.hf[redacted:a credential assignment] `env.logLevel = LogLevel.ERROR`
- `const extract = await pipeline('feature-extraction', modelId, { dtype: 'q8', device: 'cpu', revision, local_files_only, progress_callback, session_options })`
- `const vectors = await extract(texts /* string[] */, { pooling: 'mean', normalize: true })` returns a Tensor
- `const tok = await AutoTokenizer.from_pretrained(id, { revision })`
- `const model = await AutoModelForSequenceClassification.from_pretrained(id, { dtype: 'q8', revision })`
- `const inputs = tok(Array(docs.length).fill(query), { text_pair: docs, padding: true, truncation: true }); const { logits } = await model(inputs); logits.sigmoid().tolist()`
- `ModelRegistry.get_pipeline_files(task, id, { dtype })` with `ModelRegistry.get_file_metadata(id, file)` to report download size beforehand
- `ModelRegistry.is_pipeline_cached(task, id, { dtype })` and `ModelRegistry.clear_pipeline_cache(task, id, { dtype })`

**pitfalls**
- Intel Mac: `onnxruntime-node` 1.30.0 has no darwin/x64 binary and Transformers.js imports it statically, so importing the library is expected to fail there even if no model is run. This is inferred from the file listing, source and issue reports; it was not reproduced [uncertain].
- `sharp` is imported statically, so text-only use still needs it to load. An unsupported Node version, a skipped optional binary (`--omit=optional`) or an unsupported platform could break the import [uncertain].
- The default CPU dtype in Node is fp32, not q8: several times larger downloads and likely slower inference. The docs' 'q8 default' applies to WASM.
- The default model cache is inside `node_modules/@huggingface/transformers/.cache/`, so reinstalling or upgrading can erase it, and a global install may not be writable [uncertain].
- Remote loading is on by default, so the first use contacts the Hugging Face Hub. In Node an `HF_TOKEN` from the environment is sent to huggingface.co automatically, and `HF_ENDPOINT` redirects the download host.
- Feature extraction defaults to `pooling: 'none'` and `normalize: false`, which returns per-token vectors rather than one vector per text.
- The tokenizer's `truncation` is not on by default, so long code chunks must be truncated or split explicitly.
- The Linux x64 postinstall downloads CUDA libraries from NuGet by default. This adds size and a second network host, and can fail behind proxies or offline [uncertain].
- v3 changes (late 2024): the package was renamed from `@xenova/transformers` and `quantized` was replaced by `dtype`. Many model cards still show the old package name.
- v4 (2026): new C++ WebGPU runtime, tokenizers split into `@huggingface/tokenizers`, ONNX Runtime WebGPU warnings hidden by default. No official migration guide was found in the 4.0.0 notes.
- 4.3.2 depends on a dev build of `onnxruntime-web`, which is installed even though Node inference uses `onnxruntime-node`.

*As of: 2026-12-26; @huggingface/transformers 4.3.2 (released 2026-10-28)*

**Sources**
- [Transformers.js documentation: index](https://huggingface.co/docs/transformers.js/index) (official-docs) -- "import { pipeline } from '@huggingface/transformers';"
- [Transformers.js documentation: Installation](https://huggingface.co/docs/transformers.js/installation) (official-docs) -- "npm i @huggingface/transformers"
- [Transformers.js documentation: Server-side Inference in Node.js](https://huggingface.co/docs/transformers.js/tutorials/node) (official-docs) -- "Node.js version 20+ ... cache them on your file system (in ./node_modules/@huggingface/transformers/.cache/)"
- [Transformers.js API: env](https://huggingface.co/docs/transformers.js/api/env) (official-docs) -- "[removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]"
- [Transformers.js API: pipelines](https://huggingface.co/docs/transformers.js/api/pipelines) (official-docs) -- "extractor('This is a simple test.', { pooling: 'mean', normalize: true })"
- [Transformers.js API: tokenizers](https://huggingface.co/docs/transformers.js/api/tokenizers) (official-docs) -- "text_pair ... Optional second sequence to be encoded. Must match the shape of text"
- [Transformers.js API: utils/hub](https://huggingface.co/docs/transformers.js/api/utils/hub) (official-docs) -- "revision ... This can be a branch name, tag name, or commit ID."
- [Transformers.js API: ModelRegistry](https://huggingface.co/docs/transformers.js/api/utils/model_registry) (official-docs) -- "Get metadata for a specific file without downloading it."
- [Transformers.js v4: Now Available on NPM!](https://huggingface.co/blog/transformersjs-v4) (official-docs) -- "npm i @huggingface/transformers"
- [Transformers.js v3 announcement](https://huggingface.co/blog/transformersjs-v3) (official-docs) -- "we've added the ability to select from a much larger list with the dtype parameter."
- [Transformers.js 4.0.0 release notes](https://github.com/huggingface/transformers.js/releases/tag/4.0.0) (repo) -- "The biggest change is undoubtedly the adoption of a new WebGPU Runtime, completely rewritten in C++."
- [Transformers.js releases (GitHub API, publish dates)](https://api.github.com/repos/huggingface/transformers.js/releases?per_page=6) (repo) -- "4.3.2: October 28, 2026"
- [npm registry: @huggingface/transformers latest](https://registry.npmjs.org/@huggingface/transformers/latest) (other) -- "version 4.3.2; onnxruntime-node 1.30.0; unpacked size 9,990,867 bytes"
- [npm registry: @huggingface/transformers packument (dist-tags)](https://registry.npmjs.org/@huggingface/transformers) (other) -- "latest is 4.3.2 and next is 4.4.0-next.2"
- [transformers.js 4.3.2 source: dtypes.js](https://raw.githubusercontent.com/huggingface/transformers.js/4.3.2/packages/transformers/src/utils/dtypes.js) (repo) -- "result = DEFAULT_DEVICE_DTYPE_MAPPING[selectedDevice] ?? DEFAULT_DEVICE_DTYPE;"
- [transformers.js 4.3.2 source: backends/onnx.js](https://raw.githubusercontent.com/huggingface/transformers.js/4.3.2/packages/transformers/src/backends/onnx.js) (repo) -- "onnxruntime-node and onnxruntime-web are imported statically; default device in Node is cpu"
- [transformers.js 4.3.2 source: utils/image.js](https://raw.githubusercontent.com/huggingface/transformers.js/4.3.2/packages/transformers/src/utils/image.js) (repo) -- "import sharp from 'sharp';"
- [npm registry: onnxruntime-node 1.30.0](https://registry.npmjs.org/onnxruntime-node/1.30.0) (other) -- "unpackedSize 301068136; postinstall: node ./script/install"
- [onnxruntime-node 1.30.0 binary listing (unpkg)](https://unpkg.com/onnxruntime-node@1.30.0/bin/napi-v6/?meta) (other) -- "darwin/arm64, linux/arm64, linux/x64, win32/arm64, win32/x64; no darwin/x64"
- [ONNX Runtime v1.30.0 Node.js README](https://github.com/microsoft/onnxruntime/blob/v1.30.0/js/node/README.md) (official-docs) -- "npm install onnxruntime-node --onnxruntime-node-install=skip"
- [onnxruntime-node install-metadata.js v1.30.0](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.30.0/js/node/script/install-metadata.js) (repo) -- "'linux/x64': ['cuda12']"
- [ONNX Runtime issue #27961: onnxruntime-node no longer shipping x86-64](https://github.com/microsoft/onnxruntime/issues/27961) (forum) -- "the team already decided not to provide official x86_64 build for mac."
- [ONNX Runtime issue #34764: no darwin/x64 native binding (opened 2026-12-21)](https://github.com/microsoft/onnxruntime/issues/34764) (forum) -- "Open, Backlog; 1.30.0 and 1.31.1 still ship no darwin/x64 binding"
- [npm registry: sharp 0.35.4](https://registry.npmjs.org/sharp/0.35.4) (other) -- "engines: node >=20.9.0"
- [npm registry: onnxruntime-web pinned dev build](https://registry.npmjs.org/onnxruntime-web/1.31.0-dev.20260914-8d85527a0) (other) -- "Unpacked size: 144,895,056 bytes"
- [npm registry: @img/sharp-libvips-linux-x64 1.3.3](https://registry.npmjs.org/@img/sharp-libvips-linux-x64/1.3.3) (other) -- "18,633,310 bytes; LGPL-3.0-or-later"
- [Model card: jinaai/jina-embeddings-v2-base-code](https://huggingface.co/jinaai/jina-embeddings-v2-base-code/raw/main/README.md) (other) -- "const embeddings = await extractor(texts, { pooling: 'mean' });"
- [Model page: jinaai/jina-embeddings-v2-base-code](https://huggingface.co/jinaai/jina-embeddings-v2-base-code) (other) -- "This model has 161 million parameters."
- [Model card: mixedbread-ai/mxbai-rerank-xsmall-v1](https://huggingface.co/mixedbread-ai/mxbai-rerank-xsmall-v1) (other) -- "console.log(logits.sigmoid().tolist()); // one relevance score per document"
- [Hub file sizes: jina code ONNX](https://huggingface.co/api/models/jinaai/jina-embeddings-v2-base-code/tree/main/onnx) (other) -- "onnx/model_quantized.onnx: 161,895,621 bytes"
- [Hub file sizes: mxbai rerank ONNX](https://huggingface.co/api/models/mixedbread-ai/mxbai-rerank-xsmall-v1/tree/main/onnx) (other) -- "onnx/model_quantized.onnx: 87,245,802 bytes"
- [Hub file sizes: all-MiniLM-L6-v2 ONNX](https://huggingface.co/api/models/Xenova/all-MiniLM-L6-v2/tree/main/onnx) (other) -- "onnx/model_quantized.onnx: 22,972,370 bytes"


### Official documentation: ONNX Runtime for Node.js
*Find the OFFICIAL documentation for "ONNX Runtime for Node.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

The npm `latest` for `onnxruntime-node` is 1.31.1, installed with `npm install onnxruntime-node`; it fits only as an optional, separately downloaded CPU runtime for local embedding or reranking, because it unpacks to about 308 MB. The official docs still list macOS x64 support, but the 1.31.1 package has no Intel Mac binary, and 1.24.1 announced that macOS x86_64 binaries are no longer provided. Official builds also turn telemetry to Microsoft on by default, including on Linux and macOS since 1.29 by the release notes and project issue. For this build I recommend testing an exact pin of 1.23.2, which has the Intel Mac binary and predates the 1.29 non-Windows telemetry.

**Key findings**
- Versions: npm dist-tag `latest` is 1.31.1. The GitHub releases page marks core v1.32.0 (13 Nov; year 2026 inferred) as Latest, but the registry returned 404 for `onnxruntime-node/1.32.0`.
- Requirements in the v1.31.1 README: Node.js v16.x+ (v20.x+ recommended) or Electron v15.x+ (v28.x+ recommended). The npm manifest lists os win32, darwin and linux.
- Measured from the unpkg file list, 1.31.1 has native bindings only for linux x64 and arm64, win32 x64 and arm64, and darwin arm64. There is no `bin/napi-v6/darwin/x64`, although the v1.31.1 README table marks macOS x64 CPU as supported.
- The v1.24.1 release notes say: 'x86_64 binaries for macOS/iOS are no longer provided and minimum macOS is raised to 14.0'. Issue #27961 about the missing Intel build was still open when read; a contributor wrote on 12 Sep 2026 that the team had decided not to provide it.
- 1.23.2 ships darwin x64 as well as the five other targets (measured from its unpkg file list).
- Unpacked npm size (registry): 1.31.1 is 307,626,018 bytes, 1.23.2 is 258,351,454 bytes, `onnxruntime-web` 1.31.1 is 150,622,959 bytes. These exclude dependencies and model files, and are not compressed download sizes.
- Calculated CPU-relevant native files in 1.31.1: linux x64 47,552,704 + 519,712 = 48,072,416 bytes. Win32 x64, including DirectML and dxcompiler: 18,527,544 + 17,986,400 + 31,736,672 + 358,200 = 68,608,816 bytes. Darwin arm64, with two dylib entries: 45,331,560 x 2 + 323,512 = 90,986,632 bytes. Every platform downloads all targets in the one package.
- The 1.31.1 postinstall fetches only files missing from the package, from NuGet. The manifest requires a download only for linux/x64 (`cuda12`). CPU binaries are inside the npm package. `ONNXRUNTIME_NODE_INSTALL=skip` or `--onnxruntime-node-install=skip` disables the download, in 1.23.2 too.
- Telemetry: Privacy.md says it is on by default in official builds and is sent over HTTPS by the 1DS SDK on Linux, macOS and non-app Windows builds. `ORT_DISABLE_TELEMETRY=1`, set before initialization, stops the uploader, events and persistent device identifier; the legacy Windows ETW backend ignores it. WebAssembly has no telemetry.
- The v1.29.0 notes announce POSIX telemetry on Linux and macOS for builds with telemetry enabled, and issue #34322 (open, opened 17 Nov 2026) says official Linux and macOS packages send it by default since 1.29. That the npm binaries themselves send it is [uncertain]: I saw no npm-specific confirmation or network capture.
- In `js/node/lib/backend.ts` (v1.31.1), `run()` calls the native run synchronously inside `setImmediate`, so inference blocks the calling JavaScript thread despite returning a Promise.
- `onnxruntime-web` runs in Node.js with the WebAssembly CPU backend only, and its README says Node.js supports only the single-threaded wasm EP.
- `@huggingface/transformers` 4.3.2 (npm latest) pins `onnxruntime-node` 1.30.0, a version after both the Intel Mac removal and the 1.29 telemetry change.
- Threading defaults (official docs): intra-op threads 0, meaning one per physical core; thread spinning enabled; execution mode sequential.
- I found no official latency figure for embedding or reranking in Node.js, so local inference time against the 5-second limit has to be measured. No retrieval paper was needed or relied on for this documentation item.

**Recommendations**
- Keep ONNX Runtime out of the default install. Offer it as an explicit optional download that states its size, including runtime, dependencies and model, measured on each platform.
- Test an exact pin of `onnxruntime-node@1.23.2` first. It covers Intel Macs and predates the 1.29 non-Windows telemetry. Trade-off: it is older, with older `adm-zip` (^0.5.16) and `global-agent` (^3.0.0) dependencies, so run a dependency audit before accepting it.
- If a current version is required, set `ORT_DISABLE_TELEMETRY=1` in the process environment before anything imports ONNX Runtime, and add a free network-capture test proving no outbound connection. Treat Intel Mac as needing a fallback.
- Use `onnxruntime-web` (WASM) as the fallback candidate for Intel Mac or any host where the native import fails. Benchmark it separately, since it is single-threaded in Node.
- Load the runtime lazily inside try/catch and fall back to the no-local-model search path on any load or inference error.
- Run inference in a child process with a hard deadline, so a blocking `run()` cannot prevent the timeout from firing. A worker thread is an alternative, but worker loading problems have been reported [uncertain].
- Install the optional runtime with `ONNXRUNTIME_NODE_INSTALL=skip` to avoid the CUDA download on Linux x64. Use CPU only: `executionProviders: ['cpu']`.
- If `transformers.js` is used, note that it pins its own ORT version. An override to 1.23.2 has to live in the root `package.json` of the optional install directory, and compatibility must be tested [uncertain].
- Set `intraOpNumThreads` explicitly and measure cold session creation and inference separately, on 50-file and 10,000-file projects.
- Test the exact quantized model on x64 (AVX2 without VNNI if available) and arm64. The official quantization docs warn of U8S8 saturation on AVX2/AVX-512 machines without VNNI and recommend dynamic quantization for transformers.
- Do not rely on the docs' platform table to decide what works; check for the binary or catch the import failure. Do not send file text anywhere as part of local inference.

**current version:** onnxruntime-node 1.31.1 (npm `latest`); core ONNX Runtime 1.32.0 is the newest GitHub release, with no 1.32.0 Node package found on npm

**api surface**
- npm install onnxruntime-node@<exact version>, with ONNXRUNTIME_NODE_INSTALL=skip
- ORT_DISABLE_TELEMETRY=1 (documented for builds with 1DS telemetry; set before initialization)
- const ort = require('onnxruntime-node'); or import * as ort from 'onnxruntime-node';
- ort.InferenceSession.create(pathOrBytes, options?): Promise<InferenceSession>
- SessionOptions: executionProviders: ['cpu'], intraOpNumThreads, interOpNumThreads, executionMode: 'sequential', graphOptimizationLevel: 'all', enableCpuMemArena, logSeverityLevel
- new ort.Tensor('int64', BigInt64Array, dims) for token inputs; new ort.Tensor('float32', Float32Array, dims)
- session.run(feeds, options?) or session.run(feeds, fetches, options?): Promise<ReturnType>
- session.inputNames, session.outputNames, session.inputMetadata, session.outputMetadata
- tensor.data, tensor.dims, tensor.dispose(); session.release(): Promise<void>
- Not provided by these calls: tokenization, pooling, vector storage and search (the build must supply them)

**pitfalls**
- Intel Macs: no darwin/x64 binary in 1.31.1 (announced in 1.24.1). This conflicts with the works-on-macOS rule unless the version is pinned or a fallback exists. x64 Node under Rosetta would also look for the missing binary [uncertain].
- The official README and docs platform tables still show macOS x64 as supported, so they cannot be trusted for this.
- From 1.24.1 the announced minimum macOS is 14.0.
- Telemetry is on by default in official builds; Linux and macOS clients arrived around 1.29. Some third-party reports put the start at 1.31 [uncertain].
- The docs web page says CUDA v11.8 while the README says CUDA 12, and v11 support was removed in 1.22: the web docs are stale.
- On Linux x64 the postinstall downloads CUDA libraries by default. Third-party reports describe installs failing on unreachable download hosts or unrecognized CUDA versions [uncertain].
- `run()` blocks the JavaScript thread while the native call executes.
- Alpine/musl Linux: a third-party report says the native runtime cannot load there; no official statement was found [uncertain].
- A third-party report describes a mutex abort at process exit on macOS with 1.23.2 after a session has existed; test this before pinning [uncertain].
- `startProfiling()` is a no-op in the Node binding source; do not use it for timing.
- `onnxruntime-web` is single-threaded in Node, so its latency may be much higher than the native runtime [uncertain].
- The `onnxruntime-node` version can trail the core release (1.31.1 on npm against core 1.32.0).

*As of: 2026-12-26 (pages opened that day; npm latest onnxruntime-node 1.31.1, core release v1.32.0)*

**Sources**
- [Get started with ONNX Runtime Node.js binding](https://onnxruntime.ai/docs/get-started/with-javascript/node.html) (official-docs) -- "npm install onnxruntime-node"
- [onnxruntime-node README at v1.31.1](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/node/README.md) (official-docs) -- "ONNXRuntime works on Node.js v16.x+ (recommend v20.x+) or Electron v15.x+ (recommend v28.x+)."
- [onnxruntime-node README on main](https://raw.githubusercontent.com/microsoft/onnxruntime/main/js/node/README.md) (official-docs) -- "CUDA v11 support was removed in v1.22 (summary of the page's statement)"
- [JS API: SessionOptions](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSession.SessionOptions.html) (official-docs) -- "intraOpNumThreads: number; available only in Node.js and React Native"
- [JS API: InferenceSessionFactory](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSessionFactory.html) (official-docs) -- "create(uri: string, options?: SessionOptions): Promise<InferenceSession>;"
- [inference-session.ts (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/common/lib/inference-session.ts) (repo) -- "release(): Promise<void>;"
- [tensor.ts (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/common/lib/tensor.ts) (repo) -- "new (data: BigInt64Array, dims?: readonly number[]): TypedTensor<'int64'>;"
- [backend.ts (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/node/lib/backend.ts) (repo) -- "resolve(this.#inferenceSession.run(feeds, fetches, options));"
- [install.js (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/node/script/install.js) (repo) -- "--onnxruntime-node-install=skip"
- [install-metadata.js (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/node/script/install-metadata.js) (repo) -- ""linux/x64": ['cuda12']"
- [install.js (v1.23.2)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/js/node/script/install.js) (repo) -- "--onnxruntime-node-install=skip"
- [npm registry: onnxruntime-node latest](https://registry.npmjs.org/onnxruntime-node/latest) (other) -- "version 1.31.1; unpackedSize 307626018"
- [npm registry: onnxruntime-node dist-tags](https://registry.npmjs.org/onnxruntime-node) (other) -- ""latest":"1.31.1""
- [npm registry: onnxruntime-node 1.23.2](https://registry.npmjs.org/onnxruntime-node/1.23.2) (other) -- "dist.unpackedSize: 258,351,454"
- [unpkg file list: onnxruntime-node 1.31.1](https://unpkg.com/onnxruntime-node@1.31.1/?meta) (other) -- "/bin/napi-v6/darwin/arm64/onnxruntime_binding.node (no darwin/x64 entry)"
- [unpkg file list: onnxruntime-node 1.23.2](https://unpkg.com/onnxruntime-node@1.23.2/?meta) (other) -- "/bin/napi-v6/darwin/x64/onnxruntime_binding.node"
- [ONNX Runtime releases](https://github.com/microsoft/onnxruntime/releases) (repo) -- "ONNX Runtime v1.32.0, 13 Nov, Latest"
- [Release v1.24.1](https://github.com/microsoft/onnxruntime/releases/tag/v1.24.1) (repo) -- "x86_64 binaries for macOS/iOS are no longer provided and minimum macOS is raised to 14.0"
- [Release v1.29.0](https://github.com/microsoft/onnxruntime/releases/tag/v1.29.0) (repo) -- "POSIX telemetry is now available on Linux, macOS, Android, and iOS when ONNX Runtime is built with telemetry enabled."
- [Release v1.31.0](https://github.com/microsoft/onnxruntime/releases/tag/v1.31.0) (repo) -- "Supported native builds now default to 1DS telemetry."
- [Release v1.32.0](https://github.com/microsoft/onnxruntime/releases/tag/v1.32.0) (repo) -- "This is the last release for CocoaPods"
- [Issue #27961: onnxruntime-node no longer shipping x86-64](https://github.com/microsoft/onnxruntime/issues/27961) (forum) -- "Looks like it is being built as github actions, but it is not making it to npm packaging."
- [Issue #34322: make 1DS telemetry opt-in](https://github.com/microsoft/onnxruntime/issues/34322) (forum) -- "since 1.29, the official Linux and macOS packages send telemetry to Microsoft by default."
- [ONNX Runtime Privacy.md (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/docs/Privacy.md) (official-docs) -- "Set `ORT_DISABLE_TELEMETRY=1` before ONNX Runtime initializes."
- [ONNX Runtime Privacy.md (main)](https://raw.githubusercontent.com/microsoft/onnxruntime/main/docs/Privacy.md) (official-docs) -- "Telemetry is turned ON by default in the official builds"
- [onnxruntime-web README (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/web/README.md) (official-docs) -- "Node.js only support single-threaded `wasm` EP."
- [npm registry: onnxruntime-web latest](https://registry.npmjs.org/onnxruntime-web/latest) (other) -- "version 1.31.1; unpackedSize 150622959"
- [npm registry: @huggingface/transformers latest](https://registry.npmjs.org/@huggingface/transformers/latest) (other) -- "onnxruntime-node: 1.30.0"
- [Thread management](https://onnxruntime.ai/docs/performance/tune-performance/threading.html) (official-docs) -- "Default: (not specified or 0)."
- [Quantize ONNX models](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) (official-docs) -- "it is recommended to use dynamic quantization for RNNs and transformer-based models"


### Official documentation: ripgrep
*Find the OFFICIAL documentation for "ripgrep": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

The current stable ripgrep is 16.0.0 (published 2026-11-22), but the npm route for Node, `@vscode/ripgrep` 1.18.0, appears to bundle 15.0.0 on most targets [uncertain], so `hfy find` should use only flags that work on 15.x or check the version first. Spawn `rg --no-config --json` with an explicit search path or ignored stdin, and treat ripgrep's ignore filtering as a convenience rather than a secret guard, because explicit paths and `--glob` override it. I saw no labelled breaking change after 14.0.0 (2023-11-26) and no published advisory on the project's GitHub security page. No older retrieval papers were needed for this documentation item.

**Key findings**
- Releases from the CHANGELOG: 16.0.0 (2026-11-22), 15.2.0 (2026-07-15), 15.1.0 (2025-10-22), 15.0.0 (2025-10-15), 14.1.1 (2024-09-08). The GitHub API confirms 16.0.0 and 15.2.0 are not prereleases.
- 16.0.0 adds `--in`/`--in0` (read search paths from a file), `-G/--glob-not`, the `RIPGREP_THREADS` variable and `--max-bytes`. A build that may run 15.x should not depend on any of them.
- The only labelled breaking change found from 14.0.0 to 16.0.0 is in 14.0.0 (2023-11-26, older than the 2-year range): `-C` combined with `-A`/`-B` now overrides only partially.
- Default filtering skips ignore-rule matches, hidden files and directories, binary files (any NUL byte) and symbolic links.
- Exit status is 0 for a match, 1 for no match and 2 for an error, including soft errors such as an unreadable file. With `-q`, a match can still give a non-error status despite an error.
- `--json` writes one JSON object per line. The printer library documents `begin`, `match`, `context` and `end`; text that is not valid UTF-8 arrives base64-encoded under `bytes` instead of `text`; submatch offsets are byte offsets into `lines`, not character offsets.
- The `rg` command also emits a final `summary` message with `--json` [uncertain: from background knowledge; the library page opened does not list it].
- `--json` cannot be combined with `--files`, `--files-with-matches`, `--files-without-match`, `--count` or `--count-matches`, and `--max-columns` has no effect with it.
- `--max-count` limits matching lines per file, not across the whole search.
- `--sort` makes result order consistent but turns off parallelism.
- `@vscode/ripgrep` 1.18.0 (MIT) has no postinstall step or runtime download. It pulls a per-platform binary through `optionalDependencies` (12 packages). The linux-x64 package is 5,729,723 bytes unpacked; other platforms' sizes were not checked.
- The repository's `binaries.lock.json` (main branch, package.json 1.18.0) pins ripgrep-prebuilt v15.0.1 for most targets and v13.0.0-4 for arm-gnueabihf, powerpc64le and s390x. The v15.0.1 `config.json` builds upstream tag 15.0.0. That the published 1.18.0 tarballs match this lock file is an inference [uncertain].
- The 16.0.0 release archives are about 1.8 to 2.2 MB for the Windows x86_64, macOS and Linux x86_64 and aarch64 assets listed.
- System installs: `winget install BurntSushi.ripgrep.MSVC`, `choco install ripgrep`, `scoop install ripgrep`, `brew install ripgrep`, `apt-get install ripgrep`, `dnf install ripgrep`, or `cargo install ripgrep`. Distro versions may lag upstream [uncertain: distro versions not checked].
- CVE-2021-3013 (arbitrary program execution from the current directory on Windows via `--pre` or `-z`) affects versions before 13.0.0 and is fixed in 13.0.0. It predates the research range.

**Recommendations**
- Resolve one known binary: either depend on `@vscode/ripgrep` and spawn `rgPath` (state the download size, about 5.7 MB unpacked on linux-x64), or accept a system `rg` after checking `rg --version`. Which of these `hfy` does today was not checked.
- Do not require 16.0.0. Stay on flags available in 15.0.0, and gate `--in`, `-G` and `--max-bytes` behind a version check.
- Always pass `--no-config`, so a user's `RIPGREP_CONFIG_PATH` file cannot add flags such as `--hidden` and change what is searched or sent.
- Always pass a search path such as `./`, or spawn with stdin ignored (`stdio: ['ignore','pipe','pipe']`), so `rg` does not sit waiting on an open stdin pipe.
- Never forward model-written flags, globs or paths unfiltered. Put patterns after `-e`, put `--` before paths, and use `-F` for literal identifiers from the question.
- Apply the build's own secret and ignore filter to every path before anything is read or sent. Do not use `--hidden`, `--no-ignore`, `-u`, `--pre` or `-z`.
- If a file list from git or an index is passed to `rg`, filter it against ignore and secret rules first, because named paths bypass those rules.
- Add `--no-require-git` so `.gitignore` is still respected in project folders that are not git repositories.
- Treat exit 1 as 'no matches'. On exit 2, keep any partial results, record that the search was incomplete, and do not silently count it as zero matches in recall tests.
- Parse stdout as a line stream, handle both `text` and `bytes`, ignore unknown message types, cap line length and total output in Node, and stop the process when the cap is reached.
- Before showing a line, re-read the file and confirm that the line number still holds that text. This meets 'every line shown exists now' even if files change after the search.
- Normalise `\` to `/` in returned paths on Windows before matching them against labels or stored data.
- For stored free tests, sort results in Node or use `--sort path`, and record the `rg` version, since ignore handling changed between 15.0.0 and 16.0.0. For live runs, sort in Node to keep parallel search.
- On Windows, spawn an absolute path to the binary rather than the bare name `rg`, so a planted `rg.exe` in the searched project cannot be picked up [uncertain: Node's executable lookup order was not checked].

**current version:** 16.0.0 (2026-11-22)

**api surface**
- `rg --version`: check the binary before using version-specific flags.
- `rg --no-config --json --no-require-git [-F] [-i | -S] [-w] -e PATTERN -- ./`: main content search.
- `rg --no-config --files --no-require-git ./`: list the files that would be searched (not combinable with `--json`).
- Limits: `-m/--max-count NUM` (per file), `--max-filesize NUM`; `--max-columns NUM` only for non-JSON output.
- `-g/--glob GLOB`: narrows file types, but overrides ignore rules, so allow only fixed, vetted globs.
- `--ignore-file PATH`: extra gitignore-format exclusions; it ranks below ignore files found in the tree, so it cannot be the only secret filter.
- `--sort path`: stable order for tests, single-threaded.
- 16.0.0 only, optional: `--in`/`--in0 FILE`, `-G/--glob-not`, `--max-bytes`.
- Exit codes: 0 match, 1 no match, 2 error.
- Node: `const { rgPath } = require('@vscode/ripgrep')`, then `child_process.spawn(rgPath, args, { stdio: ['ignore','pipe','pipe'] })`.

**pitfalls**
- Version skew: upstream is 16.0.0, while `@vscode/ripgrep` 1.18.0 appears to ship 15.0.0 (13.x-based builds on three less common targets) [uncertain].
- 15.0.0 has a `--line-buffered` regression, fixed in 15.1.0, that can delay output.
- 15.2.0 fixed a gitignore matching bug when searching across multiple directories. A 15.0.0 binary lacks the fix, so search from one root and keep your own ignore filter.
- 15.0.0 and 16.0.0 also changed gitignore handling (parent-directory rules, BOM, trailing spaces, lone `!`), so the searched file set can differ between versions.
- Explicitly named files are searched even if hidden or ignored. It follows that `--in` paths behave the same way, since they act as positional arguments [uncertain: inference, not tested].
- `--glob` overrides all ignore logic, so a broad or model-written glob can pull in ignored secrets.
- A secret in a tracked, non-hidden, non-ignored file is searched and returned. ripgrep does no secret detection.
- With no path argument and a piped stdin, `rg` searches stdin instead of the directory, which can look like a hang or an empty result from Node.
- Ignore rules also come from parent directories, global git excludes, `.ignore` and `.rgignore`, so results can differ between machines. `.ignore` and `.rgignore` can re-include files that `.gitignore` excludes.
- Exit 2 can accompany partial results, for example when one file is unreadable.
- Windows output uses `\` path separators.
- `--pre` and `-z` run external programs; leave them unused.

*As of: 2026-12-26: ripgrep 16.0.0 (released 2026-11-22); @vscode/ripgrep 1.18.0*

**Sources**
- [ripgrep CHANGELOG](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/CHANGELOG.md) (official-docs) -- "16.0.0 (2026-11-22)"
- [ripgrep releases](https://github.com/BurntSushi/ripgrep/releases) (official-docs) -- "Files are searched in CLI order when multithreaded (summary of 15.0.0 notes)"
- [GitHub API: ripgrep releases](https://api.github.com/repos/BurntSushi/ripgrep/releases?per_page=6) (repo) -- "16.0.0, published_at 2026-11-22T22:59:48Z, prerelease false"
- [ripgrep User Guide](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md) (official-docs) -- "ripgrep considers any file with a `NUL` byte to be binary."
- [ripgrep README](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/README.md) (official-docs) -- "winget install BurntSushi.ripgrep.MSVC"
- [ripgrep man page template](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/doc/template.rg.1) (official-docs) -- "If no match could be found, then the exit status is 1."
- [ripgrep 16.0.0 long help template](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/doc/template.long.help) (official-docs) -- "File paths specified on the command line override glob and ignore rules."
- [ripgrep 16.0.0 flag definitions (defs.rs)](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/defs.rs) (official-docs) -- "This always overrides any other ignore logic. (on --glob)"
- [ripgrep 16.0.0 argument handling (hiargs.rs)](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/hiargs.rs) (repo) -- "lot of "exec process" APIs will open a stdin pipe even though stdin"
- [ripgrep FAQ](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/FAQ.md) (official-docs) -- "Currently, this will disable all parallelism."
- [grep-printer JSON format](https://docs.rs/grep-printer/latest/grep_printer/struct.JSON.html) (official-docs) -- "the printer guarantees that the `text` field is used whenever the underlying bytes are valid UTF-8."
- [microsoft/vscode-ripgrep README](https://raw.githubusercontent.com/microsoft/vscode-ripgrep/main/README.md) (official-docs) -- "There is no `postinstall` step and no runtime network access."
- [npm registry: @vscode/ripgrep latest](https://registry.npmjs.org/@vscode/ripgrep/latest) (other) -- "version 1.18.0, license MIT, 12 optionalDependencies"
- [npm registry: @vscode/ripgrep-linux-x64 latest](https://registry.npmjs.org/@vscode/ripgrep-linux-x64/latest) (other) -- "unpackedSize 5729723"
- [vscode-ripgrep binaries.lock.json](https://raw.githubusercontent.com/microsoft/vscode-ripgrep/main/binaries.lock.json) (repo) -- "x86_64-unknown-linux-musl: v15.0.1"
- [vscode-ripgrep package.json](https://raw.githubusercontent.com/microsoft/vscode-ripgrep/main/package.json) (repo) -- "version 1.18.0"
- [ripgrep-prebuilt v15.0.1 config.json](https://raw.githubusercontent.com/microsoft/ripgrep-prebuilt/v15.0.1/config.json) (repo) -- "repo BurntSushi/ripgrep, tag 15.0.0"
- [OSV: GHSA-g4xg-fxmg-vcg5 (CVE-2021-3013)](https://osv.dev/vulnerability/GHSA-g4xg-fxmg-vcg5) (other) -- "ripgrep before 13 on Windows allows attackers to trigger execution of arbitrary programs from the current working directory"
- [ripgrep GitHub security advisories](https://github.com/BurntSushi/ripgrep/security/advisories) (repo) -- "There aren't any published security advisories"


### Official documentation: tree-sitter
*Find the OFFICIAL documentation for "tree-sitter": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

Tree-sitter's current stable release is v0.27.3 (npm `web-tree-sitter` 0.27.3, published 2026-12-14). For `hfy find`, the fit is the WebAssembly binding `web-tree-sitter` plus prebuilt `.wasm` grammars, used to get definition names and line ranges from the files as they are now, with no trained weights and no native compile. It only parses and queries: it does not rank or retrieve, and I found nothing showing it would raise this build's recall, so treat it as a candidate input to outlines or chunks that must pass its own free test. The main traps are old-format grammar `.wasm` files that newer runtimes cannot load, and incomplete bundled tag queries, especially for TypeScript.

**Key findings**
- Version: GitHub marks v0.27.3 as Latest (14 Dec), and the npm registry dates web-tree-sitter 0.27.3 to 2026-12-14. The GitHub release page showed no changelog for it. Recent earlier releases were 0.27.2 (7 Nov), 0.27.1 (8 Oct) and 0.27.0 (30 Aug 2026).
- The official documentation lists JavaScript (Node.js) and JavaScript (Wasm) as official bindings. It lists official parsers including Bash, C, C++, C#, CSS, Go, Java, JavaScript, JSON, PHP, Python, Ruby, Rust, Scala and TypeScript.
- web-tree-sitter 0.27.3 declares no runtime dependencies, has both ESM and CommonJS entries plus a `./debug` entry, and unpacks to 4,710,179 bytes. The two files a CommonJS run loads are web-tree-sitter.cjs (167,510 bytes) and web-tree-sitter.wasm (212,756 bytes), 380,266 bytes together (calculated).
- The package declares no `engines` field in the registry data I read, so the minimum Node version is [uncertain].
- ABI support: web-tree-sitter 0.24.x loads parser ABI 13-14, and 0.25.0 and later load ABI 13-15. The README also says some prebuilt `.wasm` files use an older dynamic-linking format that newer versions cannot load, so a matching ABI number alone is not enough.
- Grammar package tree-sitter-javascript 0.25.0 ships tree-sitter-javascript.wasm (411,770 bytes) and queries/tags.scm. It also ships native prebuilds and C source, has an `install` script (`node-gyp-build`), and unpacks to 6,519,921 bytes.
- tree-sitter-python 0.25.0 ships a 457,883-byte .wasm. tree-sitter-typescript 0.23.2 ships typescript (1,413,849 bytes) and tsx (1,445,638 bytes) .wasm files.
- Calculated size of runtime plus JavaScript, TypeScript, TSX and Python grammars: 380,266 + 411,770 + 1,413,849 + 1,445,638 + 457,883 = 4,109,406 bytes, about 4.1 MB before compression. Each further language adds its own .wasm.
- Aggregate grammar bundles are far larger. @vscode/tree-sitter-wasm 0.3.1 (MIT) is 22,082,102 bytes, with .wasm grammars including bash, c-sharp, cpp, go, java, javascript, php, powershell, python, ruby, rust, tsx and typescript. tree-sitter-wasms 0.1.13 is 51,769,841 bytes and was built with tree-sitter-cli ^0.20.8.
- The native binding `tree-sitter` is at 0.25.1 and installs through `node-gyp-build`, with `node-addon-api` as a dependency. The README says running .wasm in Node.js is considerably slower than the native bindings; it gives no figure, so the cost of parsing 10,000 files is [uncertain] and must be measured.
- Tag captures follow `@role.kind` with `@name`, and optionally `@doc`: definition.class, .function, .interface, .method and .module, and reference.call, .class and .implementation. The `tree-sitter tags` CLI command and `queries/tags.scm` are the documented convention.
- TypeScript's own tags.scm has no pattern for class_declaration, function_declaration or method_definition. Its tree-sitter.json lists both `queries/tags.scm` and `node_modules/tree-sitter-javascript/queries/tags.scm` for typescript and tsx, so both must be loaded.
- Python's tags.scm captures module-level assignments (definition.constant), class_definition, function_definition and calls. It has no separate method kind.
- Points are zero-based. A row counts line feed (`\n`) characters only.
- Related retrieval evidence: cAST (arXiv 2506.15655 v2, revised 2025-10-02) uses tree-sitter for AST chunking. It reports Recall@5 up 1.8-4.3 points on RepoEval and 0.7-1.1 on SWE-Bench, with embedding-style retrievers. This is the authors' result, not a test of a Haiku scout, and is far below this build's stated 95% range of about 20 points for 40-question tests.
- Older than the two-year range: aider's repo map (2023-10-22) used tree-sitter tags queries to find definitions and references, ranked files with a graph algorithm, and fitted the result into a default 1k-token map. It needs no trained weights.

**Recommendations**
- Use `web-tree-sitter` (WASM), not the native `tree-sitter` package, to meet 'nothing heavy by default' and Windows, macOS and Linux with Node. Pin an exact version (0.27.3) and commit the lockfile.
- Take grammar .wasm files from the official tree-sitter-<language> packages or releases, or build them with a current tree-sitter CLI. Do not use tree-sitter-wasms 0.1.13 with web-tree-sitter 0.26 or later.
- Ship only the needed .wasm and tags.scm files, with licence notices, or offer them as an optional download that states its size (about 4.1 MB uncompressed for JS, TS, TSX and Python, calculated). Do not add the grammar packages as ordinary runtime dependencies without checking their install scripts and unused native files.
- Make the first step a free load test: on Windows, macOS and Linux, Language.load each chosen .wasm with web-tree-sitter 0.27.3 and parse a fixture. Drop or rebuild any grammar that fails. Compatibility of each file listed here with 0.27.3 was not executed and is [uncertain].
- Time a cold parse of a 50-file and a 10,000-file project before relying on it inside the 5-second limit. Proposed drop rule (estimate, set by me): drop parse-at-query-time for all files if it takes more than 1 s on the 10,000-file project, and parse only candidate files or use a cache keyed on content hash.
- For TypeScript and TSX, concatenate the JavaScript and TypeScript tags queries. Add fixture tests that class, function, method, arrow function, interface and type declarations are all found, and write extra patterns where they are not (the bundled queries shown have none for type aliases or enums in TypeScript).
- Run queries through `new Query(language, source)`. Apply `#strip!` and `#select-adjacent!` yourself if doc comments are wanted, because web-tree-sitter only exposes them.
- Fall back to the present text search for unsupported languages, documents, configuration and files that fail to parse, so tree-sitter never becomes a ceiling on which places can be listed.
- To keep every shown line real, parse the bytes read at query time, or invalidate cache entries by content hash, and report row + 1. Apply the secret and ignored-file filter before reading, parsing or caching.
- Test any outline or symbol-chunk gain as its own step against the current list, first on stored material. Do not carry over cAST's numbers as an expected gain for this build.

**current version:** 0.27.3 (tree-sitter core and npm web-tree-sitter, 2026-12-14)

**api surface**
- npm install web-tree-sitter@0.27.3 (ESM or CommonJS)
- import { Parser, Language, Query } from 'web-tree-sitter'
- await Parser.init(moduleOptions?)  // once before use; locateFile can point to the runtime .wasm
- const lang = await Language.load(pathOrUrlOrUint8Array)
- const parser = new Parser(); parser.setLanguage(lang)
- parser.parse(source, oldTree?, { progressCallback?, includedRanges? }) -> Tree | null
- tree.rootNode; node.startPosition / node.endPosition (zero-based row); node.startIndex / node.endIndex
- const query = new Query(lang, tagsScmSource)
- query.matches(node, { matchLimit?, progressCallback? }) / query.captures(node, options); query.didExceedMatchLimit()
- tree.delete(); parser.delete()  // WASM memory is freed by hand; also delete Query objects
- Tag captures: @name, @doc, @definition.{class,function,method,interface,module,constant}, @reference.{call,class,implementation}
- Grammar assets: tree-sitter-<language>.wasm and queries/tags.scm
- Building a missing grammar (developer only): npx tree-sitter build --wasm <grammar dir>  // since 0.26.1 downloads wasi-sdk on first use

**pitfalls**
- Old-format grammar .wasm files (for example tree-sitter-wasms 0.1.13, built with CLI 0.20.x) fail in Language.load on web-tree-sitter 0.26.x (issue #5171, opened 2025-12-26). The reporter traced it to a required `dylink.0` section. Pinning 0.25.x or rebuilding the grammars works around it.
- 0.25.0 (2025-02-01) changes: ABI 15; web binding rewritten in TypeScript; CommonJS and ESM published; `Language.query` deprecated in favour of `new Query`; `QueryMatch.pattern` renamed to `patternIndex`; timeouts and cancellation flags deprecated in favour of progress callbacks.
- 0.26 changes: deprecated library functions removed; `tree-sitter.js` renamed to `web-tree-sitter.js`; query predicates must end in `!` or `?`; Wasm builds moved from Emscripten to wasi-sdk. Older tutorials and import paths will break.
- 0.27.0 (2026-08-30) marked breaking changes are mainly in the Rust, CLI, highlight and C allocator areas. I saw none for the JavaScript parse or query calls, but the notes were read through an extraction tool, so completeness is [uncertain].
- progressCallback is documented as cancelling when it returns true, but ParseOptions types it as returning void. Test cancellation before relying on it. A cancelled parse returns null, and the parser resumes on the next call unless reset() is called, so call reset() before parsing another file.
- web-tree-sitter does not execute `#strip!` or `#select-adjacent!`; unhandled, `@doc` captures may include comment markers or unrelated comments.
- TypeScript's tags.scm alone misses ordinary classes, functions and methods; load the JavaScript tags query too. Whether every JavaScript pattern compiles cleanly against the TSX and TypeScript grammars was not executed here: [uncertain].
- The `matchLimit` doc comment says greater than 0 and at most 65536, while the code defaults to 0xFFFFFFFF and does not enforce the range. Check didExceedMatchLimit() after each call when a limit is set.
- Trees, parsers and queries live in WASM memory and need delete(); indexing thousands of files without it is likely to grow memory (estimate from the manual-delete design, not measured).
- WASM parsing in Node is documented as considerably slower than the native binding; no number is given.
- Rows count only `\n`, so a file with bare-CR line endings would report wrong line numbers.
- A parse tree still comes back for code with syntax errors, so missing or partial symbols can be silent; keep a text-search fallback (general tree-sitter behaviour, not re-verified on the pages opened) [uncertain].

*As of: 2026-12-26; tree-sitter and web-tree-sitter 0.27.3 (published 2026-12-14)*

**Sources**
- [Tree-sitter official documentation: introduction (bindings and parsers)](https://tree-sitter.github.io/tree-sitter/) (official-docs) -- "Extracted, not verbatim: official bindings include JavaScript (Node.js) and JavaScript (Wasm)."
- [Tree-sitter docs: Basic parsing](https://tree-sitter.github.io/tree-sitter/using-parsers/2-basic-parsing.html) (official-docs) -- "In a point, rows and columns are zero-based."
- [Tree-sitter docs: Code navigation](https://tree-sitter.github.io/tree-sitter/4-code-navigation.html) (official-docs) -- "Extracted: captures use the @role.kind format with a @name capture; tag queries live at queries/tags.scm."
- [Tree-sitter docs: Predicates and directives](https://tree-sitter.github.io/tree-sitter/using-parsers/queries/3-predicates-and-directives.html) (official-docs) -- "Extracted: the Rust crate and WebAssembly binding implement a few common predicates; the C library handles none."
- [web-tree-sitter README (v0.27.3)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.3/lib/binding_web/README.md) (official-docs) -- "Notice that executing `.wasm` files in Node.js is considerably slower than running Node.js bindings."
- [web-tree-sitter README (master)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md) (official-docs) -- "Extracted: 0.24.x supports ABI 13-14; >= 0.25.0 supports 13-15; some prebuilt .wasm files use an older dynamic-linking format."
- [tree-sitter releases](https://github.com/tree-sitter/tree-sitter/releases) (repo) -- "v0.27.3 (Latest)"
- [Release v0.27.0](https://github.com/tree-sitter/tree-sitter/releases/tag/v0.27.0) (repo) -- "Extracted: Language.loadSync added; ts_set_allocator signature changed; Node::child_count returns u32 in Rust."
- [Release v0.26.1](https://github.com/tree-sitter/tree-sitter/releases/tag/v0.26.1) (repo) -- "Extracted: deprecated functions removed; tree-sitter.js renamed to web-tree-sitter.js; query predicates must end in ! or ?."
- [Release v0.25.0](https://github.com/tree-sitter/tree-sitter/releases/tag/v0.25.0) (repo) -- "Extracted: ABI bumped to 15; Language.query deprecated in favor of new Query."
- [Issue #5171: web-tree-sitter 0.26.x incompatible with WASM files built by tree-sitter-cli 0.20.x](https://github.com/tree-sitter/tree-sitter/issues/5171) (repo) -- "web-tree-sitter 0.26.x incompatible with WASM files built by tree-sitter-cli 0.20.x"
- [web-tree-sitter type declarations 0.27.3](https://unpkg.com/web-tree-sitter@0.27.3/web-tree-sitter.d.ts) (repo) -- "static load(input: string | URL | Uint8Array): Promise<Language>;"
- [web-tree-sitter query.ts (v0.27.3)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.3/lib/binding_web/src/query.ts) (repo) -- "Extracted: unknown operators are pushed to predicates[patternIndex] and not executed."
- [web-tree-sitter parser.ts (v0.27.3)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.3/lib/binding_web/src/parser.ts) (repo) -- "Extracted: setLanguage throws 'Incompatible language version' outside the supported range; parse returns null if cancelled."
- [web-tree-sitter 0.27.3 package metadata](https://registry.npmjs.org/web-tree-sitter/latest) (other) -- ""version": "0.27.3"; "unpackedSize": 4710179"
- [web-tree-sitter publish dates (npm registry)](https://registry.npmjs.org/web-tree-sitter) (other) -- "0.27.3: December 14, 2026 (from the time field)"
- [web-tree-sitter 0.27.3 file list](https://unpkg.com/web-tree-sitter@0.27.3/?meta) (other) -- "/web-tree-sitter.wasm 212756; /web-tree-sitter.cjs 167510"
- [tree-sitter-javascript 0.25.0 file list](https://unpkg.com/tree-sitter-javascript@0.25.0/?meta) (other) -- "/tree-sitter-javascript.wasm 411770"
- [tree-sitter-javascript package metadata](https://registry.npmjs.org/tree-sitter-javascript/latest) (other) -- ""install": "node-gyp-build""
- [tree-sitter-javascript 0.25.0 tags.scm](https://unpkg.com/tree-sitter-javascript@0.25.0/queries/tags.scm) (repo) -- "Extracted: uses #strip!, #select-adjacent!, #not-eq?, #not-match?."
- [tree-sitter-python file list](https://unpkg.com/tree-sitter-python/?meta) (other) -- "/tree-sitter-python.wasm 457883"
- [tree-sitter-python 0.25.0 tags.scm](https://unpkg.com/tree-sitter-python@0.25.0/queries/tags.scm) (repo) -- "Extracted: definition.constant, definition.class, definition.function, reference.call."
- [tree-sitter-typescript file list](https://unpkg.com/tree-sitter-typescript/?meta) (other) -- "/tree-sitter-typescript.wasm 1413849; /tree-sitter-tsx.wasm 1445638"
- [tree-sitter-typescript 0.23.2 tags.scm](https://unpkg.com/tree-sitter-typescript@0.23.2/queries/tags.scm) (repo) -- "(interface_declaration name: (type_identifier) @name) @definition.interface"
- [tree-sitter-typescript 0.23.2 tree-sitter.json](https://unpkg.com/tree-sitter-typescript@0.23.2/tree-sitter.json) (repo) -- ""tags": ["queries/tags.scm", "node_modules/tree-sitter-javascript/queries/tags.scm"]"
- [@vscode/tree-sitter-wasm package metadata](https://registry.npmjs.org/@vscode/tree-sitter-wasm/latest) (other) -- "Pre-built WASM files for Tree-Sitter and Tree-Sitter languages that VS Code uses"
- [@vscode/tree-sitter-wasm 0.3.1 file list](https://unpkg.com/@vscode/tree-sitter-wasm@0.3.1/?meta) (other) -- "/wasm/tree-sitter-cpp.wasm 5394393"
- [tree-sitter-wasms package metadata](https://registry.npmjs.org/tree-sitter-wasms/latest) (other) -- ""tree-sitter-cli": "^0.20.8""
- [tree-sitter (native Node binding) package metadata](https://registry.npmjs.org/tree-sitter/latest) (other) -- ""install": "node-gyp-build""
- [cAST: Enhancing Code Retrieval-Augmented Generation with Structural Chunking via AST](https://arxiv.org/html/2506.15655v2) (paper) -- "all models show gains of 1.2–3.3 points in Precision and 1.8–4.3 in Recall."
- [Aider: Building a better repository map with tree-sitter (2023)](https://aider.chat/2023/10/22/repomap.html) (article) -- "Extracted: tree-sitter replaces ctags; files are ranked with a graph algorithm within a 1k-token default budget."


### Official documentation: Git log
*Find the OFFICIAL documentation for "Git log": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

The current source release is Git 2.98.0 (2026-12-21). `git log` needs no model call and is enough to mine file names for a 'files changed together' signal, provided Git is treated as optional, output is parsed NUL-delimited with rename detection off, and history paths are filtered against the files that exist and are not ignored today. History also lists deleted and once-committed files, and `git check-ignore` skips tracked files unless `--no-index` is given. Older and recent papers suggest history can help localization, but neither shows what it would gain for this build's Haiku scout and questions.

**Key findings**
- git-scm.com lists 2.98.0, dated 2026-12-21, as the latest source release. The online git-log manual is at 2.98.0.
- The Windows install page lists 2.56.1(2), released 2026-11-30, as the latest maintained Git for Windows build, so installed versions lag the source release and differ by platform.
- Install routes: on Windows, the installer, portable archive, `winget install --id Git.Git -e --source winget` or Chocolatey; on macOS, Homebrew, MacPorts or `xcode-select --install`; on Linux, the distribution's package manager. RHEL-family distributions typically ship older versions.
- `diff.renames` defaults to true and applies to `git log`. `--no-renames` turns detection off even when configuration asks for it. `-M` defaults to a 50% similarity threshold.
- `diff.renameLimit` defaults to 1000, and the exhaustive part of rename detection is O(N^2).
- `--diff-merges` defaults to `off` unless `--first-parent` is used, so merge commits normally list no files. `--no-merges` equals `--max-parents=1`.
- `--since` stops at the first commit older than the date. `--since-as-filter` visits all commits in the range. `-n`/`--max-count` limits the number of commits.
- `core.quotePath` defaults to true and C-escapes unusual and non-ASCII path bytes. `-z` outputs path names verbatim with NUL terminators.
- In 2.98.0 the costly per-parent rename following in `--follow` became opt-in (`--follow=merges` or `log.follow=merges`) after `--follow` performance was severely degraded by a recent change. `--follow` works for a single file only.
- `git check-ignore` does not show tracked files unless `--no-index` is given. It exits 0 if at least one path is ignored, 1 if none is, and 128 on a fatal error.
- In a partial clone, missing objects are fetched on demand, one at a time. `--no-lazy-fetch` or `GIT_NO_LAZY_FETCH=1` turns this off.
- The planned Git 3.0 changes page lists no `git log` change. It removes `git whatchanged` (replacement: `git log --raw`), makes SHA-256 and reftable the defaults for new repositories, and makes Rust a mandatory build dependency. It gives no release date.
- Zimmermann, Weißgerber, Diehl and Zeller (ICSE 2004, older foundational work): association rules mined from version history predicted 26% of further files to change and 15% of functions or variables; the top three suggestions held a correct location with 64% likelihood. This is change prediction, not question answering.
- RepoMem (arXiv 2510.01003, 2025) added commit-history memory to LocAgent with GPT-4o. File Acc@5 on SWE-bench-Verified rose from 71.6 to 76.5, and on SWE-bench-Live from 63.1 to 66.2. It uses commit messages, linked issues and LLM summaries, so it is not a test of co-change counts alone.

**Recommendations**
- Use Git only as an optional signal. If Git is missing, the folder is not a work tree, or Git refuses the repository (`safe.directory`), skip the signal and carry on. Add no bundled Git.
- Read only commit hash, time and changed path names. Do not read patches, commit messages or author fields: co-change counting does not need them, and they can carry secrets or personal data.
- Filter every history path before it is stored or sent: (1) keep only paths in `git ls-files -z --cached` that also exist on disk; (2) drop paths reported by `git check-ignore --no-index --stdin -z`; (3) apply the product's own secret-file exclusion. This covers deleted files and files committed once and ignored later.
- Treat a co-changed file only as a candidate. Take the shown lines from the current file on disk, never from history.
- Bound the read with `-n <N>` and skip commits that touch very many files. Choose N and the per-commit file cap in a free test; any starting values are estimates, not sourced figures.
- First free test: on the used-up sets `labels/find-new` to `find-new-4`, count how many of the 46 never-listed places sit in files co-changed with listed files, and how many extra candidates that adds. Drop the idea if the gain is within noise or the list grows too much; the spec writer must set the number. Do not treat the result as proof.
- Guard against leakage in that test: mine history only up to the commit the questions were written against.
- If the list gets longer, state the expected pick rate for added places against the repository's figure of 55% for new places and 91% for old ones. History evidence from the two papers does not predict that rate.
- For a partial clone, use `--no-renames` and set `GIT_NO_LAZY_FETCH=1` so that the helper does not start network fetches. Check `--is-shallow-repository` and treat a shallow history as weak or absent.
- Do not run Git inside a `.git` directory from an unknown archive without considering the official warning that its configuration and hooks can run commands. The spec should name this as a risk of adding a Git call.
- Measure `git log` wall time on the 50-file and 10,000-file cases, on Windows too, before putting it in the 5-second budget. No timing source was found, and history length may matter more than file count [uncertain].

**current version:** 2.98.0

**api surface**
- `git rev-parse --is-inside-work-tree --is-shallow-repository --show-toplevel`
- `git --no-pager --no-optional-locks -c log.showSignature=false log -n <N> --no-merges --no-renames --no-relative --name-only -z --format=tformat:%x01%H%x09%ct` (the combination and its exact byte layout were not run or verified; test the parser on a fixture repository) [uncertain]
- Environment variable `GIT_NO_LAZY_FETCH=1` (older Git versions may not recognise it) [uncertain]
- `git ls-files -z --cached` for the files tracked now
- `git check-ignore --no-index --stdin -z` to drop ignored paths, including tracked ones
- Optional: `--since-as-filter=<date>` instead of `--since` if a time window is wanted
- The other options listed here are long-standing and should work on older installed versions; no minimum Git version was checked [uncertain]

**pitfalls**
- Deleted, renamed and later-ignored files still appear in history. Printing them would break 'every line shown exists now' or could send an ignored file's name.
- `git check-ignore` without `--no-index` says nothing about tracked files, so a committed secret that matches `.gitignore` would pass. Exit code 1 means 'none ignored', not an error.
- Ignore rules do not catch a secret file that was never listed in them. A separate secret exclusion is still needed.
- With `--no-renames`, a rename appears as a delete plus an add, so history under the old name is lost after filtering. With rename detection on, results depend on the threshold and limits and cost more.
- In a partial clone, content-based rename detection may need missing file contents and trigger slow fetches. This is inferred from the rename and partial-clone documents, not stated by them [uncertain].
- User configuration (`diff.renames`, `diff.relative`, `log.showSignature`, `core.quotePath`) changes output. Set the behaviour explicitly on the command line.
- Without `-z`, non-ASCII paths are quoted and escaped, which breaks path matching.
- Merge commits show no files by default. In squash-merge repositories one commit can bundle many unrelated files and add false co-change links (estimate, from how squashing combines commits).
- `--follow` is single-file, weak on non-linear history, and had a performance regression addressed in 2.98.0. Do not use it for bulk mining.
- Shallow clones, new projects and new files give little or no signal. RepoMem also reports weaker results for repositories with limited history.
- Git refuses by default to read the configuration of a repository owned by another user (`safe.directory`), which can happen in containers and on shared drives.
- Repository configuration and hooks in an unsanitised copy of an untrusted repository can run arbitrary commands.

*As of: 2026-12-26; Git 2.98.0 (released 2026-12-21)*

**Sources**
- [git-log documentation (2.98.0)](https://git-scm.com/docs/git-log) (official-docs) -- "Show all commits more recent than <date>. This visits all commits in the range, rather than stopping at the first commit which is older than <date>."
- [Git home page](https://git-scm.com/) (official-docs) -- "Latest source release: 2.98.0 (2026-12-21)"
- [Git 2.98.0 release notes](https://gitlab.com/git-scm/git/-/raw/master/Documentation/RelNotes/2.98.0.adoc) (repo) -- "The expensive per-parent rename detection has been made opt-in"
- [Git install: Windows](https://git-scm.com/install/windows) (official-docs) -- "winget install --id Git.Git -e --source winget"
- [Git install: macOS](https://git-scm.com/install/mac) (official-docs) -- "xcode-select --install"
- [Git install: Linux](https://git-scm.com/install/linux) (official-docs) -- "apt-get install git"
- [git-config documentation (diff.renames, renameLimit, core.quotePath)](https://git-scm.com/docs/git-config) (official-docs) -- "If not set, the default value is currently 1000."
- [git-diff documentation (-z, --name-status)](https://git-scm.com/docs/git-diff) (official-docs) -- "do not munge pathnames and use NULs as output field terminators."
- [git-check-ignore documentation](https://git-scm.com/docs/git-check-ignore) (official-docs) -- "By default, tracked files are not shown at all since they are not subject to exclude rules; but see '--no-index'."
- [git-ls-files documentation](https://git-scm.com/docs/git-ls-files) (official-docs) -- "Show all files cached in Git's index, i.e. all tracked files."
- [git-rev-parse documentation](https://git-scm.com/docs/git-rev-parse) (official-docs) -- "When the repository is shallow print "true", otherwise "false"."
- [git command documentation (environment and options)](https://git-scm.com/docs/git) (official-docs) -- "Do not fetch missing objects from the promisor remote on demand."
- [pretty-formats documentation](https://git-scm.com/docs/pretty-formats) (official-docs) -- "committer date, UNIX timestamp"
- [Partial clone design notes](https://git-scm.com/docs/partial-clone) (official-docs) -- "Dynamic object fetching tends to be slow as objects are fetched one at a time."
- [gitsecurityboundary documentation](https://git-scm.com/docs/gitsecurityboundary) (official-docs) -- "It may contain configuration and hooks that cause Git to run arbitrary commands."
- [Git BreakingChanges (planned Git 3.0)](https://git-scm.com/docs/BreakingChanges) (official-docs) -- "There is no planned release date for this breaking version yet."
- [Mining Version Histories to Guide Software Changes (ICSE 2004, abstract page)](https://www.st.cs.uni-saarland.de/papers/icse2004) (paper) -- "The top three suggestions contained a correct location with 64% likelihood."
- [Improving Code Localization with Repository Memory (arXiv 2510.01003)](https://arxiv.org/html/2510.01003) (paper) -- "a 4.9% absolute improvement over the strong LocAgent baseline."


### Official documentation: Node.js
*Find the OFFICIAL documentation for "Node.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years, with older foundational papers on retrieval where needed.*

As of 2026-12-26 the newest stable Node.js is v26.15.1 (LTS "Lithium", Active LTS, released 2026-12-17), with v24.24.0 and v22.24.0 as Maintenance LTS lines. `hfy find` can be planned entirely on built-ins (file walking, running git, fetch with a deadline, SHA hashing, argument parsing, SQLite with FTS5, worker threads, a test runner), so it needs no heavy default install. The main constraints are that `node:sqlite` is only a release candidate even on v26, that FTS5 is enabled in Node's build file but was not mentioned in the API text I could read, and that several convenient options exist only on newer lines.

**Key findings**
- Release lines (checked 2026-12-26): 26.x is Active LTS (initial 2026-05-05, LTS 2026-10-28, EOL 2029-04-30). 24.x is Maintenance LTS (from 2026-10-20, EOL 2028-04-30). 22.x is Maintenance LTS (EOL 2027-04-30). 27.x is Alpha. 20.x and 25.x are EOL.
- Latest patches: v26.15.1 (2026-12-17, npm 11.21.3), v24.24.0 (2026-12-07, security release) and v22.24.0 (2026-12-07, security release).
- Installation: nodejs.org offers prebuilt binaries, a Windows .msi, .zip/.7z archives and signed source tarballs. Package-manager and version-manager install scripts are stated not to be maintained by the Node.js project. The built-in modules below need no separate install.
- Platform floor from the v22-to-v24 guide: no 32-bit Windows binaries since Node 23 and no 32-bit armv7 Linux binaries since Node 24. macOS binaries need 13.5 or later, and Linux needs glibc 2.28 or later on the listed 64-bit architectures.
- `fs.glob`, `fs.globSync` and `fsPromises.glob` were added in v22.0.0 and marked stable in v22.17.0 and v24.0.0. `exclude` accepts glob patterns from v22.14.0 and v23.7.0. `followSymlinks` arrived in v26.1.0 and `maxDepth` in v26.9.0.
- The `recursive` option of `fs.readdir` and `readdirSync` was added in v18.17.0 and v20.1.0.
- `node:sqlite` was added in v22.5.0 and has needed no flag since v22.13.0 and v23.4.0. The v26 docs rate it Stability 1.2 (release candidate, since v25.7.0). Its status and warning behaviour on 22.x and 24.x were not confirmed [uncertain].
- `SQLITE_ENABLE_FTS5` is defined in `deps/sqlite/sqlite.gyp` on the v22.x, v24.x and v26.x branches. Whether third-party Node builds linked to a system SQLite also have FTS5 was not checked [uncertain].
- `DatabaseSync` was renamed to `Database`. The old name is a documentation-only deprecated alias since v26.11.0 (DEP0210).
- `fetch` has been stable since v21.0.0 and is based on undici; `process.versions.undici` gives the bundled version. Node 26.0.0 moved to undici 8.0.2. `AbortSignal.timeout(ms)` (v16.14.0 and v17.3.0) can be passed to `fetch` as its deadline.
- `child_process.execFile` starts the program without a shell by default. `maxBuffer` defaults to 1,048,576 bytes, `timeout` to 0 (none) and `windowsHide` to false.
- `util.parseArgs` has been non-experimental since v20.0.0. `strict` defaults to true, and `allowPositionals` defaults to false when strict.
- `node:test` is stable since v20.0.0 and runs with `node --test`; code coverage is still experimental.
- `worker_threads` is Stable. The docs say workers help CPU-intensive JavaScript and not much with I/O-intensive work, and recommend a pool over one worker per task.
- `module.enableCompileCache()` was added in v22.8.0 and is no longer experimental as of v25.4.0. No startup-time gain for this tool has been measured.
- No retrieval papers were used for this item. It covers only the Node.js runtime documentation.

**Recommendations**
- In the spec, test on Node 22, 24 and 26 across Windows, macOS and Linux. Read the repository's `engines` field before relying on any API (I could not read it). If it allows versions below 22.17.0, `fs.glob` and flag-free `node:sqlite` are not safe to assume.
- If a step needs a lexical index, try built-in `node:sqlite` with FTS5 first, with no native npm dependency. Probe at run time by creating an FTS5 table, and fall back to the current path if it fails. Include that probe in the step's free test.
- On 22.x and 24.x use `DatabaseSync`, or select `sqlite.Database ?? sqlite.DatabaseSync` (my inference from the rename note).
- Do not use `fs.glob` or recursive `readdir` as the way to decide which files may be sent: their documented options include no `.gitignore` handling. Take the file list from git's ignore rules (or the existing ignore and secret filter) through `execFile` with an argument array, and apply the secret filter before anything is read into a prompt.
- For git history, pass an explicit `maxBuffer` or stream with `spawn`, set `windowsHide: true` and `timeout`, and never set `shell: true`.
- Give each question one overall deadline with `AbortSignal.timeout` (5 s budget minus local work) and pass it to every parallel `fetch`, so a slow call returns a partial result instead of breaking the limit.
- To keep "every line shown exists now", re-read each cited file at output time and compare a content hash (`crypto.hash('sha256', data)`) with the one stored at preparation time. Drop or re-locate stale entries.
- Treat worker threads as a test-first option for CPU-bound ranking on 10,000-file projects, and only after timing shows the main thread is the bottleneck. Keep file and network I/O on async APIs.
- Do not require Node 26-only options (`followSymlinks`, `maxDepth`, the `Database` name) unless the engine floor is raised.

**current version:** 26.15.1 (Active LTS "Lithium", released 2026-12-17)

**api surface**
- fs.promises.readFile / stat / readdir(path, {recursive: true, withFileTypes: true})
- fs.promises.glob(pattern, {cwd, exclude, withFileTypes}) (stable from 22.17.0 and 24.0.0)
- child_process.execFile(file, args, {maxBuffer, timeout, windowsHide, signal}) and spawn, for git
- global fetch(url, {method, headers, body, signal}), for the model API
- AbortSignal.timeout(ms)
- crypto.hash(algorithm, data) or crypto.createHash
- util.parseArgs({args, options, strict, allowPositionals})
- node:sqlite DatabaseSync (Database on newer v26) with FTS5 virtual tables (optional, test first)
- node:worker_threads Worker (optional)
- module.enableCompileCache() (optional, 22.8.0+)
- node:test and node --test, for free tests
- NODE_USE_ENV_PROXY=1 / --use-env-proxy and --use-system-ca / NODE_USE_SYSTEM_CA=1, for users behind corporate networks

**pitfalls**
- DEP0190: passing an args array to `spawn` or `execFile` with `shell` set is runtime-deprecated since v24.0.0 (documentation-only in v22.15.0). The values are not escaped, which allows shell injection.
- On Windows, `.bat` and `.cmd` files cannot be launched with `execFile`. Since the April 2024 security releases (CVE-2024-27980), `spawn` on them without `shell` fails with `EINVAL`. This matters if a CLI is reached through an npm `.cmd` shim.
- The default `maxBuffer` of 1 MiB terminates the child and truncates output. Large `git log` or `git ls-files` results can exceed it.
- `fs.glob` does not support negation patterns in `exclude`, and `followSymlinks` defaults to false.
- `dirent.path` is replaced by `dirent.parentPath` (DEP0178, listed in the v22-to-v24 guide).
- The SQLite API is not final: it is a release candidate on v26, and the class names were changed there. Behaviour on 22.x and 24.x, including any experimental warning on stderr, needs a local check [uncertain].
- FTS5 is visible in Node's build file but not in the API doc portions I could search (the page was read in full, and neither half returned a mention), so do not treat it as a documented guarantee [uncertain].
- Proxy environment variables are not honoured by default. Built-in support needs `NODE_USE_ENV_PROXY=1` (22.21.0 or 24.0.0+) or `--use-env-proxy` (22.21.0 or 24.5.0+) and is marked Stability 1.1.
- Node 26.0.0 breaking changes: legacy `_stream_*` modules and `http.Server.prototype.writeHeader` removed, `--experimental-transform-types` removed, `module.register()` runtime-deprecated, extensionless files in `type: module` packages no longer loaded as CommonJS, and NODE_MODULE_VERSION 147, so native addons must be rebuilt.
- Node 20 is EOL, and Node 22 reaches EOL on 2027-04-30, about four months after this date.
- From Node 27 the release model changes: every line has an Alpha phase and every line becomes LTS. Alpha APIs and ABI may change.

*As of: 2026-12-26 (Node.js v26.15.1; v24.24.0; v22.24.0)*

**Sources**
- [Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases) (official-docs) -- "Production applications should use only Active LTS or Maintenance LTS releases (paraphrase); v26 LTS, v25 EOL, v20 EOL"
- [Node.js Release Working Group: release schedule](https://github.com/nodejs/Release) (repo) -- "26.x Active LTS, initial 2026-05-05, EOL 2029-04-30 (table row)"
- [Node.js distribution index](https://nodejs.org/dist/index.json) (official-docs) -- "v26.15.1, 2026-12-17, lts: Lithium, npm 11.21.3"
- [Download Node.js](https://nodejs.org/en/download) (official-docs) -- "installation scripts for these tools "are not maintained by the Node.js project""
- [File system API](https://nodejs.org/api/fs.html) (official-docs) -- "v24.0.0, v22.17.0: Marking the API stable."
- [Child process API](https://nodejs.org/api/child_process.html) (official-docs) -- "If exceeded, the child process is terminated and any output is truncated."
- [SQLite API](https://nodejs.org/api/sqlite.html) (official-docs) -- "Stability: 1.2 - Release candidate."
- [sqlite.gyp (v22.x)](https://raw.githubusercontent.com/nodejs/node/v22.x/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [sqlite.gyp (v24.x)](https://raw.githubusercontent.com/nodejs/node/v24.x/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [sqlite.gyp (v26.x)](https://raw.githubusercontent.com/nodejs/node/v26.x/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [Global objects (fetch, AbortSignal)](https://nodejs.org/api/globals.html) (official-docs) -- "v21.0.0: no longer experimental"
- [Util API (parseArgs)](https://nodejs.org/api/util.html) (official-docs) -- "v20.0.0: The API is no longer experimental."
- [Deprecated APIs](https://nodejs.org/api/deprecations.html) (official-docs) -- "the values are not escaped, only space-separated, which can lead to shell injection."
- [April 2024 security releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "spawn and spawnSync fail with EINVAL on .bat/.cmd files without the shell option (paraphrase)"
- [Node.js 26.0.0 release](https://nodejs.org/en/blog/release/v26.0.0) (official-docs) -- "Undici updated to 8.0.2; NODE_MODULE_VERSION 147"
- [Node.js 22.17.0 release](https://nodejs.org/en/blog/release/v22.17.0) (official-docs) -- "fs.glob() listed among APIs marked stable"
- [Migrating from v22 to v24](https://nodejs.org/en/blog/migrations/v22-to-v24) (official-docs) -- "pre-built macOS binaries require macOS 13.5 or later (paraphrase)"
- [Worker threads API](https://nodejs.org/api/worker_threads.html) (official-docs) -- "do not help much with I/O-intensive work"
- [Modules: node:module API](https://nodejs.org/api/module.html) (official-docs) -- "module.enableCompileCache, Added in: v22.8.0"
- [Crypto API](https://nodejs.org/api/crypto.html) (official-docs) -- "hash(algorithm, data[, options]) is a one-shot digest (paraphrase)"
- [Test runner API](https://nodejs.org/api/test.html) (official-docs) -- "Stability: 2 (Stable)"
- [Command-line API](https://nodejs.org/api/cli.html) (official-docs) -- "Stability 1.1 - Active Development (NODE_USE_ENV_PROXY)"


### Explore helpers and parallel search in open coding agents
*How do Grok Build (terminal and desktop) and other open coding agents run searches: how many at once, how many rounds, what is returned to the main model, and which gains are measured rather than claimed?*

The open and documented explore helpers follow one pattern: a read-only helper in its own context, several searches issued together, few rounds, and only a short report or a list of file and line ranges returned to the main model. The pattern can be copied without trained weights, but I found no published test showing that fanning out untrained cheap-model helpers, or voting among them, raises recall. In the Grok Build pages I opened, the speed claims come with no published method or independent check. Published explorer scores are on issue-localisation benchmarks, so they neither prove nor rule out 85% recall on this repository's measure.

**Key findings**
- Naming, as of 2026-11-30: SpaceXSI renamed the Cursor desktop app to Grok Build desktop. The older Grok Build terminal tool is now its companion and runs Cursor's agent software (TheNextWeb, 2026-12-01). Cursor's measured search results therefore belong to the desktop line's history, not to the original terminal tool.
- Terminal Grok Build: built-in subagents are general-purpose, explore and plan. Nesting depth is one, run_in_background defaults to true, and the parent gets the child's output, usually a summary. A child inherits the parent's model unless [subagents.models] overrides it.
- The terminal sources disagree on explore's tools. The GitHub user guide says it reads, searches and runs shell commands without editing. docs.grok.com says 'Read, list, and search only (no shell, no edits)'. Check the installed version before copying either.
- Terminal concurrency: the repository configuration guide says subagent sampling_limit 'defaults to max_concurrent (32) when unset'. This caps in-flight model calls per process. It is not a recommended fan-out, and I found no measurement of how result quality changes with the number of explorers.
- Desktop Grok Build: Explore runs in its own context on an unnamed faster model, and the parent sees only its final summary. The vendor says it allows '10 parallel searches in the time a single main-agent search would take'. This is a vendor claim with no published method.
- Desktop search: the docs say Instant Grep 'outperforms ripgrep on large codebases', builds its index locally and stores no embeddings. The page gives no figures, so this is a vendor claim. Cursor's 2026-03-23 engineering post on the index reports that rg calls can exceed 15 s in large monorepos; the page text I read gave no citable speed comparison.
- Embeddings in the desktop line: Cursor reported on 2025-11-06 that semantic search added 12.5% average offline question-answering accuracy (6.5% to 23.5% by model). In the A/B test, code retention rose 0.3% overall and 2.6% in codebases of 1,000 files or more. These are vendor-measured.
- On 2026-07-22 a Cursor staff member wrote that 'Semantic/embeddings indexing is being turned down in favor of grep-based retrieval'. The same vendor therefore measured a gain and later withdrew the feature. The post gives no new measurement, so it does not show that embeddings give no gain for a Haiku scout.
- SWE-grep (Cognition, 2025-10-16, trained model): up to 8 parallel tool calls per turn and at most 4 turns (3 searching, 1 answering), using grep, glob and read. It returns files with line ranges. The vendor reports that going from 4 to 8 parallel calls cut search turns from 6 to 4 at the same performance.
- Relace Fast Agentic Search (2025-12-08, trained model): 4 to 12 calls per turn, returning JSON with an explanation and files mapped to [start, end] line ranges. The vendor reports more than 4x lower latency on its two held-out sets. It also reports that early reward gains came from parallelising 'with no accuracy gains'.
- FastContext (arXiv 2606.14066 v3, 2026-06-18): a read-only explorer with at most 8 turns, returning file paths and line ranges with notes of at most 50 words. Its reward favoured more than 3 and at most 6 parallel calls and penalised more than 6. WARNING: the author withdrew the paper on 2026-06-30 (v4), citing 'product IP issues'. Treat its figures as unreviewed and withdrawn.
- FastContext file-level F1 / precision / recall on SWE-bench Verified: untrained Qwen3-4B 62.57/66.13/61.19; trained 4B-RL 71.48/75.35/69.92; GPT-5.4 as explorer 72.34/76.55/70.69; GLM-5.1 73.88/77.96/72.29. Calculated training gain for the 4B model: recall +8.73 points (69.92 - 61.19). No Haiku row and no parallel-versus-serial ablation appeared in the parts I read.
- FastContext end to end: up to 60.3% fewer main-agent tokens (SWE-QA, same-model explorer, 418k to 166k) and up to +5.5 points resolution (SWE-bench Pro, 46.0 to 51.5). Both maxima come from using GPT-5.4 as its own explorer, not from a small model. The trained 4B-RL explorer with GPT-5.4 gave 14.3% to 49.8% fewer tokens and +0.7 to +3.0 points.
- CodeScout (arXiv 2603.17829, March 2026, open-weight, Python only): file F1 on SWE-bench Verified rose from 49.73 (Qwen3-4B-Instruct) to 68.52 after RL. The paper says extra rewards for parallel tool calling hurt performance, so it asks for parallel calls in the prompt instead. Claude Sonnet 4.5 scored 0.80 without a reminder to submit and 82.01 with it, so the finishing and output protocol can dominate a score.
- SWE-Explore (arXiv 2606.07297, June 2026), top 5 regions: general agents (Claude Code, Codex, OpenHands and others) had file hit 0.640 to 0.682, line recall 0.140 to 0.194 and precision 0.489 to 0.598. BM25 had file hit 0.079. Its degradation test says missing core evidence matters more than moderate precision loss.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Claude Code docs (opened 2026-12-26): Explore now uses the parent conversation's model (Opus, or stays on Fable, under a Fable parent), so it is no longer a cheap Haiku helper by default. The caller picks quick, medium or very thorough. Default concurrency from v2.1.349 is 64 subagents, or 32 on machines with 4 GB or less.
- Parallel-agent evidence outside code search: Anthropic (2025-06-13) reported a multi-agent system beating a single agent by 90.2% on an internal research eval, and parallel calls cutting research time by up to 90%, at about 15x chat token use. The lead and subagent models and the task differ from this build, so do not carry the figures over.
- Price confirmed on the official page, opened 2026-12-26. Haiku 5.5 up to 100,000 prompt tokens: $0.10 input, $0.125 5-minute cache write, $0.01 cache hit, $0.50 output per MTok. Above 100,000: $0.50, $0.625, $0.05, $2.50. The brief's three figures match; it omits the cache-write price. Each request is priced on its own.
- Calculated, with assumed sizes: 8 parallel Haiku calls of 10,000 input and 500 output tokens cost 80,000 x $0.10/M + 4,000 x $0.50/M = $0.008 + $0.002 = $0.010, inside 1.5 cent. Calculated from the brief's 1.3 s minimum per sequential call: 3 calls take at least 3.9 s and 4 take at least 5.2 s. At most 3 sequential model rounds can fit in 5 s.

**Recommendations**
- Take: fan out inside one step. Have the program run many grep, glob and symbol searches locally at once, instead of relying on Haiku to choose to make parallel calls. Test free on the used-up sets by counting how many of the 46 never-listed places the added searches would list.
- Test first: several Haiku calls in parallel with different search angles, merged by the program. Report recall and precision for the union and for each vote threshold, against one call with the same total token budget. No source I opened measures this, so give no expected gain as measured; label it an estimate with a drop-it number.
- Test first: Haiku searching in rounds, capped at 2 model rounds plus at most 1 selection call, with a forced final answer. The 4 to 8 rounds used by trained explorers do not fit the brief's time floor. Spend a second round only on weak first answers.
- Take: return only file and line ranges with a very short reason, and have the program check each range against the current file before showing it. This matches FastContext, Relace and SWE-grep, and meets the rule that every line shown exists now.
- Take: a strict output contract with a required finish step and a parser that handles a missing or malformed answer. CodeScout's frontier-model scores collapsed without a submission reminder.
- Avoid treating 'ask Haiku to search in parallel' as a new accuracy lever. It resembles the failed 'more instructions' attempt, and the published parallel gains are mainly latency and turn counts from trained models. A new step must differ by changing what the program executes or lists.
- Do not count on a main-model-sized benefit from Grok, FastContext or Anthropic figures. State each as vendor, withdrawn or different-task evidence.
- Do not reject local embeddings only because Cursor turned them off, and do not adopt them only because of the 12.5% figure. Judge them by a free test of whether they list any of the 46 missing places, and at what added list length.
- Copy from desktop Grok Build: a separate context, a faster model, many searches and a final report only. Do not copy a Cursor-style Instant Grep index as a recall step. An exact or regex index mainly changes speed (inference), and the speed claim is the vendor's own.
- In the spec, date every Grok Build statement and say which product it means (terminal TUI or desktop, formerly Cursor), because the names changed on 2026-11-30.
- Keep every Haiku request under 100,000 prompt tokens, since rates are five times higher above it. Include cache-write cost in the cost table, and measure real token counts rather than reusing estimates from older tokenizers.

*As of: 2026-12-26 (all pages opened on this date; the newest product change relied on is the 2026-11-30 Grok Build rename)*

**Sources**
- [Grok Build desktop docs: Search](https://docs.grok.com/build/agents-window/agent/tools/search) (official-docs) -- "Grok Build ships with Instant Grep, a custom search engine that outperforms ripgrep on large codebases."
- [Grok Build desktop docs: Subagents](https://docs.grok.com/build/agents-window/subagents) (official-docs) -- "10 parallel searches in the time a single main-agent search would take."
- [Grok Build terminal docs: Subagents](https://docs.grok.com/build/features/subagents) (official-docs) -- "Read, list, and search only (no shell, no edits)."
- [xai-org/grok-build user guide: 16-subagents.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md) (repo) -- "Research agent. Searches, reads, greps, and runs shell commands, but does not edit files."
- [xai-org/grok-build user guide: 05-configuration.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md) (repo) -- "concurrent in-flight subagent sampling calls per process; defaults to max_concurrent (32) when unset"
- [Grok Build CLI launch post (2026-05-25)](https://grok.com/news/grok-build-cli) (official-docs) -- "For larger tasks, Grok Build delegates work to specialized subagents that run in parallel."
- [TheNextWeb: SpaceX renames Cursor as Grok Build (2026-12-01)](https://thenextweb.com/news/grok-build-cursor-rename-spacexsi-agents-window) (article) -- "The Cursor desktop app is now the Grok Build desktop app."
- [Cursor forum: removal of codebase indexing settings (staff reply, 2026-07-22)](https://forum.cursor.com/t/what-do-you-think-about-cursor-removing-the-codebase-indexing-settings/165899/10) (forum) -- "Semantic/embeddings indexing is being turned down in favor of grep-based retrieval."
- [Cursor: Improving agent with semantic search (2025-11-06)](https://cursor.com/blog/semsearch) (article) -- "This effect increases to 2.6% on large codebases with 1,000 files or more."
- [Cursor: Fast regex search (2026-03-23)](https://cursor.com/blog/fast-regex-search) (article) -- "rg invocations that take more than 15 seconds"
- [Cognition: Introducing SWE-grep and SWE-grep-mini (2025-10-16)](https://cognition.com/blog/swe-grep) (article) -- "we could reduce the number of turns spent searching from 6 to 4 while retaining the same performance"
- [Devin/Windsurf docs: Fast Context](https://docs.devin.ai/desktop/context-awareness/fast-context) (official-docs) -- "up to 20x faster than traditional agentic search"
- [Relace: Fast Agentic Search (2025-12-08)](https://relace.ai/blog/fast-agentic-search) (article) -- "initial reward gains were delivered almost entirely by leaning into parallelization of the tool calls with no accuracy gains."
- [FastContext arXiv abstract page (withdrawn in v4)](https://arxiv.org/abs/2606.14066) (paper) -- "involves some product IP issues and needs to be withdrawn and re-approved"
- [FastContext v3 full text](https://arxiv.org/html/2606.14066v3) (paper) -- "The RL gains mainly come from higher recall with similar precision."
- [SWE-Explore: Benchmarking How Coding Agents Explore Repositories](https://arxiv.org/html/2606.07297v1) (paper) -- "missing core evidence matters more than moderate precision loss"
- [CodeScout: An Effective Recipe for Reinforcement Learning of Code Search Agents](https://arxiv.org/html/2603.17829v1) (paper) -- "File-level F1 on SWE-Bench Verified: Qwen3-4B-Instruct 49.73; CodeScout-4B 68.52"
- [OpenCode agent definitions (packages/core/src/plugin/agent.ts)](https://github.com/anomalyco/opencode/blob/dev/packages/core/src/plugin/agent.ts) (repo) -- "EXCLUSIVELY to search and analyze."
- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Claude Code limits how many subagents Claude can run at once in a session."
- [Anthropic: How we built our multi-agent research system (2025-06-13)](https://www.anthropic.com/engineering/multi-agent-research-system) (article) -- "cut research time by up to 90% for complex queries"
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 (for prompts up to 100,000 tokens) | $0.10 / MTok ... $0.01 / MTok | $0.50 / MTok"


### Open-weight models trained to search code
*Which open-weight models are trained for code search, what tools, turn limits and output format surround them, what recall and precision do they report, and how much comes from the surroundings rather than the weights?*

The open-weight code search models I could verify are CodeScout (1.7B/4B/14B), LocAgent's fine-tuned Qwen2.5-Coder (7B/32B) and mirrored copies of Microsoft's withdrawn FastContext; Chroma's Context-1 is open but reports no code search results, and CodeGrep's release is only promised. In the SWE-bench file-level tables I read, none reaches 85% recall with 65% precision, and those benchmarks do not measure hfy's 'right places', so they cannot show the goal is reachable. Both the surroundings and the weights matter: for one 4B base model, a better harness adds about 12.8 file-F1 points and training about 8.9 more (calculated, partly across papers). For this build, copy the loop design (few turns, parallel read-only tools, forced path-and-line-range answer), not the weights, and do not expect the training recipes to favor recall, since SWE-grep, WarpGrep and CodeGrep deliberately favor precision.

**Key findings**
- CodeScout (arXiv 2603.17829, 18 Mar 2026; 4B card is Apache-2.0). Tools: a bash terminal plus a LocalizationFinish tool that returns files, modules and functions. Up to 5 parallel bash calls per turn. Prompted limit of 6 turns for the 4B model, 4 for the 14B and 1.7B. SWE-Bench Verified file F1/precision/recall: 4B 68.52/71.53/67.74; 14B 68.57/71.00/68.69; 1.7B 55.46/58.40/54.27. Function F1 is only 36.78 (4B) and 40.32 (14B).
- CodeScout, same scaffold, base vs trained (calculated). 4B: F1 49.73 to 68.52 (+18.8), recall 53.34 to 67.74 (+14.4), precision 49.69 to 71.53 (+21.8). 14B: precision 36.49 to 71.00 (+34.5) while recall fell from 71.20 to 68.69 (-2.5). So training is not a reliable source of extra recall. Untrained Qwen3-32B reached 73.63 recall at 59.87 precision.
- A submission reminder alone changes results drastically in CodeScout's scaffold. File F1 on SWE-Bench Verified without and with it: Claude Sonnet 4.5 0.80 to 82.01, GPT-5 3.20 to 78.18. Without it the models often used up all steps and submitted nothing. With it, both strong models in a plain terminal beat the trained 4B and 14B.
- FastContext (arXiv 2606.14066 v3). Tools: Read, Glob, Grep (ripgrep), read-only. Up to 8 model turns in RL rollouts, with a forced answer on the last. RL gives a small bonus for 3-6 parallel calls and penalizes more than 6. Output is a <final_answer> block of paths and line ranges. 4B-SFT/RL file F1 70.55/71.48; 30B-SFT 73.71. The SFT data is 2,954 examples generated by Sonnet 4.6.
- FastContext harness vs weights, 4B, file F1/recall/precision. Untrained Qwen3-4B in the FastContext harness: 62.57/61.19/66.13. FC-4B-RL: 71.48/69.92/75.35. Training therefore adds +8.9/+8.7/+9.2 (calculated). The same base in OpenHands-Bash scores 49.73/53.34/49.69, so the harness adds +12.8/+7.9/+16.4, about 59% of the 21.75-point total F1 gain (calculated). That baseline row matches CodeScout's table, so this split compares across setups and is indicative only.
- In the FastContext harness, frontier models without search-specific training score file F1 72.34 (GPT-5.4), 73.88 (GLM-5.1) and 71.34 (Kimi-K2.6), about the same as the trained 4B (71.48).
- FastContext status: arXiv v4 (30 Jun 2026) withdraws the paper, citing 'product IP issues', and github.com/microsoft/fastcontext returned 404 when I tried it. A fork says the weights were MIT and that mirrors cannot be checked against the originals. One mirror of the 4B-RL Q4_K_M GGUF is 2.5 GB, labelled MIT.
- LocAgent releases Qwen2.5-Coder-7B-CL and 32B-CL weights (model licence not stated on the repo page). SWE-Bench-Lite file Acc@5: 88.32 (7B) and 92.70 (32B) vs 94.16 for Claude-3.5 in the same system. Acc@k is not precision. Tool ablation with the 7B: removing the entity search tool drops file Acc@5 from 88.32 to 68.98; removing the BM25 index drops it to 75.18; removing graph traversal only drops it to 86.13.
- Small Agents with Semantic Search (arXiv 2610.05099, 4 Oct 2026; Qwen3-1.7B). Tools: ColGREP semantic search or grep, a read-only shell and finish. Up to 10 turns, 5 parallel calls. Untrained, semantic search beats grep on file F1 by 34.51 vs 18.75; after RL the gap is only 67.29 vs 63.75. The trained semantic version has recall 72.67 and precision 64.77. I found no weight release on the pages read.
- Context-1 (26 Mar 2026; 20B on gpt-oss-20b, Apache 2.0). Tools: hybrid search, grep, read, prune. Token-budgeted context; output is a ranked document list with justifications. In the same harness, base vs trained: output recall 0.361 to 0.641, but recall of material seen along the way only 0.640 to 0.739. Most of the gain is in keeping what was already found. These are not code search results.
- CodeGrep (arXiv 2608.05886; Qwen3-14B). grep, glob, read; 4 turns (3 search + 1 answer); up to 8 parallel calls; output truncated to 4096 characters, 50 grep matches and 200 read lines; JSON files and line ranges. On its internal set, the best version by F0.5 has precision 0.677 and recall 0.435, against BM25 at 0.375 and 0.386. The paper says it 'will release' the model; no link is given.
- Hosted comparators, useful for harness design only, with no weights offered on the pages read [uncertain]. SWE-grep (16 Oct 2025): 4 turns, 8 parallel calls, F0.5 reward, file and line-range output. WarpGrep: 4 turns, 8 parallel calls. Relace Search: about 4-5 turns, 4-12 parallel calls, view, list, grep and bash tools, grep capped at 50 matches, paths with line ranges.
- Vendor claim, not independently confirmed (Morph, dated 8 Jan 2026): F1 0.73 for WarpGrep in 3.8 steps, 0.72 for SWE-grep and 0.72 for 'Claude Haiku', which took 12.4 steps. The Haiku version, benchmark and task count are not stated.
- Line-level results are much weaker or very uneven. In SWE-Explore (arXiv 2606.07297, all agents on GPT-5.4, 5 regions each), most agent harnesses have line recall 0.14-0.19 with precision 0.49-0.64. CoSIL is the exception at recall 0.788 and precision 0.581, so harness design can matter greatly with the model held fixed.
- ContextBench (arXiv 2602.05892) finds that sophisticated scaffolding does not necessarily improve context retrieval. With GPT-5, the plain mini-SWE-agent had file recall 0.682 and precision 0.709; other scaffolds reached recall up to 0.733 at lower precision [uncertain: the extracted table's column alignment may be off].
- Time (calculated from the brief's figure): 4 sequential model calls x at least 1.3 s = at least 5.2 s, over the 5 s limit. The 4-turn loops therefore cannot be copied as they are; at most 3 sequential calls (at least 3.9 s) fit, leaving 1.1 s or less for everything else. None of the pages I read gives an absolute per-question latency for these open models on a laptop.

**Recommendations**
- Copy this loop for Haiku: at most 2-3 sequential turns; many parallel read-only searches per turn (up to 8, as SWE-grep and CodeGrep do); hard caps on tool output; and a last turn that must return paths and line ranges through a structured answer.
- Enforce the final answer in code, so a run can never end with nothing submitted. Test first, free: count stored runs that ended without a valid or complete answer. Drop as a separate step if under 2% (estimate threshold).
- Do not copy the precision-first F0.5 behaviour into candidate collection. Collect for recall first, then filter in a separate pick stage. Measure 'seen', 'listed' and 'returned' separately: Context-1's base-vs-trained gap shows picking can lose far more than searching.
- Treat tool quality as a main lever. Test a cheap code-made keyword/BM25 and symbol index, with no model, on the used-up find-new sets for how many of the 46 never-listed places it surfaces. This needs no weights and no paid call. Drop if it adds fewer than 5 places at the same list size (estimate threshold).
- Do not ship a local search model as a default or as the scout. The 4B mirror alone is 2.5 GB, the brief fixes the scout as Haiku, and laptop latency is unreported. At most, note it as an optional later experiment with the size stated.
- Do not depend on FastContext: the paper is withdrawn over product IP issues, the official repo is gone and mirrors are unverifiable.
- Do not send code to SWE-grep, WarpGrep or Relace endpoints. That breaks the rule that private code goes only to the AI service the user switched on.
- Do not cite SWE-bench file F1 or Acc@k as evidence that 85% recall at 65% precision is reachable. They score locations tied to issue fixes, not hfy's places, and function- and line-level scores are far lower. State the verdict from hfy's own figures and new questions.
- When estimating gains from 'the surroundings', use a range and label it an estimate. The published harness effects (about 13 F1 points for a 4B model) are smaller than the roughly 20-point 95% range of a 40-question test, so compare paired on the same questions with more of them.

*As of: 2026-12-26 (pages opened that day; newest paper used is dated 4 Oct 2026)*

**Sources**
- [CodeScout: An Effective Recipe for Reinforcement Learning of Code Search Agents (HTML, v1)](https://arxiv.org/html/2603.17829v1) (paper) -- "GPT-5 and Claude Sonnet 4.5 frequently exhaust all steps without submitting predictions, yielding a score of 0."
- [CodeScout abstract page](https://arxiv.org/abs/2603.17829) (paper) -- "submitted Wed, 18 Mar 2026"
- [OpenHands/CodeScout-4B model card](https://huggingface.co/OpenHands/CodeScout-4B) (repo) -- "requires the OpenHands-Bash scaffold for optimal performance"
- [FastContext: Training Efficient Repository Explorer for Coding Agents (HTML, v3)](https://arxiv.org/html/2606.14066v3) (paper) -- "Table 2 rows: FastContext Qwen3-4B 62.57 / 66.13 / 61.19; FC-4B-RL 71.48 / 75.35 / 69.92 (file F1 / P / R)"
- [FastContext arXiv record (withdrawn)](https://arxiv.org/abs/2606.14066) (paper) -- "involves some product IP issues and needs to be withdrawn and re-approved"
- [fenril058/fastcontext (fork preserving the removed repository)](https://github.com/fenril058/fastcontext) (repo) -- "Maximum exploration turns before forcing a final answer"
- [mitkox/FastContext-1.0-4B-RL-Q4_K_M-GGUF files](https://huggingface.co/mitkox/FastContext-1.0-4B-RL-Q4_K_M-GGUF/tree/main) (repo) -- "fastcontext-1.0-4b-rl-q4_k_m.gguf: 2.5 GB"
- [CodeGrep: An RL-Trained Retrieval Agent for LLM Coding Agents](https://arxiv.org/html/2608.05886v1) (paper) -- "a false positive (an irrelevant file injected into the downstream agent) is more costly than a false negative"
- [LocAgent: Graph-Guided LLM Agents for Code Localization (v2)](https://arxiv.org/html/2503.09089v2) (paper) -- "w/o SearchEntity: 68.98 File Acc@5 vs 88.32 Full"
- [gersteinlab/LocAgent repository](https://github.com/gersteinlab/LocAgent) (repo) -- "Links to czlll/Qwen2.5-Coder-7B-CL and czlll/Qwen2.5-Coder-32B-CL"
- [Small Agents with Semantic Search: Efficient Multilingual Code Localization](https://arxiv.org/html/2610.05099) (paper) -- "training "substantially narrows the interface gap""
- [Chroma Context-1 research report](https://www.trychroma.com/research/context-1) (article) -- "gpt-oss-20b (base): output recall 0.361; Context-1: 0.641"
- [Cognition: Introducing SWE-grep and SWE-grep-mini](https://cognition.com/blog/swe-grep) (article) -- "in a maximum of 4 turns (3 turns of exploration and 1 turn for the answer)"
- [Morph: WarpGrep RL retrieval blog](https://www.morphllm.com/blog/fast-context-rl-retrieval.md) (article) -- "WarpGrep lands 0.73 F1 in 3.8 steps"
- [Relace Fast Agentic Search agent documentation](https://docs.relace.ai/docs/fast-agentic-search/agent) (official-docs) -- "aim to call 4-12 tools in parallel"
- [SWE-Explore: Benchmarking How Coding Agents Explore Repositories](https://arxiv.org/html/2606.07297) (paper) -- "all agentic explorers are driven by GPT-5.4 as the underlying model"
- [ContextBench: A Benchmark for Context Retrieval in Coding Agents (v3)](https://arxiv.org/html/2602.05892v3) (paper) -- "Sophisticated agent scaffolding does not necessarily improve context retrieval performance"


### Measured results on finding the right code places
*What recall and precision do published methods reach at file, function and line level on unseen projects, and what does this say about whether 85% at 65% is possible with a small model?*

No published result I opened shows 85% recall with 65% precision at function or line level. It has been passed at file level: an untrained Claude Haiku 4.5 with parallel tool search reached 94.5% recall and 73.5% precision on SWE-bench Verified, but took 36.2 s and 6.24 turns per task, far over the 5 s limit. At function level, the rows I saw stay near or below 73% recall, with precision far below 65% at the high-recall end, so the full goal is unproven and looks unlikely if a 'place' means a function or line range. These are issue-to-patch benchmarks, not natural-language questions on 50 to 10,000 file projects, so they neither prove the goal impossible nor predict hfy's own figures.

**Key findings**
- Calculated: 85% recall with 65% precision equals F1 = 2 x 0.85 x 0.65 / (0.85 + 0.65) = 0.737. This compares only roughly with the paper F1 values below, which may be averaged per task and use different units.
- File level, Haiku 4.5 on SWE-bench Verified (FuseSearch, arXiv 2601.19568v2; 386 of 500 tasks, patches adding new files or functions excluded). Parallel tool search, no trained weights: P 73.54, R 94.50, F1 82.71, 6.24 turns, 36.2 s, 110k tokens. A two-turn Agentless run: P 38.82, R 91.71, 7.32 s.
- Function level, same table. Haiku 4.5 parallel: P 48.58, R 70.61, F1 57.56. Best F1 is a trained Qwen3-30B: P 66.58, R 52.35, F1 58.62. Kimi-K2 with LocAgent: P 33.10, R 73.33.
- FastContext (arXiv 2606.14066v2, SWE-bench Verified). Its trained 4B explorer has file P 75.35 / R 69.92 and function P 32.79 / R 68.05. With GPT-5.4 as explorer, function P is 29.15 and R 70.81. It reports no line-level figures in the table I read, and its file recall differs widely from FuseSearch's, so protocols are not interchangeable.
- ContextBench (arXiv 2602.05892v3; 8 languages, human-annotated gold, Lite split): four frontier LLMs have line recall 0.313 to 0.606, line precision 0.301 to 0.529 and line F1 0.311 to 0.344. File recall is 0.587 to 0.720 and file precision 0.665 to 0.752. The column order was reconstructed from text extraction [uncertain].
- SWE-Explore (arXiv 2606.07297; 848 issues, 10 languages, 5 regions returned): general agents such as Claude Code and Codex have line precision about 0.49 to 0.60 and line recall 0.14 to 0.19. The CoSIL row reads P 0.581, R 0.788, F1 0.602, which is far above the rest and not the harmonic mean of its own P and R (about 0.669); do not rely on it [uncertain]. Gold is the lines read by at least two successful agent runs, then refined and audited.
- Haiku 5.5 on repositories created after 1 July 2026 (CodeNib, arXiv 2607.25431v3, 21 Dec 2026): agent search finds 71.3% of changed files in its first five, against 62.2% for one model call on every issue. Claude Code with Haiku 5.5 averages 68.5% on 530 issues, and adding a fused file list changed that by +0.8 points [-1.3, 2.9].
- Trained rerankers give high recall on a top-k list, not high precision. SweRankLLM-Large (arXiv 2505.07849) on SWE-Bench-Lite has file Acc@5 95.99 and function Acc@10 88.69; on LocBench, function Acc@10 is 71.25. Acc@k counts a task only if all gold locations are in the top k. Estimate: with about 1 to 2 gold functions per issue, showing all 10 would give precision near 10 to 20%.
- First-stage retrieval on repository tasks is weak for embeddings alone. CORE-Bench (arXiv 2606.11864) reports issue-to-edit Recall@100 of 32.9 for CodeRankEmbed (137M), 45.5 for Qwen3-Embedding-0.6B and 52.1 for SweRankEmbed-Large (7B).
- Lexical list length, small sample (19 Ansible tasks, arXiv 2606.11976v1): BM25 at K=30 has recall 0.65 and precision 0.072.
- Harder mixed code and non-code locations (MULocBench, arXiv 2509.25242v1): on the Python subset, the best method (LocAgent with Claude 3.5) has file P 49.6 / R 30.9 and function P 29.5 / R 13.5. The paper omits line level as unstable.
- Calculated latency check: 6.24 turns x 1.3 s (the brief's floor per sequential call) = 8.1 s, over 5 s, if each turn is one sequential model call. Estimated input cost of 110k tokens at the brief's $0.10 per million is about $0.011, excluding output. The token count comes from Haiku 4.5, and I did not check the Haiku 5.5 price [uncertain].
- I found no published measurement of this build's exact case (natural-language questions, unseen projects, place-level recall and precision, under 5 s), and no line-level human agreement figure that would set a label-noise ceiling. This is a limit of my search, not proof that none exists.

**Recommendations**
- State the verdict on the full goal as 'unproven', leaning no. Say that published file-level results pass 85/65 only with multi-turn search at about 36 s, and that no function or line result I found passes it. Do not call it proven impossible.
- Define 'place' and 'useful' before comparing with any paper. State whether a hit is a file, a function or an overlapping line range, and whether useful means exact gold or acceptable evidence. Report file-level and place-level figures separately.
- Do not copy published figures into expected gains. They come from other tasks (issue fixing, mostly Python in several sets), other units and other models. Use them only as outside bounds, labelled as such.
- Treat one-call-over-a-list and multi-turn search as separate options with a measured gap. CodeNib found 62.2% against 71.3% file recall with Haiku 5.5. Any Haiku-in-rounds step must pass the 5 s limit first, using parallel tool calls within at most two or three sequential rounds (estimate from the 1.3 s floor and the 5 s limit).
- Test parallel tool calls as a no-weights idea (Haiku 4.5 file F1 82.71 parallel against 72.48 sequential, 36.2 s against 90.3 s). Drop it if wall time per question exceeds 5 s, whatever the recall.
- Do not expect a longer candidate list or an embedding stage alone to reach 85/65. BM25 precision falls to 0.072 at K=30 in one small study, and embedding Recall@100 stays near 52% or lower in CORE-Bench. Measure the list ceiling on stored material before paying for a picker.
- Plan the final test to report recall, precision, cost and time together. A recall-only gain can come with a large precision loss, as the function-level rows show.

*As of: 2026-12-26*

**Sources**
- [Learning Adaptive Parallel Execution for Efficient Code Localization (FuseSearch), v2](https://arxiv.org/html/2601.19568v2) (paper) -- "Haiku 4.5 | FuseSearch | Par | 73.54 | 94.50 | 82.71 | 6.24 | 36.2"
- [FastContext: Training Efficient Repository Explorer for Coding Agents](https://arxiv.org/html/2606.14066v2) (paper) -- "FC-4B-RL | 71.48 | 75.35 | 69.92 | 56.26 | 53.80 | 70.49 | 38.45 | 32.79 | 68.05"
- [ContextBench: A Benchmark for Context Retrieval in Coding Agents](https://arxiv.org/html/2602.05892v3) (paper) -- "Claude Sonnet 4.5 | 0.720 | 0.665 | 0.624 | 0.631 | 0.449 | 0.420 | 0.588 | 0.374 | 0.344 | 0.530"
- [SWE-Explore: Benchmarking How Coding Agents Explore Repositories](https://arxiv.org/html/2606.07297v1) (paper) -- "Core regions are the line-level intersection of regions read across at least two successful trajectories (paraphrase); Claude Code row: Prec 0.598, Rec 0.154"
- [CodeNib: An Incremental Multi-View Code Index for Efficient Coding Agents](https://arxiv.org/html/2607.25431) (paper) -- "Haiku 5.5 with rule and hint finds 70.4% of the changed files and Sonnet 5.5 alone 65.4%"
- [CodeNib abstract page (version dates)](https://arxiv.org/abs/2607.25431) (paper) -- "v3: 21 December 2026"
- [SweRank: Software Issue Localization with Code Ranking](https://arxiv.org/html/2505.07849) (paper) -- "SweRankLLM-Large (reranker): File Acc@5 95.99, Function Acc@10 88.69 (SWE-Bench-Lite)"
- [LocAgent: Graph-Guided LLM Agents for Code Localization](https://arxiv.org/html/2503.09089v2) (paper) -- "consider a localization attempt successful only if all relevant locations are found within the top-k"
- [CORE-Bench: A Comprehensive Benchmark for Code Retrieval in the Era of Agentic Coding](https://arxiv.org/html/2606.11864) (paper) -- "SweRankEmbed-Large | 7B | 22.4 / 52.1 | 34.4 / 42.4 (NDCG@10 / Recall@100)"
- [Exploration Structure in LLM Agents for Multi-File Change Localization](https://arxiv.org/html/2606.11976v1) (paper) -- "BM25 at K=30 reaches recall 0.65 with precision 0.072"
- [A Benchmark for Localizing Code and Non-Code Issues in Software Projects (MULocBench)](https://arxiv.org/html/2509.25242v1) (paper) -- "we exclude the line-level comparison due to its instability and limited practical value."


### Summaries and guessed questions written in advance
*How much do file summaries, contextual descriptions or questions generated for each piece raise recall for code when the words differ, what do they cost per project, and how are they kept fresh?*

Test this first; do not take it yet. No source I opened measures what LLM summaries or guessed questions add to keyword-only (BM25) search over a whole code project when the words differ; the nearest results (about +5 points with embeddings, +9 to +15 points at rank 1 on toy function sets with names masked) do not transfer directly. Building it is cheap with Haiku 5.5 (estimate: about $0.02 for 50 files and $4.25 for 10,000 files, one short summary per file). It cannot reach 85% through newly listed places alone: calculated from the brief's figures, listing all 46 never-listed places at the 55% pick rate gives 82.4%.

**Key findings**
- CALCULATED from the brief: total places = 64/(1-0.709) ≈ 220, of which 156 are found. 46 never listed = 20.9%, so the ceiling with today's list is 174/220 = 79.1%. 85% needs 187, which is 31 more.
- CALCULATED: if all 46 never-listed places entered the list and 55% of them were picked, found = 156+25 = 181/220 = 82.4%. At 91% it would be 198/220 = 90.0%. This assumes picks on already-listed places do not change.
- Anthropic, 19 Sep 2024 (slightly older than the range; vendor's own evaluation across codebases, fiction and papers): top-20 retrieval failure fell from 5.7% to 3.7% with contextual embeddings and to 2.9% when contextual BM25 was added. Generic document summaries added to chunks gave "very limited gains", and summary-based indexing performed poorly.
- Anthropic cookbook, code only (9 codebases, 248 queries, 737 chunks; page opened 2026-12-26): Pass@10 rose from 87.15% to 92.34% and Pass@20 from 90.06% to 94.29% with contextual embeddings. It reports no BM25-only gain, and the queries are not selected for differing words.
- Caumartin et al., arXiv 2607.11046 (Jul 2026), BM25 Hit@5, file level. Long Code Arena: paths 0.453, role summaries 0.573, technical summaries 0.613, raw code 0.627. SWE-bench Verified: paths 0.284, role summaries 0.440, technical summaries 0.378, raw code 0.676. With BM25, summaries alone lose to raw code.
- Same paper: synthetic bug reports (5 per file, the nearest thing to guessed questions), used as the file's representation, were worst with BM25: 0.233 and 0.094. Rank fusion of raw code with other representations helped BM25 in some combinations (up to +38.0% on one set and +21.4% on the other). Generating all summary types with GPT-OSS 20B cost about $1.82 and $1.47 per repository.
- SACL, arXiv 2506.20081 (Jun 2025), dense retriever only, descriptions from Llama-3.1-8B. With all names normalised, Recall@1 rose from 18.9 to 31.7 (HumanEval) and 9.0 to 18.4 (MBPP). With only docstrings removed, the gain was 0.0 and +7.8. BM25 was not tested, and these are small function-level sets.
- ReCo, arXiv 2401.04514 (Jan 2024, revised Jun 2024; older than the range): rewriting codebase code with an LLM before search improved sparse retrieval accuracy by "up to 35.7%". This is a best case across settings, not an average.
- Code Comprehensor, arXiv 2610.30016 (Oct 2026): 3 LLM questions per method. Text-to-code Top-1 on OpenCV synthetic queries went from 66.05% to 80.64%, but parent/sibling context was added in the same step, so the authors cannot attribute the gain. Queries were LLM-generated. Its documentation build for about 1.2M lines cost about $3,200 and 48 hours with Sonnet 4.5.
- Meta-RAG, arXiv 2508.02611 (Aug 2025): GPT-4o summaries cut code tokens by 79.8% on average, and git-diff re-summarising saved 57.9% of tokens. Its 84.67% file-level localisation has no with/without-summaries comparison, so it does not show what summaries add.
- Text retrieval, not code: HyPE (arXiv 2607.29402) reports mean claim recall 71.5 against 53.6 for plain RAG, but recall fell on MS MARCO (80.6 to 77.3 at k=5). Doc2Query-- (arXiv 2301.03266, older) found that filtering hallucinated generated queries improved effectiveness by up to 16% and cut index size by 33%.
- Query-side rival: arXiv 2611.20455 (Nov 2026) had a 122B open model write likely identifiers and file hints for each query. Whole-file BM25 gained 0.11-0.19 nDCG@10. Prose search phrases did not close the gap. It did not test adding generated text to the index.
- Official Haiku 5.5 prices, opened 2026-12-26, per million tokens for prompts up to 100,000: input $0.10, output $0.50, cache read $0.01, 5-minute cache write $0.125, 1-hour write $0.20; batch $0.05/$0.25. Above 100,000 tokens all are 5 times higher. This confirms the brief's three prices; the cache-write price must be added. Minimum cacheable prompt is 512 tokens.
- ESTIMATE, one summary per file (3,500 input tokens including instructions, 150 output): $0.000425 per file, so $0.021 for 50 files and $4.25 for 10,000 ($2.13 by batch). Refreshing 20 edited files costs $0.0085.
- ESTIMATE, per-piece context (3,000-token file cached, 6 pieces of 500 tokens, 100 instruction and 100 output tokens each): about $0.0012 per file, so $0.059 for 50 files and $11.85 for 10,000. Refreshing 20 edited files costs about $0.024.
- CALCULATED: Anthropic's $1.02 per million document tokens used an older model. With the same shape (8k-token documents, 800-token chunks, 50 instruction and 100 output tokens) at Haiku 5.5 prices it is about $0.38.
- ESTIMATE of build time: the cookbook processed 737 chunks in 5 min 32 s on 5 threads (2.22/s) [uncertain: which Haiku model produced that timing]. At that rate 10,000 files take about 75 minutes per file summary, or 7.5 hours for 60,000 pieces. Real rate limits may differ.
- CALCULATED: a summary map pasted into the prompt does not fit the limits at 10,000 files. At an ESTIMATE of 50 tokens per file it is 500,000 tokens: $0.25 input in one request, or $0.05 uncached even if split into requests under 100,000 tokens. At 50 tokens per file, $0.01 of input covers only 2,000 files.
- Freshness practice: Cursor (vendor description, 27 Jan 2026) finds changed files with a hash tree, caches embeddings by chunk content and deletes entries for files that are gone. arXiv 2607.11046 assumes only changed files are re-summarised but did not evaluate updates.

**Recommendations**
- Verdict for 'file maps or summaries': test first, as an extra search field on this machine. Reject a whole-project map in the prompt for large projects (see the cost calculation).
- Verdict for 'questions guessed in advance': test first, only as a few short plain-words phrases per symbol inside the same per-file call. Reject a separate large question set as the first version: it was weakest when it replaced the file, and generated queries can hallucinate.
- Start with one Haiku call per file, not per piece: one line on the file's job, then per function or class a short plain-words description with synonyms, keyed by symbol name. It is about a third of the per-piece cost (estimate). Try per-piece only if the per-file test passes.
- Add the text to the raw-code index as a separate field or a second ranking joined by rank fusion. Never replace raw code with it.
- Free gate before any spend, on labels/find-new, find-new-2, find-new-3 and find-new-4 (used-up sets): count how many of the 46 never-listed places sit in files whose code shares few or no content words with the question. Drop the step if fewer than 10 do (threshold is an estimate: 10 places are 4.5 points of 220).
- Paid test after the gate: summarise every file in the test projects, never only the files holding right answers. Hold the list length fixed and compare with today's list. Estimated price is $0.43 per 1,000 files; set a stop amount of $2.
- Drop-it number (estimate): drop if the net gain is fewer than 10 newly listed places, counting those pushed off. At a 55% pick rate, 10 new places give 5.5 found, about +2.5 points. Also drop if precision falls below the baseline's. Treat any pass as a lead only, to be confirmed on new questions by another author.
- State the expected gain as an estimate of 0 to 12 extra points of places listed (hard ceiling 20.9), so roughly 0 to 7 points found at 55% picks. The reason for the wide range is that no comparable BM25 measurement exists.
- Run it against a query-side rival in the same test: ask Haiku for likely identifiers and file names in an existing call. That needs no prepared index or refresh. A new sequential call would cost at least 1.3 s (the repository's figure).
- Freshness: key each entry by a hash of the file's content (and of prompt and model version). On every search, check the hashes, ignore entries that do not match, and fall back to raw-code search for changed files until refreshed. Delete entries for removed or renamed files.
- No line in the output may come from a summary. Summaries only choose candidates; names, line numbers and text are read from the current file at question time, so a deleted line cannot be shown.
- Privacy: build only from the file list that passes today's secret and ignore filters, and re-apply them at every refresh so newly ignored files are purged. Send only to the AI service the user switched on, keep the store local and out of git, and treat it as private code.
- Make preparation opt-in or lazy and show its price first. Keep search working without it. The Batch API halves the price but is asynchronous, so use it only for background builds.
- In the spec, report one-time and refresh cost separately from the 1.5 cent per-question limit, and also amortised over an ESTIMATED number of questions. Do not put Anthropic's 35%/49% or Cursor's figures in as expected gains for this design.

*As of: 2026-12-26 (date pages were opened); Haiku 5.5 prices as shown on the official page that day*

**Sources**
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 (for prompts up to 100,000 tokens) | $0.10 / MTok | $0.125 / MTok | $0.20 / MTok | $0.01 / MTok | $0.50 / MTok"
- [Prompt caching (Claude docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Claude Haiku 5.5 minimum cacheable prompt length: 512 tokens; default cache lifetime 5 minutes"
- [Introducing Contextual Retrieval (Anthropic, 19 Sep 2024)](https://www.anthropic.com/news/contextual-retrieval) (article) -- "Adding generic document summaries to chunks produced "very limited gains""
- [Contextual embeddings guide (Claude cookbook)](https://platform.claude.com/cookbook/capabilities-contextual-embeddings-guide) (official-docs) -- "Baseline RAG 87.15% Pass@10; + Contextual Embeddings 92.34%"
- [Retrieval-Oriented Code Representations in Agentic Bug Localization](https://arxiv.org/html/2607.11046) (paper) -- "BM25 Hit@5, SWE: STRUCT 0.284, ROLESUM 0.440, BUGSUM 0.094, TECSUM 0.378, RAW 0.676"
- [SACL: Understanding and Combating Textual Bias in Code Retrieval with Semantic-Augmented Reranking and Localization](https://arxiv.org/html/2506.20081) (paper) -- "All normalized: Recall@1 18.9 → 31.7 (HumanEval), 9.0 → 18.4 (MBPP)"
- [Rewriting the Code: A Simple Method for Large Language Model Augmented Code Search](https://arxiv.org/abs/2401.04514) (paper) -- "improves retrieval accuracy by "up to 35.7%" in sparse retrieval"
- [Code Comprehensor: Hierarchical Documentation and Cross-Modal Retrieval for Large Repositories](https://arxiv.org/html/2610.30016v1) (paper) -- ""cannot definitively attribute improvements" to either parent/sibling context or synthetic QA"
- [Meta-RAG on Large Codebases Using Code Summarization](https://arxiv.org/html/2508.02611v1) (paper) -- "An average reduction of 79.8%; file-level accuracy 84.67%"
- [Embeddings vs. Grep: Rethinking the Dense Advantage in Code Search](https://arxiv.org/html/2611.20455v1) (paper) -- "Whole-file BM25 gains 0.11–0.19 nDCG@10; generated text "never enters the corpus or the qrels""
- [Bridging the Question-Answer Gap in RAG: Hypothetical Prompt Embeddings](https://arxiv.org/html/2607.29402) (paper) -- "HyPE vs. Naive RAG claim recall 71.5 vs. 53.6; MS MARCO recall 80.6 → 77.3"
- [Doc2Query--: When Less is More](https://arxiv.org/abs/2301.03266) (paper) -- "improves effectiveness by up to 16% while cutting index size by 33%"
- [Securely indexing large codebases (Cursor, 27 Jan 2026)](https://cursor.com/blog/secure-codebase-indexing) (article) -- "Embeddings are cached by chunk content; files missing on the client are deleted from the server"


### Small embedding and reranking models on a laptop with Node
*Which open code embedding and reranking models run on Windows, macOS and Linux from Node without a graphics card, with what download size, licence, indexing time for 10,000 files, time per question and measured gain over word search?*

A static code model is the only option found that is light enough to test first: blink-code-16M-int8 (MIT, 17.7 MB repo) is a table lookup that needs no onnxruntime, although I found no ready-made Node loader verified for it. Its self-reported gain over BM25 on snippet benchmarks is about 4.5 to 5 nDCG@10 points, and on the Semble vendor's repository benchmark it adds only 0.006 over lexical search plus ranking rules. Transformer embedders (139 to 175 MB quantised) scored much higher than plain BM25 in one code-localisation study (function Acc@10 +15 to +22 points), but need a runtime of hundreds of MB and roughly 45 minutes to several hours [uncertain] to index 10,000 files on CPU. No source opened shows any of these models raising recall on this build's kind of task from Node, so the gain here is unproven until tested.

**Key findings**
- STATIC EMBEDDER: minishlab/blink-code-16M-int8 is MIT, about 16M parameters (62,500 x 256 int8 table). model.safetensors is 16 MB, tokenizer.json 1.57 MB, repo 17.7 MB. Its tokenizer is BERT-style WordPiece with lowercasing.
- blink-code-16M against BM25, nDCG@10, self-reported for the float32 model (the card says int8 scores almost the same): CoIR 46.82 vs 42.31 (+4.51), RTEB(Code) 34.67 vs 29.90 (+4.77), CodeEditSearch 49.58 vs 44.39 (+5.19). Equal-weight hybrid with BM25: 49.36, 36.00 and 54.71, which is +7.05, +6.10 and +10.32 over BM25 (calculated).
- The older potion-code-16M-v2 (MIT, 32.5 MB weights, repo 33.5 MB) scores below BM25 alone on CoIR (39.08 vs 42.31) and only 43.36 as a hybrid. Its training data covers Python, Java, JavaScript, Go, PHP and Ruby. Whether blink-code covers TypeScript, Rust, C# or C++ any better was not checked [uncertain].
- REPOSITORY BENCHMARK (Semble, vendor claim; about 1,250 queries, 63 repositories, queries and labels written by Claude Sonnet 4.6): raw NDCG@10 is 0.731 for the lexical model Shimmer and 0.651 for blink-code. With ranking rules, Shimmer alone is 0.850 and the hybrid 0.856, a difference of +0.006 (calculated). ripgrep is 0.126, which is not a fair word-search baseline.
- The same vendor table reports average-repository index time and query p50 on CPU of 121 ms and 0.63 ms for Semble, against 116 s and 16 ms for CodeRankEmbed. CPU model and repository sizes are not given. Semble is a Python tool, and its page mentions no Node or npm interface.
- Shimmer (MIT, 851 kB weights, about 1.5 MB repo) is a static sparse replacement for BM25 whose queries need no model inference. Its card reports code tasks that go both ways against BM25: MBPP 56.05 vs 11.65, FreshStack 27.62 vs 25.62, SWE-bench code retrieval 5.67 vs 7.10.
- CODE LOCALISATION (LocAgent paper, SWE-bench Lite, Python issue text): function Acc@10 is BM25 36.86, jina-v2-code 52.19 (+15.3), CodeRankEmbed 58.76 (+21.9). File Acc@5 is BM25 61.68, jina-v2-code 80.29 (+18.6), CodeRankEmbed 84.67 (+23.0). Differences are calculated. These are GPU-agnostic accuracy figures, with no CPU timing.
- COUNTER-EVIDENCE (Embeddings vs. Grep, arXiv 2611.20455v1, 16 Nov 2026; file-level, ten Python repositories): against whole-file BM25, jina-code-0.5b keeps a file Recall@10 lead of +0.099 to +0.188 on original queries. After an LLM writes likely identifiers into the BM25 query, the lead is -0.037 to +0.014. The generator for the main nDCG results was a 122B model, not Haiku. Fusing dense with generate-then-grep still helped on the lockbox set (0.578 vs 0.534 nDCG@10). One Qwen3-8B generation took about 1.5 s.
- TRANSFORMER EMBEDDERS: jina-embeddings-v2-base-code is Apache-2.0, 161M parameters, Transformers.js supported, ONNX int8 162 MB and fp32 642 MB. CodeRankEmbed is MIT and 137M parameters; its card mentions no ONNX, and a community int8 ONNX file is 139 MB. EmbeddingGemma 2 is Apache-2.0 with code retrieval support; its text part is 175 MB at q4 and 314 MB at q8 (740M parameters with all encoders). No CPU speed for it was found.
- EXCLUDE ON LICENCE for commercial use: jina-code-embeddings-0.5b and jina-reranker-v2-base-multilingual are CC-BY-NC-4.0.
- RERANKERS, all usable as ONNX: ms-marco-MiniLM-L6-v2 (Apache-2.0, 22.7M, int8 23.2 MB); rerank-mini-32m (Apache-2.0, int8 86.9 MB, fp16 61.5 MB); gte-reranker-modernbert-base (Apache-2.0, 149M, int8 151 MB, Transformers.js supported); ettin-reranker-32m-v1 (MIT, 32M; file size not checked).
- Reranker code scores (rerank-mini-32m author's card, mean nDCG@10 of 3 snippet datasets): BM25 0.460, MiniLM 0.506 (+0.045), ettin-32m 0.635 (+0.174), rerank-mini-32m 0.649 (+0.188), gte-modernbert 0.652 (+0.191). Differences are calculated from unrounded table values. MiniLM is below BM25 on StackOverflow-QA (0.572 vs 0.655).
- Reranker time per question on CPU ONNX with 4 threads, calculated from the card's throughput (93.3 pairs/s rerank-mini, 128.5 MiniLM): 20 candidates 0.21 s and 0.16 s; 50 candidates 0.54 s and 0.39 s; 100 candidates 1.07 s and 0.78 s. Input length for the CPU figure is not stated, so long code chunks are likely slower (estimate), and model load is extra.
- RUNTIME WEIGHT: @huggingface/transformers 4.3.2 (10 MB unpacked) depends on onnxruntime-node 1.30.0 (301 MB unpacked; win32, darwin, linux; has a postinstall script), onnxruntime-web and sharp. onnxruntime-web 1.31.1 is 151 MB unpacked, so the total is roughly 460 MB before any model [uncertain] (estimate: the pinned web build is a different dev version, and the installed size per platform was not measured). @huggingface/tokenizers 0.3.0 is 0.47 MB, Apache-2.0, with no dependencies.
- INDEXING, measured by third parties: one zvec-grep run over 1,301 Rust files made 20,664 chunks with potion-code-16m-v2 in 32 s (about 646/s). multilingual-e5-small on ONNX CPU took 29 min 13 s for 23,497 chunks (about 13/s). A full jina-v2-code run on 3,340 files was aborted after 1 h 43 min. A separate 4-vCPU Linux VM reached 61.1 chunks/s with int8 jina-v2-code after batching fixes, up from 20.6.
- INDEXING 10,000 FILES, extrapolated at 15.9 chunks per file (20,664/1,301), about 159,000 chunks [uncertain]: static about 4 min at 646/s; jina-v2-code int8 about 43 min at 61.1/s and 2.1 h at 20.6/s; a 13/s transformer about 3.4 h. These are estimates because hardware, language and chunk size differ between sources.
- INDEX SIZE AND QUERY TIME for static vectors (calculated): 159,000 x 256 dimensions is about 41 MB as int8 and 163 MB as float32. A brute-force scan in plain JavaScript should stay under about 0.1 s [uncertain] (estimate, not measured).
- model2vec-js (MIT, no dependencies, Node 18+) shows that static embedding runs in plain JavaScript. Its packer accepts Model2Vec models with a lowercasing BERT tokenizer and no token weights. Its ability to read blink's int8 input was not established [uncertain].
- The source quotes below are table values or short phrases as returned by the page-reading tool; they were not checked character for character.

**Recommendations**
- Test first: blink-code-16M-int8 as an extra source of candidates beside today's list, not as a replacement. Run it free on the used-up sets labels/find-new to find-new-4 and count how many of the 46 never-listed places appear in its top 20 and top 50. Suggested drop-it number (estimate): fewer than 10 of 46 at top 50. Offline Python is enough for this test, before anyone writes a Node loader.
- In the same free test, compare against strong word search: BM25 over whole files and over chunks, plus Shimmer-style weights and simple ranking rules. Keep the embedding only for places it finds that these do not. A beat over raw ripgrep proves nothing.
- Also test the cheaper lever from the grep paper: have Haiku write likely identifiers into the word search. Measure embeddings on top of that, not only against the original question. Price the Haiku call and its latency, and check whether it can share an existing call, given the 1.3 s floor per extra sequential call.
- If the static model passes, write a small Node loader (safetensors read, WordPiece via @huggingface/tokenizers, mean pooling, normalise) and require parity with the Python model2vec vectors before trusting any result. Ship it as an optional download that states about 18 MB, pinned to a revision and file hash.
- Do not make a transformer embedder part of the default install. Consider CodeRankEmbed or jina-v2-code only as a later optional download, if a free recall test shows a clear lead over the static model on the never-listed places. State the full size, runtime included, and measure cold indexing on a real 10,000-file project first.
- Test a reranker only for the places that are listed but not picked (64 missed minus 46 never listed, so 18). It cannot recover a place outside the pool it is given. Start free with MiniLM and rerank-mini-32m on stored candidate lists, record CPU time on real code chunks, and compare with Haiku's own picks.
- Do not add CC-BY-NC models (jina-code-embeddings, jina-reranker-v2) to the product.
- For any index: key each vector by file content hash, re-embed only changed files, delete entries for removed files, skip secret and ignored files before reading, and re-read the lines from disk at answer time so that every line shown exists now.
- Label every Semble, MinishLab and model-card number as a vendor or author claim in the spec. Do not convert nDCG@10 or Acc@k gains into expected points of this build's recall.

*As of: 2026-12-26 (pages opened that day; package versions: @huggingface/transformers 4.3.2, onnxruntime-node 1.30.0 as pinned, @huggingface/tokenizers 0.3.0)*

**Sources**
- [minishlab/blink-code-16M-int8 model card](https://huggingface.co/minishlab/blink-code-16M-int8) (official-docs) -- "CoIR mean: blink-code-16M 46.82, BM25 42.31; license MIT"
- [blink-code-16M-int8 file list](https://huggingface.co/minishlab/blink-code-16M-int8/tree/main) (repo) -- "model.safetensors 16 MB; tokenizer.json 1.57 MB; total 17.7 MB"
- [blink-code-16M-int8 tokenizer.json](https://huggingface.co/minishlab/blink-code-16M-int8/raw/main/tokenizer.json) (repo) -- "WordPiece, BertNormalizer, BertPreTokenizer"
- [MinishLab static models technical report](https://arxiv.org/html/2612.40504) (paper) -- "blink-code-16M vs BM25: CoIR 46.82 vs 42.31; RTEB(Code) 34.67 vs 29.90"
- [potion-code-16M-v2 model card](https://huggingface.co/minishlab/potion-code-16M-v2) (official-docs) -- "BM25 42.31; potion-code-16M-v2 39.08; hybrid 43.36"
- [potion-code-16M-v2 file list](https://huggingface.co/minishlab/potion-code-16M-v2/tree/main) (repo) -- "model.safetensors 32.5 MB; total 33.5 MB"
- [Semble benchmarks README](https://raw.githubusercontent.com/MinishLab/semble/main/benchmarks/README.md) (repo) -- "Shimmer + ranking 0.850; Shimmer + blink-code-16M-int8 0.856"
- [Semble repository](https://github.com/MinishLab/semble) (repo) -- "MIT; installed with uv tool install semble"
- [minishlab/shimmer model card](https://huggingface.co/minishlab/shimmer) (official-docs) -- "meant to replace BM25"
- [minishlab/shimmer file list](https://huggingface.co/minishlab/shimmer/tree/main) (repo) -- "model.safetensors 851 kB; repo about 1.48 MB"
- [LocAgent: Graph-Guided LLM Agents for Code Localization](https://arxiv.org/html/2503.09089) (paper) -- "Function Acc@10: BM25 36.86, CodeRankEmbed 58.76, Jina-Code-v2 52.19"
- [Embeddings vs. Grep: Rethinking the Dense Advantage in Code Search](https://arxiv.org/html/2611.20455v1) (paper) -- "Dense retrieval places more gold files in its top 10 (Recall@10 +0.10 to +0.19)"
- [jina-embeddings-v2-base-code model card](https://huggingface.co/jinaai/jina-embeddings-v2-base-code) (official-docs) -- "This model has 161 million parameters; Apache-2.0"
- [jina-embeddings-v2-base-code ONNX files](https://huggingface.co/jinaai/jina-embeddings-v2-base-code/tree/main/onnx) (repo) -- "model_quantized.onnx 162 MB; model.onnx 642 MB"
- [nomic-ai/CodeRankEmbed model card](https://huggingface.co/nomic-ai/CodeRankEmbed) (official-docs) -- "137M bi-encoder; MIT; CoIR NDCG@10 60.1"
- [Community CodeRankEmbed int8 ONNX files](https://huggingface.co/mrsladoje/CodeRankEmbed-onnx-int8/tree/main/onnx) (repo) -- "model.onnx 139 MB"
- [onnx-community/embeddinggemma-2-ONNX](https://huggingface.co/onnx-community/embeddinggemma-2-ONNX) (official-docs) -- "text q4 175 MB, q8 314 MB; Apache 2.0"
- [jina-code-embeddings-0.5b model card](https://huggingface.co/jinaai/jina-code-embeddings-0.5b) (official-docs) -- "License: cc-by-nc-4.0"
- [jina-reranker-v2-base-multilingual model card](https://huggingface.co/jinaai/jina-reranker-v2-base-multilingual) (official-docs) -- "licenced for research and evaluation purposes under CC-BY-NC-4.0"
- [christianengel/rerank-mini-32m model card](https://huggingface.co/christianengel/rerank-mini-32m) (official-docs) -- "Code (3): BM25 0.4603, rerank-mini-32m 0.6486; CPU ONNX 4t 93.3 pairs/s"
- [cross-encoder/ms-marco-MiniLM-L6-v2 model card](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2) (official-docs) -- "Apache-2.0; about 22.7M parameters"
- [ms-marco-MiniLM-L6-v2 ONNX files](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2/tree/main/onnx) (repo) -- "model_quint8_avx2.onnx 23.2 MB"
- [gte-reranker-modernbert-base model card](https://huggingface.co/Alibaba-NLP/gte-reranker-modernbert-base) (official-docs) -- "Apache-2.0; Transformers.js usage with dtype q8"
- [gte-reranker-modernbert-base ONNX files](https://huggingface.co/Alibaba-NLP/gte-reranker-modernbert-base/tree/main/onnx) (repo) -- "model_int8.onnx 151 MB"
- [npm registry: @huggingface/transformers latest](https://registry.npmjs.org/@huggingface/transformers/latest) (official-docs) -- "version 4.3.2; onnxruntime-node 1.30.0; sharp; onnxruntime-web"
- [npm registry: onnxruntime-node 1.30.0](https://registry.npmjs.org/onnxruntime-node/1.30.0) (official-docs) -- "unpackedSize 301068136; os win32, darwin, linux"
- [npm registry: onnxruntime-web latest](https://registry.npmjs.org/onnxruntime-web/latest) (official-docs) -- "version 1.31.1; unpackedSize 150622959"
- [npm registry: @huggingface/tokenizers latest](https://registry.npmjs.org/@huggingface/tokenizers/latest) (official-docs) -- "version 0.3.0; unpackedSize 466763; no dependencies"
- [zvec-grep issue 73: transformer bulk indexing 30-50x slower than model2vec](https://github.com/jordigilh/zvec-grep/issues/73) (repo) -- "potion-code-16m-v2 1,301 files 20,664 entities 32 s; multilingual-e5-small 29 m 13 s"
- [codeberg PR 31: faster cold indexing](https://github.com/Midwayne/codeberg/pull/31) (repo) -- "4-vCPU Linux VM, int8 jina-v2-base-code: 20.6 to 61.1 chunks/s"
- [model2vec-js](https://github.com/ShakirasHips/model2vec-js) (repo) -- "no dependencies; importing works on Node 18+"


### Several views, voting and rank fusion
*When do several differing queries or model runs joined by rank fusion or a vote raise recall, how quickly does the gain level off, and what happens to precision?*

Differing queries or runs raise recall when they find different places. In the one curve I read with actual counts, about 90% of the gain from 1 to 100 query variants had arrived by 10 and about 70% by 5 (web search, ranking metrics rather than recall); code sources show modest gains from sample merging and dense-plus-LLM-term fusion, and none gives a recall or precision curve by run count. A plain union usually buys recall with precision or extra output, while a fixed-size fused list can gain or lose precision, and I found no code-search study of k-of-n vote thresholds. For this build, calculation from the brief's figures shows that voting over today's list cannot exceed 79.1% recall, and even adding all 46 unlisted places at a 55% pick rate with nothing else changed gives about 82.4%, so voting alone cannot reach 85%.

**Key findings**
- Calculated from the brief (total inferred, not read from the repository): 64 / (1 − 0.709) ≈ 220 places, so 156 found, 174 listed (220 − 46) and 18 listed but not picked. Voting or reranking over the same list is capped at 174/220 = 79.1%. The current pick rate is 156/174 = 89.7%, so 85% (187 places) needs the list to hold 187/0.897 ≈ 209 places, or 94.8%.
- Calculated, assuming the repository's 55% pick rate applies to every newly listed place and the 18 stay missed: adding all 46 gives 156 + 0.55×46 = 181.3, or 82.4%. Reaching 187 then also needs about 6 of the 18 listed-but-missed places recovered (187 − 181.3 = 5.7).
- Saturation curve (Benham et al., ACM TOIS 2019; older than the range; UQV100 variants on ClueWeb12B): NDCG@10 for 1, 2, 5, 10, 20, 50, 100 variants was 0.182, 0.210, 0.236, 0.254, 0.256, 0.261, 0.262. Calculated share of the 1-to-100 gain: 68% at 5 and 90% at 10. These are human-search rankings and not recall, so the knee for Haiku runs on code is unmeasured. Model samples are likely more alike than these variants, which would flatten the curve sooner (estimate).
- LLM-written query variants (SIGIR-AP 2024): more variants helped, but the authors say there are limits and possible topic drift. They give no optimal number and report no recall.
- Ensemble of reformulations (arXiv 2604.27421, April 2026, GPT-4.1 with BM25): GenQREnsemble (10 instructions) vs GenQR (5 calls) gave Recall@1000 of 0.869 vs 0.828 (DL19) and 0.777 vs 0.743 (DL-HARD), and BEIR Recall@100 of 0.700 vs 0.682. On DL-HARD nDCG@10 fell from 0.292 to 0.270. With learned retrievers (SPLADE++, BGE) reformulation gains were smaller or negative. The two methods differ in more than call count.
- Code localization by merging samples (Agentless, arXiv 2407.01489v2, older than the range in origin; SWE-bench Lite): merged samples contained the ground truth in 56.33% of cases at 342 lines on average, vs 49.67% at 165 lines for separate samples. Calculated: +6.7 points for about 2.1 times the lines shown.
- Rollout aggregation (Nemotron-Cascade report, arXiv 2512.13607): file lists from 16 rollouts ranked by frequency improved top-k recall. Fusing them with embedding retrieval by RRF (k=0) added a slight gain, mainly below k=5. The values are only in a figure, and it uses trained models.
- Context-1 (Chroma, 26 March 2026, vendor claim): RRF over 4 parallel rollouts beat 1 rollout, e.g. 0.96 vs 0.87 on BrowseComp+ and 0.99 vs 0.97 on HotpotQA. Which metric these columns show is unclear [uncertain]. No 4x precision or recall is given, and it is not a code benchmark.
- Union costs precision (arXiv 2602.17875, vulnerability detection, not retrieval): union of 3 runs of one model raised recall from 78.3% to 86.0% and the false-positive rate from 35.9% to 46.1%.
- Fixed-size output can behave differently (DMQR-RAG, arXiv 2411.13154, 2024, text QA): on AmbigNQ, hit rate@5 / P@5 was 81.06 / 47.17 for a single rewrite, 86.33 / 53.62 for RAG-Fusion and 88.08 / 62.43 for DMQR-RAG. A different single method (HyDE) had P@5 59.36, above RAG-Fusion, so fusion does not always win on precision.
- Difference between lists matters (arXiv 2609.05637): a 4-method ensemble raised HIT@10 from 39.22 to 51.70 where result lists overlapped little (Jaccard@10 0.14–0.45), added only about 1.6–1.8 points on HotpotQA, and lost about 2.4 points to the best single method on AmbigNQ, where lists were near-identical. These are post-hoc, single-seed analyses.
- Fusion gains can vanish after the cut (Dell, arXiv 2603.02153, March 2026, 115 queries, original plus one LLM rewrite): the candidate pool grew, but Hit@10 after rerank and truncation fell from about 50–51% to 44–48%. Question generation added about 0.89 s.
- Code search (arXiv 2611.20455, preregistered held-out set of 539 queries, nDCG@10): dense 0.533, RRF(dense, BM25) 0.551, RRF(dense, BM25 on LLM-written code terms) 0.578. The LLM terms added 0.11–0.19 to BM25 on the paper's development-side pools. It does not test fusing several rewrites or samples. The dense half needs trained weights.
- Majority voting over same-model samples (arXiv 2603.06612, February 2026) did not reliably beat single samples, because errors are correlated; raising temperature from 0.7 to 1.0 changed the plurality answer in only 2.9% of cases. These were question-answering tasks, not retrieval.
- RRF score is the sum of 1/(k + rank); Elasticsearch defaults to k=60. Bruch et al. (2022, revised 2023) found RRF sensitive to its parameters and weaker than a convex score combination tuned on a small sample. Such tuning cannot use the used-up sets as final proof.
- SWE-grep (Cognition, 16 October 2025, vendor claim): going from 4 to 8 parallel searches per turn cut turns from 6 to 4 at the same performance. It is trained with F-beta at beta=0.5, which favours precision. This is a trained model, so the result may not carry over to untrained Haiku.
- Haiku 5.5 price confirmed on the official page (opened 2026-12-26): per MTok, $0.10 input, $0.125 5-minute cache write, $0.01 cache read and $0.50 output up to 100,000 prompt tokens; $0.50, $0.625, $0.05 and $2.50 above that. The threshold counts cached tokens too.
- Estimate with assumed sizes of 20,000 input and 1,000 output tokens and no cache: one call costs $0.0025 (0.25 cent), so 6 calls fit within 1.5 cent. At 100,000 input tokens one call costs 1.05 cent, so only one fits.
- Prompt caching: an entry is readable only after the first response starts, so calls fired together all miss it. The minimum cacheable prompt for Haiku 5.5 is 512 tokens.
- Of the supplied paper leads, only [2] (fusion functions) bears on this question, and I cite it.

**Recommendations**
- Do not present 'many Haikus with a vote' over the same list as a route to 85%. Its ceiling is 79.1%. Give it the verdict 'test first', only as a way to recover some of the 18 listed-but-missed places or to filter for precision.
- Put the extra calls or queries into building the list, where they can raise the ceiling. Make the variants differ in kind, for example the original words, guessed identifiers and file names, caller or config vocabulary, and git co-change (the last two are proposals to test, not findings from these sources). Rewordings of one query are the weaker choice.
- First free test: on stored material from a named used-up set (labels/find-new to find-new-4), count how many of the 46 unlisted places each variant adds alone and jointly, at list sizes matched to the baseline. Drop a variant that adds fewer than 5 unique places beyond the others (estimate of a useful threshold). If variant outputs are not stored, this becomes a paid step and needs its own price and stop amount.
- Include a same-budget control: one query with a longer list against several queries with the same total list length. Otherwise the gain from depth is counted as a gain from diversity.
- Test 3 parallel runs before 5, and do not plan beyond about 5 without a measured curve (estimate, informed by the saturation data and the cost calculation). Drop the step if runs 2 and 3 together add less than 3 points of list coverage on stored material (estimate).
- Report recall and precision for union, at-least-2-of-n and fixed-size RRF from the same stored outputs, after the final cut and Haiku's pick, not on the candidate pool. Drop any rule whose shown precision falls below 65% or whose final found count does not beat one run.
- For each place added by fusion, expect a pick rate near 55% (the repository's figure for new places), not 91%, until measured. Show the calculation that this gives at most about 82.4% if nothing else changes.
- Start with plain RRF or a vote count, with weights and k frozen before testing. Do not tune fusion weights on a used-up set and then cite the same set.
- Run independent calls in parallel. A step that generates queries first and then picks adds a sequential call (at least 1.3 s per the repository report), so check the 5 s limit on the slowest call, not the average. Price parallel calls as cache misses unless a priming call is budgeted.
- Keep each request at or under 100,000 prompt tokens, and count with the Haiku 5.5 tokenizer, since newer tokenizers produce about 30% more tokens than older ones.
- Judge gains with paired per-place wins and losses on identical questions. Gains of a few points will not be resolved by an unpaired 40-question test with a range of about 20 points.
- In the spec, say plainly that no source read here measures recall and precision by number of Haiku runs on code search, so the expected gain from voting must be labelled an estimate. Where an earlier failed 'second look' is compared, say that parallel independent runs differ from a sequential recheck, after checking what that attempt actually did (I have not seen it).

*As of: 2026-12-26 (pages opened that day; individual sources are dated in the findings)*

**Sources**
- [Benham, Mackenzie, Moffat, Culpepper: Boosting Search Performance Using Query Variations (abstract)](https://arxiv.org/abs/1811.06147) (paper) -- "Submitted November 15, 2018 (v1), last revised November 10, 2020 (v2); published in ACM TOIS 2019; experiments on ClueWeb12B with UQV100 query variations."
- [Boosting Search Performance Using Query Variations (full text, Table 2)](https://ar5iv.labs.arxiv.org/html/1811.06147) (paper) -- "Num. variants / NDCG@10: 1 0.182; 2 0.210; 5 0.236; 10 0.254; 20 0.256; 50 0.261; 100 0.262"
- [Data Fusion of Synthetic Query Variants With Generative Large Language Models](https://arxiv.org/html/2411.03881v1) (paper) -- "there are limits to this kind of improvement"
- [A Reproducibility Study of LLM-Based Query Reformulation](https://arxiv.org/html/2604.27421) (paper) -- "strongly conditioned on the retriever's representational assumptions"
- [Agentless: Demystifying LLM-based Software Engineering Agents](https://arxiv.org/html/2407.01489v2) (paper) -- "the amount of ground truth localized is higher but at the expense of having to add more context"
- [Nemotron-Cascade technical report, Section 7.1](https://arxiv.org/html/2512.13607) (paper) -- "slight additional improvements, particularly at cutoffs below 5"
- [Chroma Context-1 technical report](https://trychroma.com/research/context-1) (article) -- "running four rollouts of Context-1 and performing reciprocal rank fusion on the result"
- [Recall Without Discrimination: Multi-Agent LLM Vulnerability Detectors on Paired Code](https://arxiv.org/html/2602.17875) (paper) -- "Taking the union of three independent runs of the same model raises Opus 5.5's recall from 78.3% to 86.0%"
- [DMQR-RAG: Diverse Multi-Query Rewriting for RAG](https://arxiv.org/html/2411.13154v1) (paper) -- "Multi-query rewriting is generally better than single-query rewriting"
- [Better Together: Complementary Query Rewriting Under a Strong RAG Baseline](https://arxiv.org/html/2609.05637) (paper) -- "Fusion gains depend on whether methods retrieve different documents (summary of the paper's conclusion); Enterprise HIT@10 51.70 for the four-way ensemble vs 39.22 for S1."
- [Scaling Retrieval Augmented Generation with RAG Fusion: Lessons from an Industry Deployment](https://arxiv.org/html/2603.02153v1) (paper) -- "fusion "consistently increases upstream recall", but reranking and truncation neutralize most of the gain"
- [Embeddings vs. Grep: Rethinking the Dense Advantage in Code Search](https://arxiv.org/html/2611.20455v1) (paper) -- "Table 3, lockbox nDCG@10: Dense 0.533; RRF(dense, BM25) 0.551; RRF(dense, generate-then-grep) 0.578"
- [Consensus is Not Verification: Why Crowd Wisdom Strategies Fail for LLM Truthfulness](https://arxiv.org/html/2603.06612) (paper) -- "Increasing the number of samples increases consensus, but not correctness."
- [An Analysis of Fusion Functions for Hybrid Retrieval](https://arxiv.org/abs/2210.11934) (paper) -- "RRF is "sensitive to its parameters"; convex combination performs better in in-domain and out-of-domain settings."
- [Elasticsearch reference: Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) (official-docs) -- "Default rank_constant: 60; each query adds 1/(k + r) for documents it returns."
- [Cognition: Introducing SWE-grep and SWE-grep-mini](https://cognition.com/blog/swe-grep) (article) -- "Raising parallelism from 4 to 8 searches per turn cut the number of search turns from 6 to 4 at the same performance; F-beta with beta=0.5."
- [Claude Platform pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 (for prompts up to 100,000 tokens) | $0.10 / MTok | $0.125 / MTok | $0.20 / MTok | $0.01 / MTok | $0.50 / MTok"
- [Claude Platform docs: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "A cache entry becomes available only after the first response starts; minimum cacheable length for Haiku 5.5 is 512 tokens."


### Git co-change and later reads as search signals
*How much do files changed together, commit messages and records of what a model read afterwards improve finding code, and how do they behave in young projects or shallow copies?*

Git history and read logs are cheap optional signals, but I found no evidence that either lifts recall enough to close this build's gap, and no study testing them on natural-language code-location questions. The closest result, RepoMem on issue localization, adds 4.9 points of file Acc@5 on 500 mature-repository tasks and 3.1 on 130, and loses 13.1 on its group of repositories with less history. Co-change degrades with short history and yields essentially nothing useful in a depth-1 clone. Treat it as a free, local, test-first list expander with an automatic off switch; treat learning from later reads as unproven.

**Key findings**
- RepoMem (arXiv 2510.01003v2, 6 Feb 2026; GPT-4o on the LocAgent agent), file Acc@5 on SWE-bench-Verified (500 tasks): baseline 71.6, commit-history search only 74.3, hot-file summaries only 72.8, both 76.5. On SWE-bench-Live (130 tasks): 63.1, 64.6, 63.9, 66.2. Calculated: the full gain is about 25 tasks of 500 and about 4 of 130. Acc@k here means all gold files are in the top k, which is not the same measure as this build's recall of places.
- RepoMem by repository: sphinx +11.4, pytest +16.7, django +7.4, astropy 0.0, and the 46-task 'others' group (average 4.5K commits) falls from 67.4 to 54.3 (-13.1). The paper attributes the losses to limited history. Even that group is far from a brand-new project, so behaviour below a few thousand commits is poorly covered.
- RepoMem searches commit messages with BM25 over up to 7,000 commits before each task. It also writes LLM summaries for the 200 most frequently committed files at about $0.23 per file (calculated: about $46 per repository), which does not fit a cheap helper. The commit-message search needs no trained weights.
- Classic co-change (Zimmermann et al., ICSE 2004, older than the research range): given an initial change, ROSE predicts 26% of the further files to change, and its top three suggestions contain a correct location with 64% likelihood. This is prediction from a known changed item, not search from a question.
- GitCF (arXiv 2609.37045v1, 29 Sep 2026; 543 incomplete changes, 17 projects) states that co-change rules suffer a cold-start problem and do worse when history is short. Its co-change-style baseline TAR scores Hit@10 0.322 and MAP 0.135; adding textual similarity gives 0.403 and 0.160.
- A 2022 study of change recommendation (arXiv 2204.04423) excluded commits with more than 10 files. On changes without merges, full history scored a 0.162 success rate against 0.152 for first-parent history, so branch handling is a small effect there.
- The code-maat mining tool defaults to at least 5 revisions per file, 5 shared revisions, 30% coupling, and ignores change sets over 30 files. Calculated: under these defaults a project with fewer than 5 commits can produce no coupled pair.
- A published study of history length and age (Moonen et al., Empirical Software Engineering, 2018) exists, but I could read only its metadata, so no direction or threshold from it is used here [uncertain].
- Shallow clones: Git treats boundary commits as having no parents, so history stops there. Inference: in a depth-1 clone the only commit appears to add every file, giving no usable co-change information. actions/checkout (v7 README) fetches a single commit by default.
- 'git rev-parse --is-shallow-repository' can detect a shallow clone, available from about Git 2.15 [uncertain: seen only in search results].
- Partial clones fetch missing objects from the remote on demand, and rename detection is on by default (diff.renames=true). Git offers --no-lazy-fetch (in the 2.45.0 release notes) and, per current docs, the equivalent GIT_NO_LAZY_FETCH=1. Inference: 'log --name-only --no-renames' compares trees only, so it should work in a blobless clone without downloads, but a treeless clone would still lack data [uncertain].
- git check-ignore does not report tracked files unless --no-index is given, so a tracked file that matches an ignore rule passes the default check.
- Later reads: Agentic-Grep (arXiv 2612.13150v1, 8 Dec 2026) labels training data from later views, edits, tests and patches, weighting edits and patches more. It does this to train a 0.6B reranker offline, not to learn per repository. On 100 tasks, File@5 is 87% against 84% for the untrained reranker. The weights-based part is outside this build.
- Stratum (arXiv 2610.36153v1, 26 Oct 2026) reports 21/24 against 6/24 with inherited notes, but the notes came from an earlier session on the same bug across 8 bugs. It does not show transfer to unseen questions.
- Implicit feedback is biased by what was shown: highly ranked results get used more whether or not they are better (Joachims et al., 2016, older than the research range). A read log built from hfy's own suggestions would tend to reinforce them.
- Claude Code PostToolUse hooks receive tool_name and tool_input, and the Read input includes an absolute file_path with optional offset and limit. Reads can therefore be logged locally, but only if a hook is configured, and reads made through other tools such as shell commands would not appear as Read events.
- Calculated from the brief's figures: total places = 64 / (1 - 0.709) = about 220; found = 156; list ceiling = (220 - 46) / 220 = 79.1%; 85% needs about 187, or 31 more. Even if history put all 46 missing places on the list and 55% were picked, the result would be 156 + 25 = 181, or 82%. History alone therefore does not reach 85% at that pick rate.
- Of the supplied paper leads, none directly measures co-change or read logs. LocAgent appears only as RepoMem's baseline, and I did not open it.

**Recommendations**
- Co-change: verdict 'test first', not 'take'. Use it only to add neighbours of the strongest current hits, never as the primary ranker. It supplies files, so a second local step must still choose the lines from the current file contents.
- Free co-change test: on the used-up sets (labels/find-new to find-new-4), using only commits up to each question's code snapshot, count how many of the 46 never-listed places sit in a file among the top N co-change neighbours of listed files. Drop if fewer than 10 of 46 (estimate; calculated 10 x 0.55 / 220 = 2.5 points at best-expected picking). Also report how many candidates were added per question and the effect on precision.
- Commit-message search: test separately with the same free method. Run local BM25 over messages, map matching commits to files that still exist, and compare with today's list. Drop under the same 10-of-46 bar (estimate). Count its recoveries that co-change does not also find.
- Add an off switch: skip history signals when the repository is shallow, has no git, or has too little history. Start with fewer than 50 usable commits (estimate, no source gives a threshold) and tune only on used-up sets. Require a minimum shared-commit count and skip bulk commits (10 to 30 files are the cited limits).
- Test on a young repository and a depth-1 copy as well as a mature one. The pass rule should be that results with history never fall below results without it; RepoMem's -13.1 group shows this can happen.
- Read history with --no-merges --no-renames --name-only and set GIT_NO_LAZY_FETCH=1. Treat missing objects or an older Git that cannot block fetching as 'no history' for partial clones. Accept that --no-renames splits a renamed file's history.
- Privacy: read history locally and send no commit messages, diffs or deleted paths to the model. Keep only paths present in 'git ls-files' now, pass them through the same secret filter as ordinary search plus 'git check-ignore --no-index', and re-read every shown line from the current file.
- Any cache of co-change pairs should be keyed to the HEAD commit, updated from new commits only, and rebuilt after rebases or branch switches. It stores paths and counts, not content. Build time and refresh time at 10,000 files were not measured and must be; the per-question model cost is $0 if only local ranking is used.
- Later reads: verdict 'reject for this version's recall claim, optionally log locally'. No evidence shows untrained read counts help unseen questions, and a fresh project has no log. If logged, make it opt-in, store only paths and line ranges, weight edits above views, separate reads of shown places from reads found independently, and never log evaluation runs into the data used to judge them.
- Do not copy RepoMem's hot-file summaries or Agentic-Grep's trained reranker: the first costs too much per repository and goes stale, the second needs trained weights.
- Do not claim a history gain from 40 questions. With a 95% range of about 20 points or more, a change of a few points cannot be distinguished. State it as unproven unless a much larger new question set confirms it.

*As of: 2026-12-26 (git docs 2.98.0; newest paper cited is 8 Dec 2026)*

**Sources**
- [Improving Code Localization with Repository Memory (arXiv 2510.01003v2)](https://arxiv.org/html/2510.01003) (paper) -- "(table values) LocAgent 64.8 / 70.4 / 71.6; RepoMem (full) 68.6 / 74.5 / 76.5; 'others' Acc@5 67.4 to 54.3"
- [Mining Version Histories to Guide Software Changes (ICSE 2004, project page)](https://www.st.cs.uni-saarland.de/papers/icse2004/) (paper) -- "After an initial change, our ROSE prototype can correctly predict 26% of further files to be changed"
- [GitCF: Reducing Incomplete Changes by Exploiting Multiple Similarities Among Commits (arXiv 2609.37045v1)](https://arxiv.org/html/2609.37045) (paper) -- "This limitation is particularly evident in early project stages, when the version history is short."
- [Revisiting the Effect of Branch Handling Strategies on Change Recommendation (arXiv 2204.04423)](https://arxiv.org/html/2204.04423) (paper) -- "(table values) Imp_no_merge success rate: Full 0.162, First-Parent_no_merge 0.152"
- [What are the effects of history length and age on mining software change impact? (OpenAlex metadata only)](https://api.openalex.org/works/doi:10.1007/s10664-017-9588-z) (other) -- "What are the effects of history length and age on mining software change impact? (2018; abstract not available)"
- [code-maat README](https://raw.githubusercontent.com/adamtornhill/code-maat/master/README.md) (repo) -- "Maximum number of modules in a change set if it shall be included in a coupling analysis"
- [Agentic-Grep (arXiv 2612.13150v1)](https://arxiv.org/html/2612.13150) (paper) -- "(paraphrase) Reranker trained on later views, edits, tests and patches; File@5 87% vs 84% for the untrained base on 100 tasks"
- [Stratum: Repository Memory for Coding Agents Beyond the Context Window (arXiv 2610.36153v1)](https://arxiv.org/html/2610.36153) (paper) -- "diagnoses the same symptom in Session 2 under identical prompts"
- [Unbiased Learning-to-Rank with Biased Feedback (arXiv 1608.04468)](https://arxiv.org/abs/1608.04468) (paper) -- "(paraphrase) Users click higher-ranked results more often regardless of relevance, so training directly on click data is suboptimal"
- [Git documentation: shallow](https://git-scm.com/docs/shallow) (official-docs) -- "Shallow commits do have parents, but not in the shallow repo, and therefore grafts are introduced pretending that these commits have no parents."
- [Git documentation: partial-clone](https://git-scm.com/docs/partial-clone) (official-docs) -- "(paraphrase) Missing objects are fetched on demand from the promisor remote"
- [Git documentation: git (options and environment)](https://git-scm.com/docs/git) (official-docs) -- "Do not fetch missing objects from the promisor remote on demand."
- [Git 2.45.0 release notes](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.45.0.adoc) (official-docs) -- ""git --no-lazy-fetch cmd" allows to run "cmd" while disabling lazy fetching of objects from the promisor remote"
- [Git documentation: git-config (diff.renames)](https://git-scm.com/docs/git-config) (official-docs) -- "Defaults to `true`."
- [Git documentation: git-log](https://git-scm.com/docs/git-log) (official-docs) -- "Turn off rename detection, even when the configuration file gives the default to do so."
- [Git documentation: git-check-ignore](https://git-scm.com/docs/git-check-ignore) (official-docs) -- "are not shown at all since they are not subject to exclude rules"
- [actions/checkout README](https://raw.githubusercontent.com/actions/checkout/HEAD/README.md) (repo) -- "(paraphrase) Default fetch-depth is 1: only a single commit is fetched"
- [Claude Code hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "`tool_input`: the arguments sent to the tool. Its schema depends on the tool."


### Knowing when an answer is weak
*Which signals predict that a search answer is incomplete well enough to spend more only then, and how well are small models' own confidence statements calibrated?*

I found no study showing that any signal reliably predicts missing places in a code-search answer, so a weak-answer trigger for `hfy find` is unproven. Small-model confidence can rank right from wrong judgements in some tasks (Claude Haiku 4.5: AUROC 0.857 overall, 0.620 on hard items, in grading), but that is not evidence it knows what it left out, and nothing I found measures Haiku 5.5. First show that some second action recovers missed places even with a perfect trigger, then test free signals on stored records. Because the 1.5 cent and 5 second limits apply per question, escalating only on weak answers lowers average cost but does not raise the ceiling for an escalated question.

**Key findings**
- Calculation from the brief: 64 missed / (1 - 0.709) is about 220 places. The 46 never-listed misses are 72% of misses (20.9 points). The 18 listed but not picked are 8.2 points. A trigger that only re-picks from the same list can reach at most those 18.
- Calculation of trigger value: places gained = 64 x (share of all misses that fall in escalated questions) x (recovery rate of the second action). With illustrative estimates of 30% of questions escalated, holding 50% of misses, and 25% recovery, the gain is 8 places, or 3.6 points. That is far below the roughly 20-point uncertainty of a 40-question test.
- Claude Haiku 4.5, grading task (arXiv 2604.19781): a 0-100 confidence asked in the same call gave AUROC 0.857 and ECE 0.042 overall. On split (hard) items, n=213, it gave AUROC 0.620 and ECE 0.209. It used only 13 distinct values.
- Same paper: escalating 7% of items (threshold 0.77) cut cost 76% and median latency 61% against always using the large model, with kappa 0.802 against 0.819. This is scoring a given answer, not finding missing items.
- A second study (arXiv 2603.09985, abstract only) reports ECE 0.122 at 75.4% accuracy for Haiku 4.5 on four benchmarks. Calibration figures therefore depend strongly on the task. Neither study covers Haiku 5.5 or code search.
- On verbalized confidence generally (arXiv 2412.14737), reliability depends heavily on how the model is asked, and some prompting methods are well calibrated.
- Small open rerankers judging their own rankings (arXiv 2606.03535; Qwen models described as severely overconfident, most scores above 0.8). Training-free self-consistency had Spearman 0.34-0.39 with NDCG@10 and 0.38-0.45 with Precision@10 across four Llama and Qwen models. A score-based predictor (QPP-Gen) had 0.40-0.55 on Precision@10.
- Noticing omissions is much harder than checking what is present. In clinical notes (arXiv 2608.31016), LLM judges scored 0.79-0.94 on added or altered content and 0.50-0.63 on omissions, where 0.50 is a coin flip. Listing the required facts and checking each one helped, but detection was still only about 25-37% at 3-6% false alarms. The domain is not code.
- Retrieval sufficiency can be judged well by a large model: Google reports at least 93% accuracy for prompted Gemini 1.5 Pro (ICLR 2025 work). Combining a sufficiency label with self-rated confidence improved accuracy on answered questions by up to 10%. No small-model code-search equivalent was found.
- Signals that need no model call can compete with model uncertainty in question answering (arXiv 2505.04253: 27 features, 6 datasets). A 35-method study (arXiv 2501.12835) found simple uncertainty estimates often beat complex adaptive pipelines on efficiency and self-knowledge. Both are about QA, not code localization.
- Even supervised predictors are moderate. In agentic retrieval (arXiv 2609.16453), the best correlation with partial answer quality was Pearson r = 0.438.
- Agreement between samples is not proof. Wrong answers can agree as strongly as right ones (arXiv 2608.18795). In arXiv 2611.21651, an agreement verifier ranked answers with AUROC 0.990 in a small-model suite, yet outcomes matched single-sample decoding at 4.32 times the calls.
- LocAgent (ACL 2025) builds localization confidence from reciprocal ranks summed over repeated runs. In the text read, I saw no accuracy figure or ablation that isolates this confidence score.
- Capture-recapture (Chao's estimator) has been proposed for estimating how many relevant documents remain (arXiv 2404.01176, abstract only, simulation evidence). Applying it to overlap between parallel Haiku runs is untested here. Runs over one shared list cannot see places absent from that list, and correlated runs would likely underestimate what is missing [uncertain].
- Haiku 5.5: Anthropic says to omit temperature, top_p and top_k, and adaptive thinking is on unless turned off. The OpenAI-compatible layer documents logprobs as ignored or empty. So token-probability and entropy triggers are likely unavailable; I did not check the native Messages API reference for this [uncertain].
- Cost calculation at the brief's prices (which I did not check): one extra call of 20,000 input and 1,000 output tokens (sizes are estimates) is $0.0020 + $0.0005 = $0.0025, or 0.25 cent. Running it in parallel every time is affordable and avoids the at least 1.3 s that the repository report gives for a sequential call.
- Of the supplied leads, only LocAgent bears directly on this item. The hybrid-fusion paper is indirect, and I did not use the rest.

**Recommendations**
- Verdict on 'spend more only on weak answers': test first, and only as a free analysis. Do not build a sequential escalation until both gates below pass. Mark it unproven in the spec.
- Gate 1, recovery with a perfect trigger (baseline: today's answer): apply the proposed second action only to questions already known to have misses. Use stored outputs if they exist (free on find-new to find-new-4, which are used-up sets); otherwise run a small paid test with a stop amount. Drop the trigger idea if it recovers fewer than 11 of the 64 misses, about 5 points (threshold is an estimate). Also report wrong places added against the 65% precision goal.
- Gate 2, free signals (baseline: random escalation at the same rate): (a) shape of the list scores near the cut-off; (b) question terms or sub-parts with no hit among the picks; (c) how deep in the list the picks sit; (d) number of picks; (e) wording such as 'all', 'every' or 'where else'. Fix the direction of each signal in advance. Drop any that, at 30% escalation, captures under 50% of misses or has AUROC under 0.70 (both thresholds are estimates).
- State the uncertainty (calculation, Hanley-McNeil approximation at AUROC 0.70): with 20 weak and 20 complete questions the 95% range is about +/-0.16; with 80 and 80 it is about +/-0.08. Pooling used-up sets can reject a signal but cannot confirm one. Choosing the best of several signals inflates its score.
- If a model signal is tried, have the picking call list the parts of the question and mark which shown line covers each, in the same call. Treat an uncovered part as the candidate trigger. Do not rely on a bare 'did you find everything?' or a single 0-100 completeness score. The extra output tokens must be timed.
- Use per-place confidence only as a test for ordering or trimming shown places (precision). It cannot reveal unlisted places. Measure it on Haiku 5.5 with the exact prompt instead of carrying over Haiku 4.5 figures.
- Prefer extra work that runs in parallel on every question, such as a second list builder or a second pick, over a conditional second round. Keep a conditional step only if it depends on the first result and the whole escalated path still fits in 1.5 cent and 5 seconds.
- If parallel calls already exist for another step, log their disagreement as a free-to-collect signal. Include a capture-recapture estimate only across different list builders, as a ranking signal for weakness and never as a claimed count of missing places.
- Difference from the failed 'second look': a new attempt should change what is searched when triggered (a new list source aimed at the uncovered part), not re-read the same list. The same-list version can reach at most 18 of the 64 misses. I have not seen the earlier experiment's details, so the spec must check this against its record [uncertain].
- Do not design around temperature settings or logprobs. Any threshold on a signal must be frozen before the new-question final test.
- Attack to record in the spec: all the evidence above comes from grading, QA, reranking and clinical notes, not code localization. This objection is open until measured on this repository's records.

*As of: 2026-12-26*

**Sources**
- [Do Small Language Models Know When They're Wrong? Confidence-Based Cascade Scoring for Educational Assessment](https://arxiv.org/html/2604.19781v1) (paper) -- "Claude Haiku produces the strongest confidence signal (AUROC 0.857 ... ). ... Confidence discrimination is the bottleneck."
- [The Dunning-Kruger Effect in Large Language Models: An Empirical Study of Confidence Calibration](https://arxiv.org/abs/2603.09985) (paper) -- "Paraphrase of abstract: Claude Haiku 4.5 had ECE 0.122 at 75.4% accuracy, the best calibration of four models."
- [On Verbalized Confidence Scores for LLMs](https://arxiv.org/abs/2412.14737) (paper) -- "Paraphrase of abstract: reliability depends heavily on how the model is asked; some prompting methods give well-calibrated scores."
- [Can LLM Rerankers Predict Their Own Ranking Performance?](https://arxiv.org/html/2606.03535) (paper) -- "severely overconfident"
- [LLM Judges Verify Presence, Not Absence: Omission Blindness in AI Clinical Notes and What Recovers It](https://arxiv.org/html/2608.31016v1) (paper) -- "verify what a note contains and sit near chance on what it omits"
- [Deeper insights into retrieval augmented generation: The role of sufficient context](https://research.google/blog/deeper-insights-into-retrieval-augmented-generation-the-role-of-sufficient-context/) (article) -- "Paraphrase: prompted Gemini 1.5 Pro classified context sufficiency at least 93% of the time against human labels."
- [Adaptive Retrieval Without Self-Knowledge? Bringing Uncertainty Back Home](https://arxiv.org/abs/2501.12835) (paper) -- "uncertainty estimation techniques often outperform complex pipelines in terms of efficiency and self-knowledge"
- [LLM-Independent Adaptive RAG: Let the Question Speak for Itself](https://arxiv.org/abs/2505.04253) (paper) -- "Paraphrase of abstract: lightweight LLM-independent features perform comparably to complex LLM-based methods with efficiency gains."
- [Predicting Partial Answer Quality and Utility in Agentic Retrieval-Augmented Generation](https://arxiv.org/html/2609.16453) (paper) -- "more predictable than partial utility"
- [Consistency Is Not Correction: Separating Confidence, Abstention, and Recovery in LLM Agents](https://arxiv.org/abs/2611.21651) (paper) -- "Paraphrase of abstract: agreement verifier reached AUROC 0.990 but every episode outcome matched single-sample decoding at 4.32 times the calls."
- [Decomposing Wrong-Consensus Agreement in LLM Self-Consistency](https://arxiv.org/abs/2608.18795) (paper) -- "Paraphrase of abstract: wrong answers can agree as strongly as right ones; agreement is graded evidence, not certification."
- [LocAgent: Graph-Guided LLM Agents for Code Localization](https://arxiv.org/html/2503.09089v2) (paper) -- "we use the Reciprocal Rank as the initial confidence score for each predicted location"
- [Using Chao's Estimator as a Stopping Criterion for Technology-Assisted Review](https://arxiv.org/abs/2404.01176) (paper) -- "Paraphrase of abstract: a stopping criterion based on Chao's population size estimator performs well on several datasets in a simulation study."
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "omit `temperature`, `top_p`, and `top_k` and use prompting to guide the model's behavior instead"
- [OpenAI SDK compatibility (Claude Platform Docs)](https://platform.claude.com/docs/en/api/openai-sdk) (official-docs) -- "`logprobs` | Ignored"

## Documentation sources

- [Claude Haiku 5.5 model overview](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide)
- [What's new in Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5)
- [Prompting Claude Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5)
- [Effort](https://platform.claude.com/docs/en/build-with-claude/effort)
- [Turn off thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/turn-off)
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Rate limits](https://platform.claude.com/docs/en/api/rate-limits)
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [Structured outputs schema rules](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules)
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- [Claude API errors](https://platform.claude.com/docs/en/api/errors)
- [API versions](https://platform.claude.com/docs/en/api/versioning)
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21)
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview)
- [TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript)
- [Reducing latency](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency)
- [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- [How long do you store my organization's data?](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)
- [Claude Code model configuration](https://code.claude.com/docs/en/model-config)
- [Claude Code: run programmatically](https://code.claude.com/docs/en/headless)
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Grok Build overview (official docs)](https://docs.grok.com/build/overview)
- [Unified CLI version feed](https://x.ai/cli/unified/latest)
- [Unified install script](https://x.ai/cli/unified/install.sh)
- [Legacy stable version feed](https://x.ai/cli/stable)
- [Grok Build changelog](https://grok.com/product/build/changelog)
- [What's new in Grok Build 2.0](https://docs.grok.com/build/whats-new.md)
- [Search (Agents Window)](https://docs.grok.com/build/agents-window/agent/tools/search.md)
- [Subagents (Agents Window)](https://docs.grok.com/build/agents-window/subagents.md)
- [Subagents (Terminal UI)](https://docs.grok.com/build/features/subagents.md)
- [Repo user guide: subagents](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md)
- [Settings reference (Terminal UI)](https://docs.grok.com/build/settings/reference.md)
- [Repo user guide: configuration](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md)
- [Ignore files reference (Agents Window)](https://docs.grok.com/build/agents-window/reference/ignore-file.md)
- [Repo user guide: sandbox](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md)
- [Headless and scripting](https://docs.grok.com/build/cli/headless-scripting.md)
- [CLI reference](https://docs.grok.com/build/cli/reference.md)
- [Repo user guide: headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md)
- [Advanced setup](https://code.claude.com/docs/en/setup)
- [Claude Code changelog](https://code.claude.com/docs/en/changelog)
- [Permissions](https://code.claude.com/docs/en/permissions)
- [Permission modes](https://code.claude.com/docs/en/permission-modes)
- [Authentication](https://code.claude.com/docs/en/authentication)
- [Environment variables](https://code.claude.com/docs/en/env-vars)
- [Data usage](https://code.claude.com/docs/en/data-usage)
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking)
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide)
- [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)
- [Thinking context and caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/context-and-caching)
- [Cache diagnostics - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)
- [Batch processing (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/batch-processing)
- [Create a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/create)
- [Retrieve a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/retrieve)
- [Retrieve Message Batch results (API reference)](https://platform.claude.com/docs/en/api/messages/batches/results)
- [SQLite FTS5 Extension](https://www.sqlite.org/fts5.html)
- [SQLite Release 3.55.0](https://www.sqlite.org/releaselog/current.html)
- [SQLite Release History](https://www.sqlite.org/changes.html)
- [SQLite Write-Ahead Logging (WAL-reset bug)](https://www.sqlite.org/wal.html)
- [Node.js API: SQLite (unversioned)](https://nodejs.org/api/sqlite.html)
- [Node.js 22.x API: SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html)
- [Node.js 24.x API: SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)
- [Node.js 22.16.0 release notes](https://nodejs.org/en/blog/release/v22.16.0)
- [Node.js 24.0.0 release notes](https://nodejs.org/en/blog/release/v24.0.0)
- [Node.js previous releases](https://nodejs.org/en/about/previous-releases)
- [Transformers.js documentation: index](https://huggingface.co/docs/transformers.js/index)
- [Transformers.js documentation: Installation](https://huggingface.co/docs/transformers.js/installation)
- [Transformers.js documentation: Server-side Inference in Node.js](https://huggingface.co/docs/transformers.js/tutorials/node)
- [Transformers.js API: env](https://huggingface.co/docs/transformers.js/api/env)
- [Transformers.js API: pipelines](https://huggingface.co/docs/transformers.js/api/pipelines)
- [Transformers.js API: tokenizers](https://huggingface.co/docs/transformers.js/api/tokenizers)
- [Transformers.js API: utils/hub](https://huggingface.co/docs/transformers.js/api/utils/hub)
- [Transformers.js API: ModelRegistry](https://huggingface.co/docs/transformers.js/api/utils/model_registry)
- [Transformers.js v4: Now Available on NPM!](https://huggingface.co/blog/transformersjs-v4)
- [Transformers.js v3 announcement](https://huggingface.co/blog/transformersjs-v3)
- [ONNX Runtime v1.30.0 Node.js README](https://github.com/microsoft/onnxruntime/blob/v1.30.0/js/node/README.md)
- [Get started with ONNX Runtime Node.js binding](https://onnxruntime.ai/docs/get-started/with-javascript/node.html)
- [onnxruntime-node README at v1.31.1](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/node/README.md)
- [onnxruntime-node README on main](https://raw.githubusercontent.com/microsoft/onnxruntime/main/js/node/README.md)
- [JS API: SessionOptions](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSession.SessionOptions.html)
- [JS API: InferenceSessionFactory](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSessionFactory.html)
- [ONNX Runtime Privacy.md (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/docs/Privacy.md)
- [ONNX Runtime Privacy.md (main)](https://raw.githubusercontent.com/microsoft/onnxruntime/main/docs/Privacy.md)
- [onnxruntime-web README (v1.31.1)](https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/js/web/README.md)
- [Thread management](https://onnxruntime.ai/docs/performance/tune-performance/threading.html)
- [Quantize ONNX models](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html)
- [ripgrep CHANGELOG](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/CHANGELOG.md)
- [ripgrep releases](https://github.com/BurntSushi/ripgrep/releases)
- [ripgrep User Guide](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md)
- [ripgrep README](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/README.md)
- [ripgrep man page template](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/doc/template.rg.1)
- [ripgrep 16.0.0 long help template](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/doc/template.long.help)
- [ripgrep 16.0.0 flag definitions (defs.rs)](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/defs.rs)
- [ripgrep FAQ](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/FAQ.md)
- [grep-printer JSON format](https://docs.rs/grep-printer/latest/grep_printer/struct.JSON.html)
- [microsoft/vscode-ripgrep README](https://raw.githubusercontent.com/microsoft/vscode-ripgrep/main/README.md)
- [Tree-sitter official documentation: introduction (bindings and parsers)](https://tree-sitter.github.io/tree-sitter/)
- [Tree-sitter docs: Basic parsing](https://tree-sitter.github.io/tree-sitter/using-parsers/2-basic-parsing.html)
- [Tree-sitter docs: Code navigation](https://tree-sitter.github.io/tree-sitter/4-code-navigation.html)
- [Tree-sitter docs: Predicates and directives](https://tree-sitter.github.io/tree-sitter/using-parsers/queries/3-predicates-and-directives.html)
- [web-tree-sitter README (v0.27.3)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.3/lib/binding_web/README.md)
- [web-tree-sitter README (master)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md)
- [git-log documentation (2.98.0)](https://git-scm.com/docs/git-log)
- [Git home page](https://git-scm.com/)
- [Git install: Windows](https://git-scm.com/install/windows)
- [Git install: macOS](https://git-scm.com/install/mac)
- [Git install: Linux](https://git-scm.com/install/linux)
- [git-config documentation (diff.renames, renameLimit, core.quotePath)](https://git-scm.com/docs/git-config)
- [git-diff documentation (-z, --name-status)](https://git-scm.com/docs/git-diff)
- [git-check-ignore documentation](https://git-scm.com/docs/git-check-ignore)
- [git-ls-files documentation](https://git-scm.com/docs/git-ls-files)
- [git-rev-parse documentation](https://git-scm.com/docs/git-rev-parse)
- [git command documentation (environment and options)](https://git-scm.com/docs/git)
- [pretty-formats documentation](https://git-scm.com/docs/pretty-formats)
- [Partial clone design notes](https://git-scm.com/docs/partial-clone)
- [gitsecurityboundary documentation](https://git-scm.com/docs/gitsecurityboundary)
- [Git BreakingChanges (planned Git 3.0)](https://git-scm.com/docs/BreakingChanges)
- [Node.js distribution index](https://nodejs.org/dist/index.json)
- [Download Node.js](https://nodejs.org/en/download)
- [File system API](https://nodejs.org/api/fs.html)
- [Child process API](https://nodejs.org/api/child_process.html)
- [Global objects (fetch, AbortSignal)](https://nodejs.org/api/globals.html)
- [Util API (parseArgs)](https://nodejs.org/api/util.html)
- [Deprecated APIs](https://nodejs.org/api/deprecations.html)
- [April 2024 security releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)
- [Node.js 26.0.0 release](https://nodejs.org/en/blog/release/v26.0.0)
- [Node.js 22.17.0 release](https://nodejs.org/en/blog/release/v22.17.0)
- [Migrating from v22 to v24](https://nodejs.org/en/blog/migrations/v22-to-v24)
- [Worker threads API](https://nodejs.org/api/worker_threads.html)
- [Modules: node:module API](https://nodejs.org/api/module.html)
- [Crypto API](https://nodejs.org/api/crypto.html)
- [Test runner API](https://nodejs.org/api/test.html)
- [Command-line API](https://nodejs.org/api/cli.html)
- [Grok Build desktop docs: Search](https://docs.grok.com/build/agents-window/agent/tools/search)
- [Grok Build desktop docs: Subagents](https://docs.grok.com/build/agents-window/subagents)
- [Grok Build terminal docs: Subagents](https://docs.grok.com/build/features/subagents)
- [Grok Build CLI launch post (2026-05-25)](https://grok.com/news/grok-build-cli)
- [Devin/Windsurf docs: Fast Context](https://docs.devin.ai/desktop/context-awareness/fast-context)
- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents)
- [Relace Fast Agentic Search agent documentation](https://docs.relace.ai/docs/fast-agentic-search/agent)
- [Contextual embeddings guide (Claude cookbook)](https://platform.claude.com/cookbook/capabilities-contextual-embeddings-guide)
- [minishlab/blink-code-16M-int8 model card](https://huggingface.co/minishlab/blink-code-16M-int8)
- [potion-code-16M-v2 model card](https://huggingface.co/minishlab/potion-code-16M-v2)
- [minishlab/shimmer model card](https://huggingface.co/minishlab/shimmer)
- [jina-embeddings-v2-base-code model card](https://huggingface.co/jinaai/jina-embeddings-v2-base-code)
- [nomic-ai/CodeRankEmbed model card](https://huggingface.co/nomic-ai/CodeRankEmbed)
- [onnx-community/embeddinggemma-2-ONNX](https://huggingface.co/onnx-community/embeddinggemma-2-ONNX)
- [jina-code-embeddings-0.5b model card](https://huggingface.co/jinaai/jina-code-embeddings-0.5b)
- [jina-reranker-v2-base-multilingual model card](https://huggingface.co/jinaai/jina-reranker-v2-base-multilingual)
- [christianengel/rerank-mini-32m model card](https://huggingface.co/christianengel/rerank-mini-32m)
- [cross-encoder/ms-marco-MiniLM-L6-v2 model card](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2)
- [gte-reranker-modernbert-base model card](https://huggingface.co/Alibaba-NLP/gte-reranker-modernbert-base)
- [npm registry: @huggingface/transformers latest](https://registry.npmjs.org/@huggingface/transformers/latest)
- [npm registry: onnxruntime-node 1.30.0](https://registry.npmjs.org/onnxruntime-node/1.30.0)
- [npm registry: onnxruntime-web latest](https://registry.npmjs.org/onnxruntime-web/latest)
- [npm registry: @huggingface/tokenizers latest](https://registry.npmjs.org/@huggingface/tokenizers/latest)
- [Elasticsearch reference: Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)
- [Git documentation: shallow](https://git-scm.com/docs/shallow)
- [Git 2.45.0 release notes](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.45.0.adoc)
- [Claude Code hooks reference](https://code.claude.com/docs/en/hooks)
- [OpenAI SDK compatibility (Claude Platform Docs)](https://platform.claude.com/docs/en/api/openai-sdk)

## Academic literature

- **OpenSpiel: A Framework for Reinforcement Learning in Games** (2019), cited 494x -- [link](https://doi.org/10.48550/arxiv.1908.09453) / [PDF](https://arxiv.org/pdf/1908.09453) _(via openalex)_
- **An Analysis of Fusion Functions for Hybrid Retrieval** (2023), cited 273x -- [link](https://doi.org/10.1145/3596512) / [PDF](https://dl.acm.org/doi/pdf/10.1145/3596512) _(via openalex)_
- **Document expansion for speech retrieval** (1999), cited 176x -- [link](https://doi.org/10.1145/312624.312645) / [PDF](https://dl.acm.org/doi/pdf/10.1145/312624.312645) _(via openalex)_
- **Query Expansion Based on Crowd Knowledge for Code Search** (2016), cited 172x -- [link](https://doi.org/10.1109/tsc.2016.2560165) / [PDF](https://arxiv.org/pdf/1703.01443) _(via openalex)_
- **LocAgent: Graph-Guided LLM Agents for Code Localization** (2025), cited 148x -- [link](https://doi.org/10.18653/v1/2025.acl-long.426) / [PDF](https://aclanthology.org/2025.acl-long.426.pdf) _(via openalex)_
- **RepoAudit: An Autonomous LLM-Agent for Repository-Level Code Auditing** (2025), cited 137x -- [link](https://doi.org/10.48550/arxiv.2501.18160) / [PDF](https://raw.githubusercontent.com/mlresearch/v267/main/assets/guo25n/guo25n.pdf) _(via openalex)_
- **When Do LLMs Need Retrieval Augmentation? Mitigating LLMs’ Overconfidence Helps Retrieval Augmentation** (2024), cited 98x -- [link](https://doi.org/10.18653/v1/2024.findings-acl.675) / [PDF](https://aclanthology.org/2024.findings-acl.675.pdf) _(via openalex)_
- **OrcaLoca: An LLM Agent Framework for Software Issue Localization** (2025), cited 90x -- [link](https://doi.org/10.48550/arxiv.2502.00350) / [PDF](https://raw.githubusercontent.com/mlresearch/v267/main/assets/yu25x/yu25x.pdf) _(via openalex)_

## Prior art

- [selimozten/nextgrep](https://github.com/selimozten/nextgrep) -- 0 stars, TypeScript, licence Apache-2.0. Open-source agentic code search. An LLM-powered subagent that finds code using multi-turn reasoning with parallel grep and file-read operations. No indexing, no embeddings — just an AI agent with ripgrep.
- [natemeton-hub/swe-graphbench](https://github.com/natemeton-hub/swe-graphbench) -- 0 stars, Python, licence Apache-2.0. Auditing and rebuilding code graphs for local SWE agents: stdlib graph builder, corrected graphs for the Gemma 4 Developer Agent tasks, symbol-level localization benchmark
- [LibreChat-AI/LibreChat](https://github.com/LibreChat-AI/LibreChat) -- 48634 stars, TypeScript, licence MIT. The open-source, self-hosted AI platform. Unified access to OpenAI, Claude, Gemini, DeepSeek, local models & more. Features Agents, Subagents, MCP, Skills, Artifacts, Code Interpreter, Web Search, Memory, Projects, Scheduled Chats, Agent Channels, multimodal chat, Voice & Image Generation, and secur...

**Patterns worth reusing**

**Prior art for `hfy find`** (from README excerpts and manifests only; I read no source code)

**Licences:** this repository is Apache-2.0. Copying from all three looks compatible if notices are kept.

**selimozten/nextgrep** (Apache-2.0 in the manifest, but the README says MIT; check `LICENSE` before copying)
- **Reuse:** parallel grep/read calls within a turn (up to 12), a hard turn cap, and file/line-range output. `ignore` and `fast-glob` are candidate libraries; it tests with Vitest.
- **Don't copy:**
  - Three sequential turns by default. Using your 1.3 s minimum, turns two and three add at least 2.6 s of the 5 s.
  - `cp`/`chmod` build scripts, which can break on Windows.
  - An HTTP API that takes `repoRoot` from the request (no authentication shown).
  - Configurable endpoints without consent checks, given your private-code rule.
- **Unproven:** its "2–6 s" and "high accuracy" are author claims; the excerpt shows no benchmark.

**natemeton-hub/swe-graphbench** (Apache-2.0; competition data has separate rules)
- **Reuse:**
  - Audit whether the right symbols are available before tuning ranking. This fits your 46 never-listed places.
  - Compare free baselines: BM25, symbol seeds, personalized PageRank and rank fusion (RRF).
  - Report Recall@k, Hit@k, MRR and bootstrap intervals.
  - Label graph edges by how they were resolved.
  - Count unmappable changes separately instead of dropping them.
- **Pitfalls:** released graphs missed definitions and whole commits. The builder is Python-only, and patch-derived answers aren't equivalent to question labels.

**LibreChat-AI/LibreChat** (MIT)
- Low relevance: isolated subagent contexts and pluggable reranking are the only useful ideas.
- Don't copy its platform stack, or send code to a separate hosted reranker.

**Gap:** none covers Grok Build or establishes a suitable local model. The spec needs separate research for both.

_Only weak matches for "code search subagent parallel grep"; also tried "code search subagent"._
_No repositories matched "local code embedding index Node.js ONNX"; retried as "local code embedding"._
_Only weak matches for "code localization agent benchmark"; also tried "code localization agent"._
_No GitHub token (OSA_GITHUB_TOKEN or GITHUB_TOKEN) is set: unauthenticated GitHub limits apply and code search was not used._

## Open uncertainties

- Official documentation: Claude Haiku 5.5 models and pricing: `api_surface`
- Official documentation: Claude Haiku 5.5 models and pricing: `pitfalls`
- Official documentation: Grok Build: `key_findings`
- Official documentation: Grok Build: `pitfalls`
- Official documentation: Claude Code headless mode: `recommendations`
- Official documentation: Claude Code headless mode: `pitfalls`
- Official documentation: Claude API prompt caching: `key_findings`
- Official documentation: Claude API Message Batches: `pitfalls`
- Official documentation: SQLite FTS5: `pitfalls`
- Official documentation: Transformers.js: `key_findings`
- Official documentation: Transformers.js: `pitfalls`
- Official documentation: ONNX Runtime for Node.js: `key_findings`
- Official documentation: ONNX Runtime for Node.js: `recommendations`
- Official documentation: ONNX Runtime for Node.js: `pitfalls`
- Official documentation: ripgrep: `summary`
- Official documentation: ripgrep: `key_findings`
- Official documentation: ripgrep: `recommendations`
- Official documentation: ripgrep: `pitfalls`
- Official documentation: tree-sitter: `key_findings`
- Official documentation: tree-sitter: `recommendations`
- Official documentation: tree-sitter: `pitfalls`
- Official documentation: Git log: `recommendations`
- Official documentation: Git log: `api_surface`
- Official documentation: Git log: `pitfalls`
- Official documentation: Node.js: `key_findings`
- Official documentation: Node.js: `pitfalls`
- Open-weight models trained to search code: `key_findings`
- Measured results on finding the right code places: `key_findings`
- Summaries and guessed questions written in advance: `key_findings`
- Small embedding and reranking models on a laptop with Node: `summary`
- Small embedding and reranking models on a laptop with Node: `key_findings`
- Several views, voting and rank fusion: `key_findings`
- Git co-change and later reads as search signals: `key_findings`
- Knowing when an answer is weak: `key_findings`
- Knowing when an answer is weak: `recommendations`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-opus-5-6) reviewed work written by claude-code (claude-sonnet-5-6): the same model family but a different capability class.). Verdict: **issues**.

I opened about 65 cited pages. The build-critical facts hold: Haiku 5.5 pricing and limits, API behaviour, Claude Code flags, and the package versions checked. Three claims conflict with their sources. The one that matters most is in the summaries section, which credits gains of +38.0% and +21.4% to fusing raw code with other representations; those figures belong to fusions without raw code, and fusing raw code lowered BM25 Hit@5 on SWE-bench Verified. The other two are the FTS5 AND/NOT precedence and the SWE-Explore gold definition. I found no planted instructions; the lines marked 'removed by OSA' are placeholders whose original text I could not review.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] arXiv 2607.11046: rank fusion of raw code with other representations helped BM25 in some combinations (up to +38.0% on one set and +21.4% on the other). -- In Table 4, +38.0% (Long Code Arena) and +21.4% (SWE-bench Verified) are for ROLESUM+TECSUM, which contains no raw code. Raw-code fusions are in Table 3: only +1.0% to +4.1% on Long Code Arena, and -1.2% to -18.9% on SWE-bench Verified. The +38.0% also does not reconcile with the table's own values (0.607 against 0.613 for TECSUM alone). This weakens the recommendation to join summaries to the raw-code index by rank fusion; the expected gain should be cut and the risk of a loss stated. (https://arxiv.org/html/2607.11046)
- [contradicted] SQLite FTS5 pitfall: 'AND binds tighter than NOT'. -- True only for the implicit (whitespace) AND. For explicit operators the docs give NOT the tightest binding, then AND, then OR. A query builder that emits explicit AND/NOT from this line would group terms wrongly. The adjoining statement that '(a OR b) c' is a syntax error is correct. (https://www.sqlite.org/fts5.html)
- [contradicted] SWE-Explore: gold is the lines read by at least two successful agent runs, then refined and audited. -- Minor. Each instance needs at least two successful trajectories, but the core is the intersection of what they read, followed by LLM promotion of some optional reads and a manual audit. The report's wording describes a looser rule. (https://arxiv.org/html/2606.07297v1)
- [unverifiable] Workspace-level prompt-cache isolation dates from 2026-02-05 [uncertain]. -- The portion of the caching page I read confirms workspace isolation but gives no date, and the release-notes text I could read did not reach February 2026. (https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [unverifiable] Claude Code v2.1.348: -p stops before a Claude plan's chat continues on a Console API key. -- Not found in the part of the changelog I could read (the first 100,000 of about 1.76M characters). Low impact on one-shot calls. (https://code.claude.com/docs/en/changelog)
- [unverifiable] Whether MAX_THINKING_TOKENS=0 has any effect on Haiku 5.5 in Claude Code is unclear [uncertain]. -- The docs pull both ways: the env-vars page names MAX_THINKING_TOKENS=0 as the way to disable thinking on the Anthropic API, while the model page says thinking cannot be turned off on Haiku 5.5. The uncertain mark is right; test it. (https://code.claude.com/docs/en/env-vars)
- [unverifiable] arXiv 2611.20455: one Qwen3-8B generation took about 1.5 s. -- No generation latency appeared in the first 100,000 characters; the remaining roughly 79,000 were not read. (https://arxiv.org/html/2611.20455v1)
- [unverifiable] The npm onnxruntime-node binaries themselves send telemetry by default [uncertain]. -- Privacy.md says telemetry is on by default in official builds, and issue #34322 says official Linux and macOS packages have sent it since 1.29. Neither passage I read names the npm Node package. The report's proposed network-capture test is the right check. (https://github.com/microsoft/onnxruntime/issues/34322)
- [unverifiable] Node v22.24.0, v24.24.0 and v26.15.1 bundle SQLite 3.54.1. -- I did not open the tagged sqlite3.h files. SQLite 3.54.1 (2026-10-16) does exist and predates those Node releases, so the claim is plausible. (https://www.sqlite.org/changes.html)
