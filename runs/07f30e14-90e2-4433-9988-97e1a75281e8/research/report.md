# Research report -- Cutting the money cost of a finished coding job by 75 percent with a cheap reading model, a hash-keyed index, short conversations restarted from a ru [OSA: truncated, the planner wrote 276 characters]

Generated 2026-12-25T10:07:03.450Z by OSA. Researched by claude-code using its built-in web search. Time range: January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Anthropic API prompt caching
*Find the OFFICIAL documentation for "Anthropic API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Anthropic prompt caching is a generally available Messages API feature, enabled with `cache_control` (one top-level field, or up to 4 block breakpoints), with 5-minute and 1-hour lifetimes and cache counts reported in every response's `usage`. For this build, price each recorded request from its own model and its 5m/1h write fields, because the store-to-read ratio is not always 40: on Claude Opus 5.6 and Sonnet 5.6 it is 40 for 1-hour storage and 25 for 5-minute storage. Caches are per model and match exact prefixes, and on the newest models editing earlier history can also cause a 400 error, so restart into a new conversation or append, and do not rewrite history.

**Key findings**
- Enabling: top-level `cache_control: {"type":"ephemeral"}` (automatic caching, launched 19 February 2026) or `cache_control` on content blocks, up to 4 breakpoints; automatic caching uses one slot. `ephemeral` is the only type, and `ttl` is "5m" (default) or "1h". The 1-hour option has needed no beta header since 13 August 2025.
- Price multipliers on base input: 5-minute write 1.25x, 1-hour write 2x, read 0.1x by default, 0.05x on Opus 5.6/5.5 and Sonnet 5.6/5.5, and 0.025x on Fable and Mythos 5.1/5.2.
- USD per million tokens (input / 5m write / 1h write / read / output): Opus 5.6 = 4 / 5 / 8 / 0.20 / 20; Sonnet 5.6 = 2 / 2.50 / 4 / 0.10 / 10; Haiku 5.5 up to 100K prompt = 0.10 / 0.125 / 0.20 / 0.01 / 0.50; Haiku 5.5 over 100K = 0.50 / 0.625 / 1 / 0.05 / 2.50; Haiku 4.5 = 1 / 1.25 / 2 / 0.10 / 5.
- Derived from that table, 1h-write divided by read is 40 on Opus 5.6 and Sonnet 5.6, 80 on Fable 5.2, 20 on Opus 5 and 20 on Haiku 5.5. With 5-minute writes, Opus 5.6 and Sonnet 5.6 give 25.
- The Sonnet 5.5 cache read price fell from $0.20 to $0.10 per million tokens on 7 October 2026, so prices in older records or notes can be stale.
- A Haiku 5.5 request whose prompt is over 100,000 tokens pays the higher rates. Prompt length includes cache reads and cache writes, and each request is priced on its own.
- Renewal: each cache hit refreshes the entry at the read price. The lifetime is counted from the start of the request, not the end of the response, so generation time uses it up. There is no manual way to clear the cache.
- A cache entry becomes available only after the first response starts, so parallel helpers with a shared prefix do not hit unless the first is allowed to start before the rest are sent.
- Lookback: the API checks at most 20 block positions per breakpoint, and writes happen only at breakpoints. A run of consecutive tool_use blocks, or of tool_result blocks, counts as one position.
- Minimum cacheable length: 512 tokens for Opus 5.x, Sonnet 5.5/5.6, Haiku 5.5 and Fable 5.x; 1,024 for Sonnet 5, Sonnet 4.6 and Opus 4.8; 4,096 for Haiku 4.5 and Opus 4.6/4.5. Shorter prompts are silently not cached.
- Invalidation follows tools, then system, then messages. Changing tool definitions invalidates everything. Changing tool_choice or images affects message blocks. Thinking or effort changes can invalidate more, depending on the model. Each model has its own cache.
- Usage fields: total input = `input_tokens` + `cache_read_input_tokens` + `cache_creation_input_tokens`, where `input_tokens` is only what follows the last breakpoint. `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens` split the writes by lifetime.
- Server-side compaction is beta (header `compact-2026-01-12`, default trigger 150,000 input tokens, minimum 50,000). Top-level usage excludes the compaction step, so billed tokens are the sum of `usage.iterations`.
- Pre-warming: a request with `max_tokens: 0` writes the cache with no output tokens billed. It is rejected with streaming, extended thinking, structured outputs, tool_choice `tool` or `any`, and inside batches.
- Scope: organisations never share caches. The Claude API, Claude Platform on AWS and Microsoft Foundry also isolate by workspace, while Amazon Bedrock and Google-managed Google Cloud isolate by organisation only.
- Cache diagnostics left beta on 23 September 2026. Sending `diagnostics: {"previous_message_id": ...}` returns where the prefix diverged: model_changed, system_changed, tools_changed or messages_changed, plus previous_message_not_found or unavailable.
- Claude Code with an API key or cloud provider uses a 5-minute lifetime for both the main conversation and helpers. On a subscription within plan limits the main conversation gets 1 hour and helpers still get 5 minutes by default.
- A Claude Code helper (subagent) starts its own conversation and cache and does not read the leader's on its first request. A fork inherits the leader's system prompt, tools and history and does read the leader's cache. Inference for question 5: because caches are per model, a fork only gets that cheap read if it stays on the leader's model.
- US-only inference (`inference_geo: "us"`) multiplies every token price, including cache writes and reads, by 1.1. Fast mode has its own higher base prices and a separate cache. Batch halves prices and stacks with caching.

**Recommendations**
- Compute the restart threshold from the price table as write price divided by read price for the lifetime actually used: `ephemeral_1h_input_tokens` implies the 1h write price, 5m implies the 5m price. State that 40 is the value for 1-hour storage on Opus 5.6 and Sonnet 5.6 only.
- In the replay, price every request from its recorded model using input_tokens, cache_read_input_tokens, both cache_creation TTL fields and output_tokens. Where `usage.iterations` exists, sum it instead of using the top-level totals.
- Apply the Haiku 5.5 tier per request from total input (all three input fields). Keep helper prompts under 100,000 tokens.
- Price pauses against the TTL measured from the previous request's start. Compare three options separately: a 5m entry left to expire and rewritten, a 1h entry, and keep-alive reads. By list-price arithmetic on Opus 5.6, about 25 reads of the same prefix cost as much as one 5-minute rewrite, and 15 reads cost as much as the extra paid for 1h over 5m.
- Set the helper lifetime explicitly and record it (`CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` or `subagentPromptCacheTtl`, and `promptCacheTtl` for the main conversation). Use the same settings in all three test arms so TTL is not a hidden variable.
- Cut command and test output before it first enters the history. Keep system and tools fixed, append new instructions as messages, and restart into a fresh conversation; do not edit or trim earlier turns in place.
- Keep model, effort, thinking, speed and tool list fixed within each arm. Treat a model change as a full uncached re-read and re-write of the prefix.
- For helpers launched in parallel with a shared prefix, let the first response start before sending the rest, or price each of them as paying its own write.
- Take test costs from the provider's usage records including cache writes. Do not treat `input_tokens` alone as total input, and report the token fields beside the money.
- For the design to work with any provider, put the price table (input, write price by lifetime, read, output, long-prompt tier) and the usage-field mapping in data, not in code. Breakpoints, TTL names and diagnostics are Anthropic-specific.
- If calling the API directly, use Node 22's built-in fetch with `anthropic-version: 2026-10-21` and send no temperature, top_p or top_k. The official TypeScript SDK is optional.

**current version:** Prompt caching is generally available on the Messages API and has no version of its own. The current API version header is `anthropic-version: 2026-10-21`, and the latest TypeScript SDK on npm (`@anthropic-ai/sdk`) is 1.25.0.

**api surface**
- POST https://api.anthropic.com/v1/messages with headers `x-api-key`, `anthropic-version: 2026-10-21`, `content-type: application/json`
- Top-level `cache_control: {"type":"ephemeral","ttl":"5m"|"1h"}` (automatic caching)
- Block-level `cache_control` on tools, system and message content blocks (up to 4 breakpoints)
- Response `usage.input_tokens`, `usage.cache_read_input_tokens`, `usage.cache_creation_input_tokens`, `usage.output_tokens`
- Response `usage.cache_creation.ephemeral_5m_input_tokens` and `usage.cache_creation.ephemeral_1h_input_tokens`
- Response `usage.iterations[]` (only when server-side compaction beta is used)
- Optional `diagnostics: {"previous_message_id": null|"msg_..."}` returning `diagnostics.cache_miss_reason`
- Optional `max_tokens: 0` pre-warm request
- Claude Code settings `promptCacheTtl` and `subagentPromptCacheTtl`; env `CLAUDE_CODE_PROMPT_CACHE_TTL`, `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`, `FORCE_PROMPT_CACHING_5M`, `DISABLE_PROMPT_CACHING` (the TTL settings need v2.1.242 or later)
- `claude -p "..." --output-format json`, then read `usage.cache_creation` to confirm which TTL was used

**pitfalls**
- API version 2026-10-21 removes temperature, top_p and top_k (400 on every model), and rejects document blocks placed directly in assistant messages and non-empty citations on user text blocks.
- Since 1 May 2025, `cache_control` for tool results belongs on the parent `tool_result` block; on other nested blocks it causes a validation error.
- Opus 5.6 and Sonnet 5.6 return a 400 when thinking blocks are sent back after system, tools or earlier messages changed. Haiku 5.5 may return a 400, or may accept the request and bill the blocks.
- A breakpoint placed on content that changes every request (timestamp, incoming message) writes a new entry each time and never hits.
- A conversation that grows 20 or more blocks past the last write misses the cache unless an extra breakpoint is added.
- Prompts under the model's minimum length are not cached and no error is returned; both cache fields read 0.
- In mixed-TTL requests, 1-hour entries must come before 5-minute entries. A block TTL that conflicts with the automatic breakpoint's TTL returns a 400.
- A read of a 5-minute entry renews it for 5 minutes, even if the request asks for 1 hour.
- Automatic caching is not available on Amazon Bedrock `bedrock-runtime`, which returns a 400 for top-level `cache_control`.
- Gateways or proxies that strip `cache_control` can return success while the whole history bills as uncached input.
- Claude Code on usage credits or an API key drops to a 5-minute main-conversation lifetime, so recorded sessions can mix 5m and 1h writes.
- Compaction replaces the history, so the next request cannot reuse the old conversation prefix. After the lifetime has passed, the summarising request itself re-reads the history uncached.
- Claude 4.7 and later models use a tokenizer that produces about 30% more tokens for the same text than earlier models, so token counts are not comparable across that line.
- Server tool results such as web search are cached automatically and can show 5-minute writes that were not requested.

*As of: 2026-12-25 (official pages opened on this date; API version 2026-10-21)*

**Sources**
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "A cache entry becomes available only after the first response starts. To get cache hits on parallel requests, wait for the first response before you send the rest."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices. A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [Release notes - Claude Platform Docs](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We've lowered the price of prompt cache reads on Claude Sonnet 5.5 from $0.20 USD to $0.10 USD per million tokens"
- [Cache diagnostics - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "the beginning of your prompt is byte-for-byte identical to a recent request. A reordered tool, a timestamp interpolated into your system prompt, or an edit to an earlier message can silently invalidate the cache."
- [Prefix checks on thinking blocks - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks) (official-docs) -- "A prefix check fails if `system`, `tools`, or an earlier message changed after Claude produced a block."
- [Compaction at a token threshold - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold) (official-docs) -- ""iterations": [{ "type": "compaction", "input_tokens": 180000, "output_tokens": 3500 }, { "type": "message", "input_tokens": 23000, "output_tokens": 1000 }]"
- [API versions - Claude Platform Docs](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [How Claude Code uses prompt caching - Claude Code Docs](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "A subagent starts its own conversation with its own system prompt and tool set, separate from the parent's. Its first request doesn't read the parent's cache"
- [npm registry: @anthropic-ai/sdk latest](https://registry.npmjs.org/@anthropic-ai/sdk/latest) (other) -- "Version: 1.25.0"


### Official documentation: Anthropic API pricing
*Find the OFFICIAL documentation for "Anthropic API pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Anthropic's official pricing page (platform.claude.com/docs/en/about-claude/pricing), read 2026-12-25, prices each request by model across base input, 5-minute cache write, 1-hour cache write, cache read and output, and Claude Haiku 5.5 costs 5 times more on prompts over 100,000 tokens. Nothing is installed: caching is enabled with `cache_control`, and cost for this build should come from the per-request `usage` fields priced from a dated copy of the table. The restart rule's factor of 40 is not universal: it equals 1-hour write price over read price on Opus 5.6/5.5 and Sonnet 5.6/5.5, while the 5-minute ratio on those models is 25.

**Key findings**
- Prices in USD per MTok, listed as base input / 5m write / 1h write / cache read / output. Fable 5.2: 8 / 10 / 16 / 0.20 / 40. Fable 5.1 and Fable 5: 10 / 12.50 / 20 / output 50, with read 0.25 on 5.1 and 1.00 on 5. Opus 5.6 and 5.5: 4 / 5 / 8 / 0.20 / 20. Opus 5, 4.8, 4.7, 4.6 and 4.5: 5 / 6.25 / 10 / 0.50 / 25.
- More prices in the same order. Sonnet 5.6 and 5.5: 2 / 2.50 / 4 / 0.10 / 10. Sonnet 5: 2 / 2.50 / 4 / 0.20 / 10. Sonnet 4.6: 3 / 3.75 / 6 / 0.30 / 15. Haiku 4.5: 1 / 1.25 / 2 / 0.10 / 5.
- Haiku 5.5 with prompts up to 100,000 tokens: 0.10 / 0.125 / 0.20 / 0.01 / 0.50. Over 100,000: 0.50 / 0.625 / 1.00 / 0.05 / 2.50. Prompt length includes cache reads and writes, and each request is priced on its own.
- Multipliers: 5m write is 1.25x base input and 1h write is 2x. Cache read is 0.025x on Fable and Mythos 5.1 and 5.2, 0.05x on Opus 5.5/5.6 and Sonnet 5.5/5.6, and 0.1x on all other models.
- Store price over read price, computed here from the table (5m / 1h): Opus 5.6/5.5 and Sonnet 5.6/5.5 = 25 / 40. Fable 5.2 and 5.1 = 50 / 80. Haiku 5.5, Haiku 4.5, Sonnet 5, Sonnet 4.6 and Opus 4.5 to 5 = 12.5 / 20.
- Cache lifetime is 5 minutes by default, or 1 hour with `"ttl":"1h"`. A hit refreshes it at the read price. The lifetime is measured from the start of the request, so generation time counts against it.
- Caching limits: at most 4 explicit breakpoints and a 20-position lookback. The minimum cacheable prefix is 512 tokens on Opus 5.x, Sonnet 5.5/5.6, Fable 5.x and Haiku 5.5, 1,024 on Sonnet 4.6 and 5, and 4,096 on Haiku 4.5. Shorter prompts run uncached without an error.
- A request with `max_tokens: 0` writes or warms the cache and bills no output tokens. It is rejected with streaming, extended thinking, structured outputs, forced tool_choice or inside batches. An uncached prefix is still charged as a cache write.
- Each model has its own cache. Invalidators include tool definition changes, edits to the cached prefix, and speed changes. Thinking or effort changes invalidate messages and on some models more. Claude Code says Fable 5.1+, Opus 5.5+, Sonnet 5.5+ and Haiku 5.5 can keep the cache across effort changes on API key or subscription setups.
- Usage fields: total input = `cache_read_input_tokens + cache_creation_input_tokens + input_tokens`. `input_tokens` covers only what follows the last breakpoint. `cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens` split writes by lifetime.
- On-demand compaction (beta `compact-2026-09-04`) is billed like any request. Top-level `input_tokens` and `output_tokens` are zero, and the cost appears in `usage.iterations`.
- Claude Code `total_cost_usd` and `costUSD` are client-side estimates from a bundled price table, not billing data. `usage` excludes subagents, while `total_cost_usd` and `modelUsage` include them.
- In the Agent SDK, assistant messages from one API response share an ID and must be counted once. Their per-step `output_tokens` is a placeholder; real output totals are on the result message.
- Claude Code default cache lifetime with an API key or cloud provider is 5 minutes for both the main conversation and subagents. On a subscription within plan limits the main conversation gets 1 hour and subagents 5 minutes. `promptCacheTtl` and `subagentPromptCacheTtl` override this (v2.1.242+).
- Claude Code subagent model order: per-invocation `model`, then the definition's `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. Setting that variable alone does not change built-in Explore or Plan. Adding `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) overrides definitions.
- A non-fork subagent has its own cache and does not read the parent's on its first request. A fork inherits system prompt, tools, history and model, and shares the parent's prompt cache. Fork mode is on by default from v2.1.302.
- The Usage and Cost API (`/v1/organizations/usage_report/messages` and `/v1/organizations/cost_report`) has been legacy since 2026-10-29. It needs Admin API credentials, which an individual Console account cannot create without first setting up an organization. Usage appears after about 30 minutes and cost buckets are daily only. The replacement Analytics API is in beta.
- Other modifiers: Batch API is 50% off input and output. `inference_geo:"us"` is 1.1x on all token categories for 4.6+ models. Fast mode on Opus 5.6/5.5 is $8 input and $40 output. Web search is $10 per 1,000 searches.
- Fixed overhead per request: the tool-use system prompt is 285 tokens on Opus 5.6 and Sonnet 5.6 (tool_choice auto or none) and 286 on Haiku 5.5. On 4.7+ models the bash tool adds 325 tokens and the text editor tool 974.
- Claude 4.7 and later models use a newer tokenizer that produces about 30% more tokens for the same text than earlier models.
- Current API IDs are `claude-opus-5-6` and `claude-sonnet-5-6` (released 2026-12-21), `claude-fable-5-2` (2026-11-09) and `claude-haiku-5-5` (2026-10-07). All have a 1M context window and 128K max output.

**Recommendations**
- Store the price table as dated data keyed by model ID, with five prices per tier, the long-prompt threshold and the source URL. Do not hard-code multipliers, because cache read differs by model.
- In the restart formula, derive the factor from the table as write price over read price for the lifetime actually recorded. State that 40 is the 1h-write case on Opus 5.5/5.6 and Sonnet 5.5/5.6, and show the 5m case (25) and the cheap model's ratios beside it.
- Price each recorded request from its own model, lifetime split, speed, inference_geo and date. Report which price table was used, since Sonnet 5.5's cache read fell from $0.20 to $0.10 on 2026-10-07.
- Keep every Haiku 5.5 reader request at or under 100,000 total prompt tokens, or price it at the higher tier. Apply the threshold per request, never to session totals.
- In the paid test, set the model for every helper explicitly and record `modelUsage` per model, so built-in Explore, Plan or forked helpers cannot silently run on the strong model. Consider turning fork mode off (`CLAUDE_CODE_FORK_SUBAGENT=0`) and pin the Claude Code version.
- Fix the cache lifetime to the same value in all three test arms, control idle and automatic compaction, and record them as test conditions.
- Use provider `usage` records as the cost source and treat `total_cost_usd` as a cross-check. Where an organization exists, reconcile with the cost report using one API key or workspace per arm.
- Check the prices in EVIDENCE.md line by line against the values above. This research had no access to local files, so no confirmed or different marks are assigned here. The claude.com/pricing API section could not be read because the fetched page was truncated before it.
- Keep the replay provider-neutral: record base input, cache write, cache read and output prices, plus lifetime and tier rules per provider, and treat Anthropic field names as one adapter.
- Restart with a fresh conversation rather than editing earlier turns. On Opus 5.6, edited history sent back with thinking blocks returns a 400 error by default.

**current version:** Claude API version `anthropic-version: 2026-10-21`. The pricing page has no version number of its own and was read on 2026-12-25.

**api surface**
- POST /v1/messages with headers `anthropic-version: 2026-10-21` and `x-api-key`
- `cache_control: {"type":"ephemeral","ttl":"5m"|"1h"}`, top-level (automatic) or on individual content blocks
- `max_tokens: 0` pre-warm request
- Response `usage`: `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `inference_geo`, `iterations`
- Request `diagnostics` object with `previous_message_id` (cache diagnostics, out of beta 2026-09-23)
- Model IDs: `claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-fable-5-2`
- Claude Code or Agent SDK result: `total_cost_usd` (estimate), `modelUsage.{inputTokens,outputTokens,cacheReadInputTokens,cacheCreationInputTokens,costUSD,costBasis}`; `claude -p ... --output-format json`
- Claude Code settings: subagent frontmatter `model`, `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `promptCacheTtl`, `subagentPromptCacheTtl`, `CLAUDE_CODE_FORK_SUBAGENT`, `idleCompaction`
- Optional reconciliation (Admin credentials): GET /v1/organizations/usage_report/messages and /v1/organizations/cost_report (legacy), or /v1/organizations/analytics/usage and /cost (beta header `analytics-usage-cost-2026-08-24`)

**pitfalls**
- API version 2026-10-21 removes `temperature`, `top_p` and `top_k`; sending any of them returns 400 on every model. New SDK and CLI versions also carry other breaking changes and moved from MIT to Apache 2.0.
- Opus 5.6 returns 400 by default when earlier system prompt, tools or messages are edited and thinking blocks are sent back. Its thinking blocks are dropped when the history goes to another model.
- Haiku 5.5 rejects manual `budget_tokens`, sampling parameters and assistant prefill, so code written for Haiku 4.5 can break.
- Crossing 100,000 prompt tokens on Haiku 5.5 makes the whole request 5x more expensive, cached tokens included.
- Summing only top-level usage misses compaction cost, and summing only `usage` in Claude Code misses subagents.
- Counting every assistant message double-counts parallel tool calls, and per-step output tokens understate real output. Whether on-disk session transcripts carry the same placeholder output counts is [uncertain]; check this before the replay relies on transcript output tokens.
- Token counts from models before 4.7 are not comparable with 4.7+ counts for the same text (about 30% difference).
- Prices and models changed often in late 2026: cache reads were cut on 2026-09-01 (Fable 5.1) and 2026-10-07 (Sonnet 5.5), and Sonnet 5's planned rise to $3/$15 was cancelled.
- Sonnet 4.5 was retired on the Claude API on 2026-11-30, and Opus 4.5 retires on 2027-01-22.
- Helpers start with a cold cache of their own and pay cache writes, so their setup cost belongs in the cheap-model bill, or in the strong-model bill for the same-model arm.
- Claude Code also makes requests outside the main loop (compaction, session titles, prompt suggestions, subagents). Include them in cost per job.

*As of: 2026-12-25 (official pages read on this date; latest releases seen are Claude Opus 5.6 and Sonnet 5.6, 2026-12-21)*

**Sources**
- [Pricing - Claude API docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [Prompt caching - Claude API docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "The lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response."
- [Models overview - Claude API docs](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "Every Claude model ID is a pinned snapshot, including the dateless IDs used from the 4.6 generation on."
- [API versions - Claude API docs](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [Release notes overview - Claude Platform](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We've lowered the price of prompt cache reads on Claude Sonnet 5.5 from $0.20 USD to $0.10 USD per million tokens"
- [Create a Message - API reference](https://platform.claude.com/docs/en/api/messages/create) (official-docs) -- "ttl: optional "5m" or "1h""
- [What's new in Claude Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6) (official-docs) -- "On Claude Opus 5.6, a Messages API request that fails this check returns a "bound to a different conversation" 400 error by default."
- [Claude Opus 5.6 model page](https://platform.claude.com/docs/en/models/opus-5-6/overview) (official-docs) -- "Released December 21, 2026."
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand) (official-docs) -- "To count what a conversation consumed, sum across `usage.iterations`, not the top-level fields."
- [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction) (official-docs) -- "Compaction replaces the older turns of a conversation with a summary that Claude writes on the server"
- [Usage and Cost API (legacy)](https://platform.claude.com/docs/en/manage-claude/usage-cost-api) (official-docs) -- "Usage data typically appears within about 30 minutes after an API request completes, though delays can be longer."
- [Claude Code: Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Claude Code: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Claude Code computes the dollar figure locally from token counts at list price"
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Because a fork's system prompt and tool definitions are identical to the parent, its first request reuses the parent's prompt cache."


### Official documentation: Anthropic API usage and cost reporting
*Find the OFFICIAL documentation for "Anthropic API usage and cost reporting": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

For this build, take cost from the per-request `usage` object that the Messages API returns for every model, leader and helpers alike, priced with a dated price table, then reconcile each test arm against Anthropic's organization usage and cost reports under its own API key or workspace. The current API version is `2026-10-21`. The older `usage_report` and `cost_report` endpoints are legacy but still supported, and their replacement, the Usage and Cost Analytics API, has been in beta since 2026-10-29. Claude Code and Agent SDK dollar figures are client-side estimates, and the local transcript format is internal and can change between releases, so the replay needs a version-checked parser and must not treat either as the bill.

**Key findings**
- API version: `2026-10-21` (released 2026-10-21), sent in the `anthropic-version` header. It removes `temperature`, `top_p` and `top_k` (400 error on every model). SDKs that send it by default start at Python 2.0.0 and TypeScript 1.0.0.
- Messages `usage` fields: `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `output_tokens`, `output_tokens_details.thinking_tokens`, `server_tool_use.{web_search_requests,web_fetch_requests}`, `service_tier`, `speed`, `inference_geo`.
- Total input = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`. `output_tokens` is the inclusive billed total, so thinking tokens must not be added again.
- Legacy endpoints: `GET /v1/organizations/usage_report/messages` (buckets `1m`, `1h`, `1d`; at most 1440, 168 and 31 buckets per page) and `GET /v1/organizations/cost_report` (daily only; USD as decimal strings in cents; grouped by workspace or description). Usage typically appears within about 30 minutes.
- Analytics endpoints (beta): `GET /v1/organizations/analytics/usage` and `/analytics/cost`, with header `anthropic-beta: analytics-usage-cost-2026-08-24`. Data typically refreshes within 4 hours and can take up to 24. `starting_at` must be on or after 2026-01-01 and within the last 365 days, with at most 31 days per request. The cost endpoint accepts every filter and `1m` or `1h` buckets, and rows carry `amount` and `list_amount`.
- Both report APIs need an Admin API credential. An individual Console account cannot create an Admin API key until it sets up an organization, and the Admin API is not available on the claude.ai Team plan.
- Prices per MTok as input / 5m write / 1h write / cache read / output. Opus 5.6: $4 / $5 / $8 / $0.20 / $20. Sonnet 5.6: $2 / $2.50 / $4 / $0.10 / $10.
- Haiku 5.5, prompts up to 100,000 tokens: $0.10 / $0.125 / $0.20 / $0.01 / $0.50. Over 100,000 tokens: $0.50 / $0.625 / $1 / $0.05 / $2.50. Prompt length counts all input, including cache reads and writes, and each request is priced on its own.
- Arithmetic from the price table: the write-to-read ratio on Opus 5.6 and Sonnet 5.6 is 40 for 1-hour writes ($8/$0.20, $4/$0.10) and 25 for 5-minute writes. A factor of 40 therefore holds only for 1-hour storage on these models.
- A cache entry's lifetime is measured from the start of the request that writes or reads it, not from the end of the response. Reading an entry refreshes it at no extra cost beyond the read price.
- Multipliers and fees: Batch is 50 percent off input and output; `inference_geo: "us"` is 1.1x on all token categories for Claude 4.6 and later; web search is $10 per 1,000 searches; fast mode on Opus 5.6 is $8 input and $40 output.
- Claude Code telemetry is enabled with `CLAUDE_CODE_ENABLE_TELEMETRY=1`. `claude_code.token.usage` has types `input`, `output`, `cacheRead`, `cacheCreation`. Cost and token counters carry `model`, `query_source` (`main`, `subagent`, `auxiliary` and two plugin values) and `agent.name`.
- The `claude_code.api_request` event carries `request_id`, `model`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `cost_usd` (estimated) and `query_source`. The attribute list read shows no 5m/1h split of cache writes.
- Agent SDK: `total_cost_usd` and `modelUsage` include subagents, while result `usage` excludes them. Parallel tool calls produce several assistant messages with one `id` and identical usage, so count each id once.
- Claude Code stores transcripts as JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`, deleted after 30 days by default (`cleanupPeriodDays`). The docs call the entry format internal and say scripts that parse it can break on any release.
- Cache diagnostics is stable: send `diagnostics: {previous_message_id}` on every turn. It reports reasons such as `model_changed`, `system_changed`, `tools_changed` and `messages_changed`. It is available on the Claude API and on Anthropic-managed Google Cloud.

**Recommendations**
- Make the primary record one row per API response: response id, model, the full `usage` object including the 5m/1h split, request start time, role (leader or helper) and session id. Store the price table with its access date beside it, and compute money per request.
- Keep the record provider-neutral: uncached input, cache write by lifetime, cache read, output, per-request fees, and a price tier chosen by prompt length. Each provider then needs only an adapter and a price table.
- Give each paid-test arm its own API key, or its own workspace if the legacy cost report is used, since it groups only by workspace or description. Reconcile after at least 24 hours with the analytics endpoints, grouped by model and token type, and report the gap between computed and reported money.
- If no Admin credential is available, say so in the spec and use the per-response `usage` objects as the provider's usage record. Do not substitute `total_cost_usd` as the authoritative figure.
- In the replay, read only the fields you need, record the Claude Code version of each log, and fail loudly on unknown or missing fields. Do not fill them with zero.
- Check output token counts in recorded logs before the replay relies on them. Where only placeholders exist, mark output cost as not measured or take it from result-level `modelUsage`.
- Apply the Haiku 5.5 100,000-token tier per request, using total input. Keep helpers under that size or price them at the higher tier, which is five times the lower one.
- Parametrize the restart factor as write price for the cache lifetime actually used divided by read price, rather than hard-coding 40.
- Use `--output-format json` or the SDK result for per-run estimates and `--max-budget-usd` as a soft spending cap. Also set a workspace spend limit in the Console as a provider-side cap.
- Call the report endpoints with Node 22's built-in `fetch`, so no dependency is needed. Keep the Admin key out of the repository and logs.
- Do not set `temperature`, `top_p` or `top_k` in the test harness. Rely on repeats to measure run-to-run variance.

**current version:** Claude API `anthropic-version: 2026-10-21`. Usage and Cost Analytics API in beta (`analytics-usage-cost-2026-08-24`). Usage and Cost API legacy but supported. No single Claude Code version was checked as current [uncertain].

**api surface**
- POST /v1/messages: response `id`, `model`, `usage.*` (on streams, `message_start` and the cumulative `message_delta` usage)
- Request option `diagnostics: {"previous_message_id": <id|null>}`; response `diagnostics.cache_miss_reason.type`
- GET /v1/organizations/analytics/usage and /v1/organizations/analytics/cost with `starting_at`, `ending_at`, `time_bucket_width`, `group_by[]` (model, cost_type, token_type, context_window, service_tier, inference_geo, speed, workspace_id, actor), `api_key_ids[]`, `workspace_ids[]`, `limit` (1 to 1000), `page`; header `anthropic-beta: analytics-usage-cost-2026-08-24`
- Fallback (legacy): GET /v1/organizations/usage_report/messages with `group_by[]` including `api_key_id`, `workspace_id`, `model`; response `uncached_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `cache_read_input_tokens`, `output_tokens`
- Fallback (legacy): GET /v1/organizations/cost_report with `group_by[]=workspace_id` and `group_by[]=description`
- Headers: `x-api-key` (Admin key for reports), `anthropic-version: 2026-10-21`; pagination via `has_more` and `next_page`
- `claude -p --output-format json`: `total_cost_usd`, `modelUsage`, `session_id`, `is_error`; flags `--max-budget-usd`, `--agents`, `--bare`
- Claude Code telemetry: `CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_METRICS_EXPORTER=console|otlp`, `OTEL_LOGS_EXPORTER=console|otlp`; event `claude_code.api_request`
- Cache lifetime controls: `CLAUDE_CODE_PROMPT_CACHE_TTL` (main conversation) and `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (helpers), each `5m` or `1h`

**pitfalls**
- Per-step `output_tokens` on Agent SDK assistant messages is a placeholder taken at `message_start`; the real count is on the result. Whether transcript JSONL files store the same placeholder is not stated in the pages read [uncertain], so check this before the replay.
- The transcript format is internal and changes between versions. Logs older than the 30-day default retention may already be deleted.
- Result `usage` excludes subagents, so use `modelUsage`. Resumed sessions report the whole session's spend, so summing results double-counts. `/clear` resets the running totals, which matters for a design that restarts conversations.
- A session crash can zero the cost fields. `claude -p` stops background subagents after a 10-minute wait by default, and their later spend can be missing from the totals.
- `--bare` skips discovery of subagents and CLAUDE.md, so pass the helper definition with `--agents`. The docs say `--bare` will become the default for `-p` in a future release.
- Telemetry replaces user-defined agent names with `custom` by default, so tell helpers apart by `model` and `query_source`. Auxiliary requests are billed too and must be counted.
- Cost counters can step up after upgrades (v2.1.324 and v2.1.326 changed which requests are counted), so pin one Claude Code version for all arms.
- Haiku 5.5 requests over 100,000 tokens cost five times more. In the legacy usage report they appear under the `context_window` label `200k-1M`, even though the boundary is 100,000.
- The legacy cost report excludes Priority Tier and is daily only. The legacy usage report excludes code execution. `workspace_id` is null for the default workspace in the legacy reports, while the analytics API returns its real id.
- Moving to the analytics API changes the response shape: ranked rows with no empty buckets, `time_bucket_width` in place of `bucket_width`, `context_windows[]` in place of `context_window[]`, no `description`, and unknown ids or model names match nothing instead of returning an error.
- Since 2026-12-22, Claude Enterprise rows can have null `model`, `product` and `context_window` (data from 2026-11-01), and November and December totals can be higher than previously saved.
- Claude 4.7 and later models use a tokenizer producing about 30 percent more tokens for the same text, and Haiku 5.5 also produces more than its predecessor. Token counts across model generations are not directly comparable.
- Per-model cache-read multipliers differ (0.025x, 0.05x or 0.1x of base input), and Sonnet 5.5's read price changed on 2026-10-07. Price each recorded request by its model and date, and do not assume 0.1x.
- Cache diagnostics fingerprints expire after a short period and the feature reports only the first divergence, so it cannot be applied retroactively to old logs.

*As of: 2026-12-25 (API version 2026-10-21; release notes entries up to 2026-12-22)*

**Sources**
- [Usage and Cost API (legacy)](https://platform.claude.com/docs/en/manage-claude/usage-cost-api) (official-docs) -- "The Usage and Cost API (`/v1/organizations/usage_report/messages` and `/v1/organizations/cost_report`) is a legacy API and is supported for Claude Console organizations."
- [Usage and Cost Analytics API](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api) (official-docs) -- "The Usage and Cost Analytics API is in beta. Send the `anthropic-beta: analytics-usage-cost-2026-08-24` header"
- [Get Messages Usage Report (API reference)](https://platform.claude.com/docs/en/api/beta/organization/usage_report/retrieve_messages) (official-docs) -- "where a model's boundary is below 200k, a request whose prompt exceeds that boundary is reported under `200k-1M`"
- [Messages: create (API reference)](https://platform.claude.com/docs/en/api/messages/create) (official-docs) -- "`output_tokens` remains the inclusive, authoritative total used for billing."
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "The lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response."
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request’s prompt length counts all of its input tokens, including cache reads and cache writes."
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "The Usage and Cost API is now a legacy API"
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "For each request that includes the `diagnostics` object, the API stores a lightweight fingerprint keyed by the response `id`."
- [Claude Code: Monitoring usage](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "Other user-defined agent names are replaced with `"custom"`."
- [Claude Agent SDK: Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Claude Code computes the dollar figure locally from token counts at list price"
- [Claude Code: Manage sessions](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."
- [Claude Code: Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "With `--output-format json`, the response payload includes `total_cost_usd` and a per-model cost breakdown"


### Official documentation: Anthropic Message Batches API
*Find the OFFICIAL documentation for "Anthropic Message Batches API": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

The Message Batches API is a generally available, asynchronous form of the Messages API at POST /v1/messages/batches that charges 50 percent of standard prices for all usage. It needs no beta header or separate enablement; you use a normal API key and, optionally, the @anthropic-ai/sdk package. Phase 1 should not use it: the replay makes no paid calls, and in my judgement an agent loop, where each turn waits on the last, does not fit a service that can take up to 24 hours. It belongs in question 7 as a price lever the design does not touch, and it must not count toward the 75 percent unless both compared arms could use it.

**Key findings**
- Status: the guide marks the feature 'stable'. It launched in beta on 2024-10-08 and has needed no beta header since 2024-12-17 (both dates are older than the research range).
- Price: all batch usage costs 50 percent of standard. The pricing page says cache multipliers stack with the batch discount. Batch mode does not apply to Claude Managed Agents, and fast mode is not available with it.
- Batch prices per million tokens (input / output): Sonnet 5.6 $1 / $5; Opus 5.6 $2 / $10; Haiku 5.5 $0.05 / $0.25 for prompts up to 100,000 tokens and $0.25 / $1.25 above that.
- Standard prices for the same models (input / 5-minute write / 1-hour write / cache read / output): Sonnet 5.6 $2 / $2.50 / $4 / $0.10 / $10; Opus 5.6 $4 / $5 / $8 / $0.20 / $20; Haiku 5.5 up to 100,000 tokens $0.10 / $0.125 / $0.20 / $0.01 / $0.50; Haiku 5.5 above that $0.50 / $0.625 / $1 / $0.05 / $2.50.
- Relevant to the restart formula: on Sonnet 5.6 and Opus 5.6, 1-hour write divided by cache read is 40, but 5-minute write divided by cache read is 25. A constant of 40 therefore assumes the 1-hour store price.
- Limits: 100,000 requests or 256 MB per batch, whichever comes first. custom_id is unique, 1 to 64 characters, matching ^[a-zA-Z0-9_-]{1,64}$.
- Timing: most batches finish within 1 hour. Unfinished requests expire at 24 hours. Results can be downloaded for 29 days after creation, not after completion.
- Result types are succeeded, errored, canceled and expired. The guide says the last three are not billed.
- A succeeded result carries the usual usage object: input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens, cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens, and service_tier ('standard', 'priority' or 'batch').
- Prompt caching works in batches, but hits are best-effort. The guide reports typical hit rates of 30 to 98 percent and suggests the 1-hour cache for shared context.
- Rate limits are separate from the Messages API. Start, Build and Scale tiers allow 1,000 / 2,000 / 4,000 requests per minute and 200,000 / 300,000 / 500,000 batch requests in the processing queue.
- Changes in range: 2025-01-10, better prompt cache hit rates in batches; 2026-03-30, a 300k max_tokens beta (output-300k-2026-03-24) for Opus 4.6 and Sonnet 4.6; 2026-12-10, the API emits spans for batched requests.
- [uncertain] The Claude Code cost page that was opened does not mention the Batch API, and no documented way for its main loop or helpers to use it was found. Other Claude Code pages were not checked.
- [uncertain] The release notes were read for 2025 to early April 2026 and for 2026-08-10 to 2026-12-22. Part of the period between was not read, so other batch entries may exist.

**Recommendations**
- Leave the Batch API out of both Phase 1 pieces, the free replay and the paid three-way test. List it only as a name under later options.
- In question 7, name it as an untouched lever: 50 percent off all tokens, reachable only by work that can wait up to 24 hours and does not depend on the previous turn. A candidate is bulk, non-urgent pre-reading of files into the index, which is untested.
- Do not count the batch discount toward the 50 or 75 percent goal. If it applies to the design arm it should apply to the baseline too, and then it does not change the ratio.
- In the replay, apply batch prices only to records whose usage.service_tier is 'batch'; price all others at their own tier.
- Keep prices in a table keyed by provider, model, tier, cache lifetime and prompt-length band, so that no replay rule depends on an Anthropic-only discount. Haiku 5.5 needs two bands, split at 100,000 prompt tokens.
- Compute the restart multiplier from the price table for the cache lifetime actually recorded, instead of hard-coding 40.
- If batch is used later, plain fetch on Node 22 is enough and adds no dependency. Match results by custom_id, handle all four result types, and dry-run one request on the synchronous Messages API first.

**current version:** Message Batches API: generally available at /v1/messages/batches, with no version number of its own. Current API version header: anthropic-version: 2026-10-21 (2023-06-01 is still listed). Current TypeScript SDK: @anthropic-ai/sdk 1.25.0 (2026-12-22), Apache-2.0.

**api surface**
- Phase 1: no Batch API calls are recommended. The only part relevant to the replay is reading usage.service_tier and the usage token fields from recorded responses.
- POST /v1/messages/batches with body {requests:[{custom_id, params:<Messages API params>}]}
- GET /v1/messages/batches/{message_batch_id} to poll processing_status ('in_progress', 'canceling', 'ended'), request_counts and results_url
- GET /v1/messages/batches with after_id, before_id and limit (default 20, maximum 1000)
- GET /v1/messages/batches/{message_batch_id}/results, returning one JSON line per request
- POST /v1/messages/batches/{message_batch_id}/cancel
- DELETE /v1/messages/batches/{batch_id}, after processing has ended (cancel first if still running)
- Headers: anthropic-version: 2026-10-21, content-type: application/json, and the API key as 'Authorization: Bearer' (API reference examples) or 'x-api-key' (guide examples)
- TypeScript SDK: client.messages.batches.create(...) and client.messages.batches.cancel(id); client.beta.messages.batches.create({betas:[...]}) for beta features

**pitfalls**
- API version 2026-10-21 removes temperature, top_p and top_k; sending any of them returns a 400 on every model. This matters for any test harness that sets temperature.
- TypeScript SDK 1.0.0 (2026-10-21) is a breaking major release. The API key now goes in the Authorization header, a client takes only one credential, and a proxy that reads X-Api-Key needs a custom header. The licence changed from MIT to Apache-2.0.
- Not supported in batch requests: stream, speed, fallbacks, server_timeout_minutes, max_tokens: 0, async tools and resumable messages.
- Results come back in any order. Match on custom_id, never on position.
- Requests can expire at 24 hours, especially under heavy demand.
- Prompt cache hits are not guaranteed, so a cost model must not assume every shared prefix is read at the cache price.
- A workspace can go slightly over its spend limit because batches run concurrently, so a batch is a weak hard spending cap.
- Extended 300k output works only in batches. On Opus 5.6 and Sonnet 5.6, asking for more than 128,000 output tokens fails even with the header, and the error may not show until the batch ends.
- Batch is not eligible for zero data retention; requests and results are stored for up to 29 days.
- Since 2026-12-10 batched requests can emit many trace spans, which include prompts and replies when Full content is on. A traceparent header with the sampled flag off turns them off.

*As of: 2026-12-25 (pages fetched that day; release notes run to 2026-12-22; TypeScript SDK changelog to 1.25.0 of 2026-12-22)*

**Sources**
- [Batch processing (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/batch-processing) (official-docs) -- "All usage is charged at 50 percent of the standard API prices."
- [Create a Message Batch (API reference)](https://platform.claude.com/docs/en/api/creating-message-batches) (official-docs) -- "Sends a batch of Message creation requests."
- [Retrieve Message Batch results (API reference)](https://platform.claude.com/docs/en/api/messages/batches/results) (official-docs) -- "Results are not guaranteed to be in the same order as requests. Use the `custom_id` field to match results to requests."
- [Retrieve a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/retrieve) (official-docs) -- "This endpoint is idempotent and can be used to poll for Message Batch completion."
- [List Message Batches (API reference)](https://platform.claude.com/docs/en/api/messages/batches/list) (official-docs) -- "List all Message Batches within a Workspace. Most recently created batches are returned first."
- [Cancel a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/cancel) (official-docs) -- "Batches may be canceled any time before processing ends."
- [Pricing (Claude Platform Docs)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache multipliers stack with other pricing modifiers, including the Batch API discount and data residency."
- [Rate limits (Claude Platform Docs)](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "The Message Batches API has its own set of rate limits, which are shared across all models."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We've raised the `max_tokens` cap to 300k on the Message Batches API for Claude Opus 4.6 and Sonnet 4.6."
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21) (official-docs) -- "Upgrade the `@anthropic-ai/sdk` package to version 1.0.0."
- [anthropic-sdk-typescript CHANGELOG](https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/CHANGELOG.md) (repo) -- "1.25.0 (2026-12-22); 1.0.0 (2026-10-21)"
- [@anthropic-ai/sdk latest (npm registry)](https://registry.npmjs.org/@anthropic-ai/sdk/latest) (other) -- "Version 1.25.0, license Apache-2.0"
- [Manage costs effectively (Claude Code Docs)](https://code.claude.com/docs/en/costs) (official-docs) -- "Claude Code automatically optimizes costs through prompt caching"


### Official documentation: Claude Code subagents
*Find the OFFICIAL documentation for "Claude Code subagents": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Claude Code subagents are built in and need no separate install. A Markdown file with YAML frontmatter, or the --agents JSON flag, sets a helper's model, tools and prompt; the latest release is 2.1.358 (24 December 2026) and the stable channel is 2.1.352. For this build, set CLAUDE_CODE_SUBAGENT_MODEL=claude-haiku-5-5 with CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1, turn forks off, and count cost per model including helpers. Without this, the built-in Explore helper, forks or a per-call model choice can leave the reading on the strong model.

**Key findings**
- Versions: npm dist-tags show latest 2.1.358 and stable 2.1.352. The changelog dates 2.1.358 to 24 December 2026.
- The model config page says Opus 5.6 and Sonnet 5.6 need v2.1.354 or later, so the current stable channel (2.1.352) is below that minimum. No separate minimum for Haiku 5.5 was found on the part of the page read.
- Only `name` and `description` are required in a definition; the Markdown body is the system prompt. Scope priority, highest first: managed settings, --agents flag, .claude/agents/, ~/.claude/agents/, plugin agents/.
- Model resolution order: the per-call `model` parameter, then the definition's `model`, then CLAUDE_CODE_SUBAGENT_MODEL, then the main conversation's model. The leader can therefore override `model: haiku` for a single call.
- CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 with CLAUDE_CODE_SUBAGENT_MODEL puts one model on every subagent and ignores definition and per-call models. Forks and skills with `model: inherit` still run on the parent's model. Both variables are documented as needing v2.1.257 or later.
- The built-in Explore subagent now runs on the parent conversation's model, so it is not a cheap reader by default. A Fable parent is the exception (Opus or Fable, depending on how you connect). A user or project subagent named `Explore` overrides it.
- The `haiku` alias resolves to Haiku 5.5 on the Anthropic API, but to Haiku 4.5 on Claude Platform on AWS, Bedrock, Google Cloud and Microsoft Foundry.
- If an `availableModels` allowlist blocks the helper's model, it falls back to another model, possibly the main conversation's. A warning is documented only for a top-level subagent in an interactive session.
- A non-fork subagent starts with its own prompt, the delegation message, the CLAUDE.md hierarchy, a git status snapshot and any preloaded skills. Explore and Plan skip CLAUDE.md and git status. `omitClaudeMd: true` (v2.1.271+) drops user, project and local CLAUDE.md.
- Forks are on by default in interactive terminal, VS Code and desktop sessions. A fork inherits the whole conversation, system prompt, tools and model, and shares the parent's prompt cache; its first request reads that cache. A non-fork subagent warms a separate cache.
- Subagent cache lifetime defaults to 5 minutes, even on a subscription. With an API key or cloud provider the main conversation also defaults to 5 minutes. Controls: `promptCacheTtl`, `subagentPromptCacheTtl` (v2.1.242+) and the frontmatter `experimental.cacheTtl` (v2.1.248+).
- Glob and Grep are absent by default on macOS, Linux and WSL. A subagent that lists them in `tools` and leaves out Bash gets them back for that subagent only. Read returns file contents with line numbers.
- Since v2.1.271 a subagent can deliver its report through the `SubagentHandback` tool. Then SubagentStop's `last_assistant_message` holds the closing text, and the report is in that tool call's `message` input.
- Subagent transcripts are stored at ~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl and deleted after `cleanupPeriodDays` (30 days by default).
- In CLI and SDK results, `usage` excludes subagents, while `modelUsage` and `total_cost_usd` include them. Both cost figures are client-side estimates, not billing data.
- Haiku 5.5 is priced by prompt length per request. Up to 100,000 tokens: $0.10 input, $0.125 5-minute write, $0.20 1-hour write, $0.01 read, $0.50 output per million. Over 100,000: $0.50, $0.625, $1, $0.05 and $2.50. Cache reads and writes count toward the length.
- Sonnet 5.6 is $2 input, $2.50 5-minute write, $4 1-hour write, $0.10 read and $10 output per million. Opus 5.6 is $4, $5, $8, $0.20 and $20. Store price over read price is therefore 40 for 1-hour writes and 25 for 5-minute writes on both.
- Defaults: nesting up to three layers below the main conversation; concurrency 64 subagents (32 on machines with 4 GB or less) from v2.1.349. The Task tool was renamed Agent in 2.1.63, and `Task(...)` still works as an alias.

**Recommendations**
- Define one read-only reader with `model: claude-haiku-5-5` (full ID, not the alias), `tools: Read, Grep, Glob` without Bash, `omitClaudeMd: true` if the prompt carries all it needs, and a `maxTurns` cap. For the scripted test, pass it with `--agents <file.json>` (file form needs v2.1.281+).
- In the paid test, set CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 in both helper arms and change only CLAUDE_CODE_SUBAGENT_MODEL: the leader's full model ID in arm 2, `claude-haiku-5-5` in arm 3. This also covers built-in helpers.
- Turn forks off in the helper arms (CLAUDE_CODE_FORK_SUBAGENT=0 or deny `Agent(fork)`), because a fork reads on the leader's model. Test a fork separately as the question 5 alternative to the running note.
- After every run, check `modelUsage` for the expected model IDs and void the run if reading appears on an unexpected model.
- Compare the built-in helper rival with Explore at its real default (the parent's model), and state that in the spec.
- Pin one version for all arms (at least 2.1.354 if the leader is Sonnet 5.6 or Opus 5.6) with the native installer's version argument, set DISABLE_AUTOUPDATER=1, and record `claude --version` with each result.
- Do not use `--bare` for the test: it skips .claude/agents discovery, runs no hooks (even through --settings) and disables background subagents.
- For `claude -p` runs, raise or remove the 10-minute background wait with CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS (0 means no cap), and reject runs whose stderr starts a line with 'Background tasks still running'.
- Take per-request token records for money from the provider's usage fields and reconcile the totals with the provider's usage and cost pages. Treat `total_cost_usd` as a cross-check only.
- Copy the recorded transcripts used for the free replay before the 30-day cleanup removes them. Before pricing output tokens from them, check that transcript output counts are final, not start-of-response placeholders. [uncertain]
- Keep each Haiku request under 100,000 prompt tokens. `autoCompactWindow: 100000` (v2.1.296+) is the lowest allowed value; whether it keeps every request under the price threshold is not documented in what was read. [uncertain] The replay should price each request by its own length.
- The documented mechanisms give no 150-word report limit in the pages read [uncertain]. State the limit in the helper prompt, have code count the words, and have code copy cited lines from both `SubagentHandback` input and `last_assistant_message`.
- State the restart formula's cache lifetime: 40 matches 1-hour writes and 5-minute writes give 25. With an API key, set `promptCacheTtl: 1h` if the plan assumes 40.
- Keep the spec harness-neutral: reader definition, report format and hash-keyed index should not depend on Claude Code. Whether Claude Code can drive a non-Claude cheap model was not verified. [uncertain]

**current version:** Claude Code 2.1.358 (latest, 2026-12-24); stable channel 2.1.352

**api surface**
- Definition file `.claude/agents/<name>.md`: frontmatter `name`, `description`, `tools`, `disallowedTools`, `model` (alias, full ID or `inherit`), `maxTurns`, `effort`, `omitClaudeMd`, `autoCompactWindow`, `background`, `experimental.cacheTtl`; the body is the system prompt
- `claude --agents '{"reader":{"description":"...","prompt":"...","tools":["Read","Grep","Glob"],"model":"claude-haiku-5-5"}}'`, or `--agents <file.json>` in non-interactive mode (v2.1.281+)
- Env: CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1
- Env: CLAUDE_CODE_FORK_SUBAGENT=0, CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1, CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1 (optional)
- Cache controls: `promptCacheTtl` / CLAUDE_CODE_PROMPT_CACHE_TTL and `subagentPromptCacheTtl` / CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, values `5m` or `1h`
- Permission deny rules `Agent(fork)`, `Agent(Explore)`
- Hooks: SubagentStart, SubagentStop (`agent_id`, `agent_type`, `agent_transcript_path`, `last_assistant_message`); PreToolUse `updatedInput` (rewrite a command); PostToolUse `updatedToolOutput` (replace output before the model sees it)
- `claude -p "..." --output-format json`: `result`, `session_id`, `is_error`, `modelUsage` (per model, includes subagents), `total_cost_usd` (estimate); `stream-json` marks subagent messages with `parent_tool_use_id`
- CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]

**pitfalls**
- The model set by CLAUDE_CODE_SUBAGENT_MODEL is only a fallback in current docs: the definition and per-call choice beat it unless FORCE is set. Older guidance that treats it as an override is wrong; the version where this changed was not confirmed from an opened changelog entry. [uncertain]
- Explore runs on the parent's model, so an unconfigured 'helpers' setup can do all its reading at strong-model prices.
- Forks ignore the forced helper model and can be started by Claude on its own.
- The `haiku` alias is Haiku 4.5 on cloud providers, at $1 input and $5 output instead of $0.10 and $0.50.
- A blocked model falls back to another one, possibly the leader's, sometimes with no documented warning.
- Haiku 5.5 costs five times more for any request with a prompt over 100,000 tokens.
- The result's `usage` field leaves out subagent tokens. Per-message `output_tokens` in the SDK stream is a placeholder. Resumed sessions report cumulative totals (v2.1.277+), so summing them double-counts.
- A `claude -p` run can exit 0 after stopping a background helper at 10 minutes, with its later spend possibly missing from the totals.
- Subagents are background by default and background ones lose many built-in tools. In interactive fork mode Claude cannot wait for them.
- Listing Grep and Glob together with Bash on Linux or macOS does not restore them.
- A hook that reads only `last_assistant_message` can miss the report when `SubagentHandback` is used.
- A misspelled or unknown frontmatter field is ignored without an error. A file with a `name` but no `description`, or with broken YAML, is skipped. Plugin subagents ignore `hooks` and `mcpServers`.
- `--bare` is documented as becoming the default for `-p` in a future release, which would change what a scripted run loads; pin the version.
- SubagentStop behaviour changed recently: blocking structured output, added in 2.1.353, was reverted in 2.1.354.
- Parts of the long sub-agents, hooks, model config, environment variable and changelog pages were not read, so later-page caveats may be missing. [uncertain]

*As of: 2026-12-25; Claude Code 2.1.358 (latest, released 2026-12-24), stable 2.1.352. The documentation pages are undated and reflect their content on this date.*

**Sources**
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Setting `CLAUDE_CODE_SUBAGENT_MODEL` by itself doesn't change the model the built-in Explore and Plan subagents run on."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md) (official-docs) -- "Subagents fall outside the main-conversation TTL bucket, so they get five minutes even on a subscription until you choose a longer one."
- [Tools reference - Claude Code Docs](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "On macOS, Linux, and WSL, Grep is absent by default under the same conditions as Glob."
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "SubagentStop hooks receive `stop_hook_active`, `agent_id`, `agent_type`, `agent_transcript_path`, and `last_assistant_message`."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "By default, Claude Code stops background work 10 minutes after Claude's most recent turn and discards that work's partial results."
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- "`"stable"`: use a version that is typically about one week old, skipping releases with major regressions"
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "Use Claude Code v2.1.354 or later with Opus 5.6 and Sonnet 5.6."
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "For simple subagent tasks, specify `model: haiku` in your subagent configuration."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Reverted letting `SubagentStop` hooks block structured output or read it in `last_assistant_message` (added in 2.1.353)"
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "latest 2.1.358; stable 2.1.352"


### Official documentation: Claude Code model configuration
*Find the OFFICIAL documentation for "Claude Code model configuration": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Claude Code sets a helper's model in the subagent definition (`model: haiku`, a full model ID, or `inherit`), and since v2.1.251 that field beats `CLAUDE_CODE_SUBAGENT_MODEL`; only `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` overrides it. On 2026-12-25 the latest release is 2.1.358 and the stable channel is 2.1.352, which is older than the 2.1.354 that Opus 5.6 and Sonnet 5.6 require, so the paid test should pin an exact version of at least 2.1.354. Claude Code does not support non-Claude models through any gateway, so it can only be one adapter for the any-model, any-provider principle. Its dollar figures are client-side estimates, so the test has to take cost from the provider's own usage and billing records.

**Key findings**
- Versions: npm dist-tags read on 2026-12-25 show stable 2.1.352, latest 2.1.358 and next 2.1.358. The changelog dates 2.1.358 to 2026-12-24 and 2.1.352 to 2026-12-17.
- On the Anthropic API the aliases resolve to opus = Opus 5.6, sonnet = Sonnet 5.6 and haiku = Haiku 5.5. On Bedrock, Google Cloud, Foundry and Claude Platform on AWS, haiku resolves to Haiku 4.5. `haiku` has meant Haiku 5.5 on the Anthropic API since v2.1.293.
- Helper model order: (1) the per-call `model` parameter, which the leader can pass; (2) the definition's `model` field, including `inherit`; (3) `CLAUDE_CODE_SUBAGENT_MODEL`; (4) the parent's model. Before v2.1.251 the environment variable overrode (1) and (2).
- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) makes Claude Code ignore definition models and per-call models. Forks still run on the parent's model.
- Built-in helpers: Explore, Plan and general-purpose follow the parent conversation's model by default, so they are not cheap helpers. The one exception read for Explore: under a Fable parent it runs on Opus on some connection types.
- A fork inherits the parent's system prompt, tools, model and history, shares the parent's prompt cache, and returns only its final result. Fork mode is on by default from v2.1.302 (from v2.1.232 in interactive terminals).
- A non-fork helper starts with a fresh context but by default loads every CLAUDE.md level and a git status snapshot. `omitClaudeMd: true` drops the user, project and local CLAUDE.md files.
- Helpers have a separate prompt cache with a 5-minute TTL by default, on subscriptions too. API-key main conversations also default to 5 minutes. Subscription main conversations within plan usage get 1 hour.
- Each model has its own cache, so a model switch re-reads the whole history uncached. On Opus 5.5+, Sonnet 5.5+ and Haiku 5.5 with an API key or subscription, an effort change keeps the cache by default.
- Auto-compaction on native 1M models defaults to a 400K window and runs at about 367K tokens. A helper definition can set `autoCompactWindow` of 100000 or more (v2.1.296+).
- List prices per MTok (base input / 5m write / 1h write / cache read / output): Opus 5.6 $4 / $5 / $8 / $0.20 / $20; Sonnet 5.6 $2 / $2.50 / $4 / $0.10 / $10; Haiku 5.5 up to 100K prompt $0.10 / $0.125 / $0.20 / $0.01 / $0.50; Haiku 5.5 over 100K $0.50 / $0.625 / $1 / $0.05 / $2.50; Haiku 4.5 $1 / $1.25 / $2 / $0.10 / $5.
- Arithmetic from those prices: store over read is 40 for Opus 5.6 and Sonnet 5.6 with 1-hour writes, and 25 with 5-minute writes.
- `total_cost_usd` and `costUSD` are client-side estimates, not billing data. In SDK results `modelUsage` includes helper requests but `usage` excludes them. Per-message `output_tokens` is a placeholder, and messages sharing an ID must be counted once.
- Helper transcripts are stored at `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl` and are deleted after `cleanupPeriodDays`, 30 days by default.
- Anthropic's gateway page states that it does not support routing Claude Code to non-Claude models through any gateway.

**Recommendations**
- Pin one exact version of at least 2.1.354 for every arm (native installer: `... | bash -s <version>`), set `DISABLE_AUTOUPDATER=1`, and record `claude --version` with each run. Do not rely on the stable channel.
- Define one reader agent with `name`, `description`, `model: claude-haiku-5-5`, a narrow `tools` list, `omitClaudeMd: true`, `autoCompactWindow: 100000` and a body asking for at most 150 words. Use the full model ID so a change of provider or alias cannot silently change the model. Make the own-model arm identical except for `model: inherit`.
- In both helper arms, leave `CLAUDE_CODE_SUBAGENT_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` unset. Deny `Agent(Explore)`, `Agent(general-purpose)`, `Agent(Plan)` and `Agent(fork)` so only the reader can be started. Check per-model usage, because the leader can still pass a per-call model that outranks the definition.
- For the plain strong arm, remove the helper tool with `--disallowedTools "Agent"`. Test the built-in helper rival separately with Explore allowed, and report that it runs on the leader's model by default.
- Do not assume the definition makes the leader delegate all reading. In the test, measure how much reading the leader still does itself.
- Take the score from the provider's billing and usage records, using a dedicated API key or workspace. Use `--output-format json` and `modelUsage` only as a per-run cross-check.
- Set a workspace spend limit in the Console as well as `--max-budget-usd`, since the flag works on the estimate and spend can pass it.
- Run all arms with the same explicit TTL (`CLAUDE_CODE_PROMPT_CACHE_TTL` and `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`). In the replay, compute the restart constant from the TTL actually billed: 40 for 1-hour writes, 25 for 5-minute writes on Opus 5.6 and Sonnet 5.6.
- Price each Haiku request by its own prompt length, counting cache reads and writes, and report how many reader requests exceed 100K tokens.
- Keep the replay as a plain Node 22 TypeScript script over token logs with a price table as input, with no Claude Code dependency. In the spec, describe the agent definition as the Claude adapter, and state that other providers need their own harness or helper mechanism.
- Before the replay, check that recorded transcripts still exist (30-day default) and that their output token counts agree with run totals; whether transcripts carry the same placeholder as SDK messages is [uncertain]. Raise `cleanupPeriodDays` for runs you want to keep.
- For scripted runs, either use `--bare` with `ANTHROPIC_API_KEY` and `--agents`, or omit `--bare` and control what loads with `--setting-sources`. Before paying for the full test, make one capped trial confirming that the helper tool is present and the reader ran on Haiku; whether `--bare` exposes the helper tool by default is [uncertain].

**current version:** Claude Code 2.1.358 (latest, 2026-12-24); stable channel 2.1.352. Use at least 2.1.354 for Opus 5.6 or Sonnet 5.6.

**api surface**
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Agent definition: `.claude/agents/<name>.md` (project) or `~/.claude/agents/<name>.md` (user), YAML frontmatter with required `name` and `description`; optional `model`, `tools`, `disallowedTools`, `effort`, `maxTurns`, `omitClaudeMd`, `autoCompactWindow`, `hooks`
- `--agents <file-or-json>` to pass definitions for one run
- `model` values: `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`
- Environment: `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` (also used for background work), `ANTHROPIC_MODEL`, `CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_CODE_FORK_SUBAGENT=0`, `DISABLE_AUTOUPDATER=1`
- Cache TTL: `CLAUDE_CODE_PROMPT_CACHE_TTL` and `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (`5m` or `1h`, v2.1.242+), `FORCE_PROMPT_CACHING_5M=1`
- Settings: `permissions.deny` entries such as `Agent(Explore)`; `model`; `switchModelsOnFlag`; `cleanupPeriodDays`; `autoCompactWindow`
- CLI: `claude -p`, `--model`, `--effort`, `--output-format json|stream-json`, `--max-budget-usd`, `--max-turns`, `--disallowedTools`, `--tools`, `--settings`, `--setting-sources`, `--bare`, `--autocompact`, `--append-system-prompt`
- Usage fields: `modelUsage` (per model: `inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `costUSD`), `total_cost_usd` (estimate); `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`

**pitfalls**
- The stable channel (2.1.352) cannot run Opus 5.6 or Sonnet 5.6, which need 2.1.354+.
- Behaviour change at v2.1.251: `CLAUDE_CODE_SUBAGENT_MODEL` no longer overrides a definition or per-call model. Older guides describe the old order.
- `ANTHROPIC_SMALL_FAST_MODEL` is deprecated in favor of `ANTHROPIC_DEFAULT_HAIKU_MODEL`.
- `haiku` is Haiku 4.5 on cloud providers, at ten times the Haiku 5.5 list price for prompts up to 100K.
- A Haiku 5.5 prompt over 100K tokens pays five times the rates for that request, cache reads included. The default compaction window (400K) is far above that threshold.
- Built-in helpers mostly run on the leader's model, and forks always do, even with the force variable set.
- API-key runs default to 5-minute cache writes, and helpers default to 5 minutes everywhere. A price rule assuming 1-hour writes (ratio 40) is wrong for them.
- SDK `usage` leaves out helper tokens, and dollar figures are estimates that can drift from the bill.
- `--bare` skips `.claude/agents/`, CLAUDE.md and hooks, needs `ANTHROPIC_API_KEY` (not a subscription login), and disables background helpers. The docs say it will become the default for `-p` in a future release.
- Without `--bare`, `claude -p` runs a project's `.claude/settings.json` hooks and `.mcp.json` servers even in a folder never trusted, which matters when test tasks use third-party repositories.
- `claude -p` stops waiting for background helpers after 10 minutes by default and can still exit 0; check stderr or raise `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`.
- Models can change without being asked: a safety-classifier flag can move the session to a fallback model, and configured fallback chains act on availability errors. Set `switchModelsOnFlag: false`, configure no `--fallback-model`, and discard runs whose per-model usage shows an unexpected model.
- Changelog breaking change in 2.1.354: Sonnet 5.6 errors if `CLAUDE_CODE_EXTRA_BODY` sets thinking to `disabled` or `between_tools`.
- `CLAUDE_CODE_EFFORT_LEVEL` overrides the definition's `effort`. Haiku 5.5, Opus 5.5+ and Sonnet 5.5+ default to `medium`.
- I saw no definition field that caps report length, so the 150-word limit appears to be an instruction only, to be checked from output [uncertain].
- The changelog and some long pages were only partly read, so there may be further breaking changes from 2025 and 2026 that are not listed here [uncertain].

*As of: 2026-12-25; latest Claude Code 2.1.358 (released 2026-12-24), stable channel 2.1.352*

**Sources**
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "A per-invocation model or a definition's `model` field, including `inherit`, takes precedence."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Because a fork's system prompt and tool definitions are identical to the parent, its first request reuses the parent's prompt cache."
- [Environment variables - Claude Code Docs](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Model ID that the `haiku` alias resolves to, also used for background functionality"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Subagents fall outside the main-conversation TTL bucket, so they get five minutes even on a subscription until you choose a longer one."
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Claude Code checks the cap against its client-side cost estimate, which can differ from your bill."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [Track cost and usage - Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "The figure is an estimate, so for authoritative billing see Manage costs for your organization."
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- "A newly launched model can require a Claude Code version newer than the stable channel serves."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Changed (breaking) `sonnet`: Sonnet 5.6 gives an error if `CLAUDE_CODE_EXTRA_BODY` sets thinking to `disabled` or `between_tools`"
- [Other LLM gateways - Claude Code Docs](https://code.claude.com/docs/en/llm-gateway) (official-docs) -- "doesn't support routing Claude Code to non-Claude models through any gateway."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [npm registry dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"


### Official documentation: Claude Code hooks
*Find the OFFICIAL documentation for "Claude Code hooks": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Claude Code hooks are configured under a `hooks` key in settings files, plugins, or skill and subagent frontmatter. They have no version of their own and ship with Claude Code (npm `stable` 2.1.352, `latest` 2.1.358 on 2026-12-25). For this build's Phase 1, the free replay needs no hooks, and hooks matter mainly as the Claude Code way to cut command output, inject a running note and check helper reports. Two limits matter most: `PostToolUse` cannot rewrite the output of a failed shell command, and command hooks cannot trigger `/clear` or any other slash command, so a restart by price rule needs an outside driver or a person.

**Key findings**
- Versions: the npm dist-tags are stable 2.1.352, latest 2.1.358 and next 2.1.358. The setup docs describe stable as typically about one week behind latest, skipping releases with major regressions.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- There are five hook types: command, http, mcp_tool, prompt and agent. Agent hooks are marked experimental. Prompt and agent hooks call a model.
- Common input includes session_id, transcript_path, cwd, hook_event_name, model and context_window. model and context_window are present on events such as PreToolUse, PostToolUse, Stop and SubagentStop from v2.1.345. context_window carries the window size; I saw no current-token count among the common input fields.
- Exit 0 applies JSON output. Exit 2 blocks on events that can block. Other exit codes are non-blocking errors unless `onFailure: "block"` is set (v2.1.295 or later).
- Default timeouts: 600 s for command, http and mcp_tool; 30 s for prompt; 60 s for agent; 30 s for UserPromptSubmit and PreModelSwitch. SessionEnd hooks share a 1.5 s budget. additionalContext, systemMessage and plain stdout are capped at 10,000 characters; overflow is generally saved to a file with a preview of up to 2,000 characters.
- `PreToolUse` can return permissionDecision (allow, deny, ask, defer), updatedInput (replaces the whole input object) and additionalContext.
- `PostToolUse` runs after successful calls. `updatedToolOutput` replaces what the model sees and must match the tool's output shape; the Bash example is {stdout, stderr, interrupted, isImage}. It has covered all tools since v2.1.121.
- A shell command that runs and exits non-zero goes to `PostToolUseFailure` (the docs show a failed `npm test`). That event can only add additionalContext and cannot replace the output. Managed-settings PostToolUse hooks are an exception that can also run after some failed calls.
- `SessionStart` has sources startup, resume, clear, compact and fork. It can add additionalContext but cannot block, and supports only command and mcp_tool hooks.
- `PreCompact` (matchers manual and auto) can block compaction, and its stdout on exit 0 becomes instructions for the summary. `PostCompact` receives compact_summary and has no decision control.
- `SubagentStop` receives agent_id, agent_type, agent_transcript_path and last_assistant_message, and can keep the helper running. From v2.1.271, a helper that uses SubagentHandback delivers its report as `tool_input.message`, not in last_assistant_message.
- In a PostToolUse hook on the `Agent` tool, `totalTokens` and `usage` cover only the helper's final API request, not the whole run. `resolvedModel` names the model the helper started on.
- Command hooks have a shell form and an exec form. Exec form uses `args` (added in v2.1.139) and is recommended with `${CLAUDE_PROJECT_DIR}`. A matcher made only of letters, digits, `_`, `-`, spaces, `,` and `|` is an exact string or list; anything else is an unanchored JavaScript regex.
- Transcripts are JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`. The entry format is documented as internal and changing between versions, and the default retention is 30 days.
- Caching: the docs say a plugin's hooks append content after the existing conversation and do not invalidate the cache. Helpers have their own cache with a 5-minute lifetime by default. A model switch re-reads the whole history uncached.
- Node 22 runs TypeScript directly by default from v22.18.0. Enums and other syntax needing transformation still error without a flag, and imports need file extensions.
- History: PreToolUse input modification arrived in 2.0.10, PreCompact in 1.0.48, SessionStart in 1.0.62, and the tool hook timeout rose from 60 s to 10 minutes in 2.1.3.

**Recommendations**
- Replay (Phase 1): treat it as offline log processing with no hooks. Because the transcript format is internal, record the Claude Code version for each log, check every field the replay reads, and fail or count the record as unreadable rather than assume zero.
- Replay: copy the recorded logs before the 30-day cleanup removes them, and include the helper transcripts under `subagents/` so the cheap model's bill is counted.
- Paid test: take cost and tokens from the provider's usage records (for example `claude -p --output-format json`, or telemetry). Do not use the Agent tool's `usage` or `totalTokens` as the helper's bill.
- Command-output cutting: rewrite test and shell commands in `PreToolUse` with `updatedInput`, so the wrapper cuts output for failing runs too. Keep the real exit code, include all other input fields, and let only one hook rewrite a given tool.
- If `PostToolUse` `updatedToolOutput` is also used for successful runs, return the exact native object shape and confirm from the session record that the replacement reached the model. The replay should not count PostToolUse as saving anything on failed commands.
- Restart by price rule: do not assume a hook can restart a session. Start a new `claude -p` or SDK session from a driver script, or have the person run `/clear`, then inject the running note through `SessionStart` additionalContext and keep the note under 10,000 characters.
- Helper reports: if the 150-word limit is enforced by hook, check the SubagentHandback message where that tool is used and last_assistant_message otherwise. Count any forced retry in the cheap model's bill.
- Use command hooks only. Avoid prompt and agent hooks, which add model calls to the bill and are not portable.
- For any provider other than Anthropic, specify each mechanism as a plain script (wrap the command, inject the note, check the report) and treat Claude Code hooks as one thin adapter over it.
- Run hook scripts in exec form: `command: "node"` with `args` pointing at a `.ts` file under `${CLAUDE_PROJECT_DIR}`. Require Node 22.18 or later and avoid enums and namespaces.
- Pin one Claude Code version for all test arms, set `DISABLE_AUTOUPDATER`, and record `claude --version`. The features above that carry version numbers, up to v2.1.345, are all within stable 2.1.352 except none newer is needed.
- For the plain strong-agent arm, pass `--settings '{"disableAllHooks": true}'` and check that no managed hooks apply. Review a task repository's `.claude/` settings before any `-p` run, since its hooks run without a trust prompt.
- [uncertain] Inference, not stated in the pages read: trimming tool input or output before it first enters the history should leave the cached prefix intact. Confirm it in the paid test from cache_read and cache_creation counts.

**current version:** 2.1.352 (npm stable channel); 2.1.358 (latest channel)

**api surface**
- Settings: `hooks.<Event>[].matcher` and `hooks[].{type:'command', command, args, timeout, if, onFailure}`
- `PreToolUse` (matcher `Bash`): `hookSpecificOutput.{hookEventName, permissionDecision, permissionDecisionReason, updatedInput, additionalContext}`
- `PostToolUse`: input `tool_input`, `tool_response`, `duration_ms`; output `hookSpecificOutput.{updatedToolOutput, additionalContext}`
- `PostToolUseFailure`: input `error`, `is_interrupt`; output `additionalContext` only
- `SessionStart` (matchers startup, resume, clear, compact, fork): `hookSpecificOutput.additionalContext`
- `PreCompact` (matchers manual, auto): exit 2 or `decision:'block'`; stdout as summary instructions
- `SubagentStart`: `additionalContext`; `SubagentStop`: `agent_transcript_path`, `last_assistant_message`, `decision:'block'` with `reason`
- `PreToolUse`/`PostToolUse` matched on `SubagentHandback`: `tool_input.message`
- Common input: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `model`, `context_window.context_window_size`
- `disableAllHooks` setting; `--settings`, `--debug-file` flags; `/hooks` viewer

**pitfalls**
- Failed shell commands never reach an ordinary `PostToolUse` hook, so output cutting done only there misses failing test runs.
- Exit code 1 does not block; only exit 2, or `onFailure:'block'`, stops the action.
- A replacement that does not match a built-in tool's output shape can be ignored, and the model gets the original output.
- [uncertain] Seen only in search extracts of third-party issue mirrors: reports from mid-2026 (versions 2.1.121 to 2.1.209) say `updatedToolOutput` was ignored for Bash, often linked to a wrong payload shape. The GitHub issue page returned HTTP 403 and the mirror pages were refused by the proxy (failed calls), so the current status is unconfirmed.
- Several `PreToolUse` hooks returning `updatedInput` for one tool are not merged, and which one wins is not guaranteed.
- 2.1.352 changed `PostToolUse` so a command moved to the background appears as an empty success with no output.
- 2.1.354 changed `mcp_tool` hooks to retry, so they may run twice; managed PostToolUse hooks no longer turn a failed call into a success when they rewrite output.
- 2.1.142 rejects prompt and agent hooks on SessionStart, Setup and SubagentStart. 2.1.143 added a cap of 8 consecutive Stop hook blocks.
- 2.1.139 runs hooks without terminal access. Shell-profile output printed before the JSON makes Claude Code ignore the decision.
- Deprecated `PreToolUse` top-level `decision` and `reason` should be replaced by `hookSpecificOutput.permissionDecision` and `permissionDecisionReason`.
- `additionalContext` or `permissionDecision` placed at the top level is silently ignored.
- The transcript file is written asynchronously and may lag the conversation when a hook fires; its format can break on any release.
- `-p` and SDK sessions treat the folder as trusted, so hooks committed in a repository run without a prompt.
- A newly launched model can require a Claude Code version newer than the stable channel serves.
- The hooks reference is very long and was read in parts through a summarising fetch tool, not end to end.

*As of: 2026-12-25; Claude Code npm stable 2.1.352, latest 2.1.358; official docs as served on that date (the docs pages are not version-stamped)*

**Sources**
- [Claude Code Docs: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedToolOutput` only changes what Claude sees. The tool has already run by the time the hook fires"
- [Claude Code Docs: Automate actions with hooks (guide)](https://code.claude.com/docs/en/hooks-guide) (official-docs) -- "Command hooks communicate through stdout, stderr, and exit codes only. They can't trigger `/` commands or tool calls."
- [Claude Code Docs: Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "`"stable"`: use a version that is typically about one week old, skipping releases with major regressions"
- [Claude Code Docs: Manage sessions](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."
- [Claude Code Docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code never invalidates the cache for a plugin's skills, commands, agents, hooks, monitors, or themes."
- [anthropics/claude-code CHANGELOG.md](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "PostToolUse hooks can now replace tool output for all tools via `hookSpecificOutput.updatedToolOutput`"
- [npm registry dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Node.js v22 documentation: TypeScript modules](https://nodejs.org/docs/latest-v22.x/api/typescript.html) (official-docs) -- "v22.18.0: Type stripping is enabled by default."


### Official documentation: Claude Code costs and usage
*Find the OFFICIAL documentation for "Claude Code costs and usage": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

The official page is "Manage costs effectively" (code.claude.com/docs/en/costs). On 2026-12-25 the newest Claude Code release is 2.1.358 (2026-12-24), while the npm `stable` tag is 2.1.352, older than the 2.1.354 that Opus 5.6 and Sonnet 5.6 require. For this build, take cost and tokens per model from `claude -p --output-format json` (`modelUsage`) or per request from OpenTelemetry, set the helper model in the agent definition and also force it, and treat every Claude Code dollar figure as a client-side estimate rather than the bill. Transcript files are an internal format deleted after 30 days by default, so the free replay must check what its recorded logs hold.

**Key findings**
- Versions: the changelog's newest entry is 2.1.358, dated 2026-12-24. npm dist-tags are latest=2.1.358, next=2.1.358, stable=2.1.352.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- `/usage` shows session cost, plan limits and stats; `/cost` and `/stats` are aliases. The session figure is computed locally at list price unless `modelPricing` is set. Totals reset on `/clear` (since 2.1.211).
- Costs page averages for enterprise use: about $13 per developer per active day, $150-250 per month, and under $30 per active day for 90% of users.
- In `-p` or SDK results, `total_cost_usd` and `modelUsage` include subagents, but `usage` excludes them. Both cost fields are client-side estimates from a bundled price table, not billing data.
- Per-step `output_tokens` on assistant messages is a placeholder. Parallel tool calls repeat the same message `id` with identical usage, so deduplicate by id and take output tokens from the result message.
- Since 2.1.277 a resumed session's totals include earlier spend, so summing results across resumes double-counts.
- OpenTelemetry `claude_code.api_request` carries model, cost_usd, input, output, cache read and cache creation tokens, `query_source` and `agent.name`. The 5-minute/1-hour write split needs 2.1.300+. Since 2.1.349 each event covers one try, so sum all events.
- Subagent model order: per-invocation `model` parameter, then the definition's `model` field, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. So `model: haiku` in a definition can be overridden by the leader at spawn time.
- `CLAUDE_CODE_SUBAGENT_MODEL` plus `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (2.1.257+) forces one model on subagents, teammates and workflow agents. Forks, and forked skills with `model: inherit`, still run on the parent's model.
- The built-in Explore subagent runs on the parent conversation's model (Opus when the parent is Fable, on subscription, Console or gateway access). A user or project agent named `Explore` with `model: haiku` overrides it.
- A fork inherits the parent's system prompt, tools, history and model, and its first request reads the parent's cache. A non-fork subagent starts a separate cache. Fork mode is on by default from 2.1.302.
- Custom subagents load the CLAUDE.md hierarchy and git status by default. `omitClaudeMd: true` (2.1.271+) drops the user, project and local CLAUDE.md files. No frontmatter field in the documented table caps report length in words.
- Cache TTL defaults: main conversation is 1 hour on a subscription within plan usage and 5 minutes on an API key or cloud provider. Subagents, forks and compaction default to 5 minutes. Each cache hit resets the timer.
- Price per MTok (input / 5m write / 1h write / read / output). Opus 5.6: $4 / $5 / $8 / $0.20 / $20. Sonnet 5.6: $2 / $2.50 / $4 / $0.10 / $10. Fable 5.2: $8 / $10 / $16 / $0.20 / $40. Haiku 4.5: $1 / $1.25 / $2 / $0.10 / $5.
- Haiku 5.5 is priced by prompt length, counting cache reads and writes. Up to 100,000 tokens: $0.10 / $0.125 / $0.20 / $0.01 / $0.50. Over 100,000: $0.50 / $0.625 / $1 / $0.05 / $2.50.
- Arithmetic from that table: write price over read price is 40 for Opus 5.6 and Sonnet 5.6 only with the 1-hour write. With the 5-minute write it is 25. For Fable 5.2 it is 80 (1h) or 50 (5m), and for Haiku 5.5 it is 20 (1h) or 12.5 (5m).
- Each model has its own cache, so a mid-session model switch re-reads the whole history uncached. Compaction rebuilds the conversation cache and its summary request is itself billed. `/clear` costs nothing.
- Aliases: `haiku` resolves to Haiku 5.5 on the Anthropic API (2.1.293+) but to Haiku 4.5 on Bedrock, Google's Agent Platform, Foundry and others. Opus 5.6 and Sonnet 5.6 need 2.1.354+.
- Transcripts are JSONL under `~/.claude/projects/<project>/<session-id>.jsonl`, with subagent transcripts in separate files. The entry format is internal and changes between versions. Default retention is 30 days (`cleanupPeriodDays`).
- A `PostToolUse` hook can replace what the model sees with `updatedToolOutput`, for example to trim command output. The value must match the tool's output shape, or the model can receive the original.

**Recommendations**
- Pin an exact version of 2.1.354 or later for the paid test (for example 2.1.358), set `DISABLE_AUTOUPDATER=1`, and record `claude --version` with every run. Do not use the `stable` channel while it is at 2.1.352.
- Pin full model IDs in all arms rather than aliases, and pin `--effort`. Set the helper's `model` in its agent definition, and in the cheap-helper arm also set `CLAUDE_CODE_SUBAGENT_MODEL` with `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`. Check `modelUsage` afterwards to confirm which models ran.
- For the own-model-helper arm, force or set the leader's model the same way, so that the two helper arms differ only in helper model.
- Fix in the spec whether the plain-agent arm may use Explore or forks. The defaults spawn helpers on the strong model, so deny the `Agent` tool there if "alone" means no helpers.
- Set `CLAUDE_CODE_FORK_SUBAGENT=0` in the helper arms. A fork runs on the leader's model, so price any fork alternative (question 5) at the leader's read rate, not the cheap model's.
- Set both cache TTLs explicitly (`promptCacheTtl`, `subagentPromptCacheTtl`) and record them. Compute the restart threshold from the write price of the TTL actually used: 40 applies to 1-hour writes on Opus 5.6 and Sonnet 5.6, and 25 to 5-minute writes.
- Keep each Haiku 5.5 request at or below 100,000 prompt tokens, and have the replay price each cheap-model request in its own tier.
- Score from `modelUsage` or OpenTelemetry token counts per model and TTL, priced with the dated price table, and reconcile the test total against the Console Cost page. Do not report `total_cost_usd` as billed cost. A dedicated workspace or key for the test makes that reconciliation easier.
- For the replay, first list which fields the recorded logs contain. Treat transcript output tokens as unreliable unless checked against result-level or telemetry totals, deduplicate by message or request id, include the subagent transcript files, and record the Claude Code version per log.
- Copy the past transcripts somewhere safe or raise `cleanupPeriodDays` before the 30-day sweep removes them. Keep private transcript content out of the public repository.
- Use `--max-budget-usd` as the per-run cap, but set it below the spec's spending cap because spend can pass it. Add a cumulative cap across runs, since the flag covers one run.
- Use `--output-format json` with fresh sessions per run, not `--continue` or `--resume`, unless the arm is testing restart. Keep transcripts on (no `--no-session-persistence`) so the run can be inspected.
- Run test tasks in an isolated config (`--setting-sources`, or `--bare` with `--agents` and an API key). Bare mode skips hooks and agent discovery, so do not use it for an arm that depends on hooks.
- Keep the index and report format provider-neutral, and treat hooks, agent definitions and TTL settings as the Claude Code adapter only, with the equivalent stated for other providers.

**current version:** 2.1.358 (latest, 2026-12-24); npm stable tag 2.1.352

**api surface**
- `claude -p "<prompt>" --output-format json|stream-json`: result fields `total_cost_usd`, `modelUsage` (per model: inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens, costUSD, costBasis), `usage` (main loop only; `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`), `session_id`, `is_error`
- Flags: `--model`, `--effort`, `--agents <json|file>`, `--agent`, `--max-budget-usd`, `--max-turns`, `--tools`, `--allowedTools`, `--disallowedTools`, `--settings`, `--setting-sources`, `--append-system-prompt`, `--permission-mode`, `--permission-prompts none`, `--autocompact`, `--bare`
- Agent definition (`.claude/agents/*.md`): `name`, `description` (required), `tools`, `disallowedTools`, `model`, `maxTurns`, `effort`, `omitClaudeMd`, `autoCompactWindow`, `experimental.cacheTtl`
- Env vars: `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `CLAUDE_CODE_FORK_SUBAGENT`, `ANTHROPIC_DEFAULT_HAIKU_MODEL`, `CLAUDE_CODE_PROMPT_CACHE_TTL`, `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`, `DISABLE_AUTOUPDATER`
- Settings: `promptCacheTtl`, `subagentPromptCacheTtl`, `modelPricing` (managed), `cleanupPeriodDays`, `idleCompaction`
- Telemetry: `CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_LOGS_EXPORTER`, `OTEL_METRICS_EXPORTER`; `claude_code.api_request` event; `claude_code.token.usage` and `claude_code.cost.usage` metrics
- Hooks: `PreToolUse` (`updatedInput`), `PostToolUse` (`updatedToolOutput`), `SubagentStart`, `SubagentStop` (`last_assistant_message`), `SessionStart` (matchers `startup`, `resume`, `clear`, `compact`, `fork`), `PreCompact`
- Interactive commands: `/usage` (`/cost`), `/context`, `/clear`, `/compact`, `/autocompact`, `/subtask`
- Local logs for replay: `~/.claude/projects/<project>/<session-id>.jsonl` and `<session-id>/subagents/agent-<id>.jsonl` (internal format)

**pitfalls**
- The `stable` channel (2.1.352) is older than the 2.1.354 required for Opus 5.6 and Sonnet 5.6.
- On third-party providers the `haiku` alias gives Haiku 4.5, at 10 times Haiku 5.5's base input price for prompts up to 100k.
- A definition's `model` field alone does not guarantee the cheap model: a per-invocation parameter outranks it, and a configured fallback chain can switch a subagent's model.
- Forks ignore the forced subagent model and run on the leader's model.
- `usage` omits subagent tokens. Status-line `prompt_cache` and the `/usage` prompt-cache line also cover only the main conversation.
- Per-step output tokens are placeholders and repeated message ids inflate naive sums.
- Transcript format can break on any release, and files are deleted after 30 days by default.
- User bug reports say transcript JSONL undercounts output tokens, including in subagent files. These were seen as search extracts only; the issue pages could not be opened (HTTP 403 from GitHub, proxy refusal for the mirror). [uncertain]
- The Task tool was renamed to Agent in 2.1.63, which can break old log parsers and hook matchers. Seen in a search extract only. [uncertain]
- Usage counting bugs were fixed recently, so older recorded figures may be off: `/usage` Stats totals were 2-3 times too high before 2.1.354, and a first message after a pause or resume was occasionally sent and counted twice before 2.1.339.
- The Claude Code SDK was renamed to the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`), and its 0.1.0 release stopped using Claude Code's system prompt by default. The migration guide as read gives no date; 2025 is assumed. [uncertain]
- `--bare` is due to become the default for `-p` in a future release. It skips hooks and agent discovery and does not use subscription login.
- Without `--bare`, `claude -p` runs a project's hooks and MCP servers even in an untrusted folder, which matters when test tasks come from other repositories.
- A `claude -p` run stops background subagents 10 minutes after the last turn by default, which can drop helper work and its cost from the totals.
- `--max-budget-usd` checks the client estimate and can be overshot.
- A `PostToolUse` replacement with the wrong output shape can leave the original output in context, so a trimming measure can fail without an error.
- On 2.1.354, effort starts at medium on Opus 5.6 and Sonnet 5.6, and an auto-compact window saved for the 5.5 models does not carry over.
- The advisor tool is deprecated and turns off starting January 2027.
- Whether Claude Code's local cost estimate applies Haiku 5.5's over-100k price tier was not verified. [uncertain]
- Claude 4.7 and later models use a tokenizer that produces about 30% more tokens for the same text, so token counts are not directly comparable with older models.

*As of: 2026-12-25; Claude Code 2.1.358 (released 2026-12-24); prices and docs as read on that date*

**Sources**
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "The figure is an estimate, so for authoritative billing see Manage costs for your organization."
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- "`"stable"`: use a version that is typically about one week old, skipping releases with major regressions"
- [Changelog - Claude Code Docs](https://code.claude.com/docs/en/changelog) (official-docs) -- "Each `cost_usd` OpenTelemetry `api_request` event now covers a single try. To get a total, add up every event."
- [npm registry: @anthropic-ai/claude-code](https://registry.npmjs.org/@anthropic-ai/claude-code) (other) -- "dist-tags: latest 2.1.358, next 2.1.358, stable 2.1.352"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Subagents fall outside the main-conversation TTL bucket, so they get five minutes even on a subscription until you choose a longer one."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "When more than one source sets a model, Claude Code uses the first in this order"
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Spend can pass the cap, so leave headroom."
- [Track cost and usage - Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Manage sessions - Claude Code Docs](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."
- [Monitoring - Claude Code Docs](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "`cache_creation_5m_tokens`, `cache_creation_1h_tokens` | Cache writes by lifetime (v2.1.300+)"
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "Use Claude Code v2.1.354 or later with Opus 5.6 and Sonnet 5.6."
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedToolOutput` only changes what Claude sees. The tool has already run by the time the hook fires"
- [Customize your status line - Claude Code Docs](https://code.claude.com/docs/en/statusline) (official-docs) -- "Claude Code doesn't count subagent requests in these statistics."
- [Commands - Claude Code Docs](https://code.claude.com/docs/en/commands) (official-docs) -- "`/cost` and `/stats` are aliases"
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The Claude Code SDK has been renamed to the Claude Agent SDK"


### Official documentation: Claude Code CLI reference and headless mode
*Find the OFFICIAL documentation for "Claude Code CLI reference and headless mode": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

The build drives Claude Code headlessly with `claude -p`, `--output-format json|stream-json`, `--agents` and `--model`. The latest release is 2.1.358 (December 24, 2026). The npm `stable` tag is 2.1.352, which is below the 2.1.354 the docs ask for with Opus 5.6 and Sonnet 5.6, so pin an exact newer version. The main traps for Phase 1 are cost figures that are only client-side estimates, `usage` leaving out helper tokens, a 5-minute default cache TTL with an API key, Haiku 5.5 charging more above 100K prompt tokens, and a transcript format that is internal and can change between releases.

**Key findings**
- Versions as of 2026-12-25: the npm dist-tags are latest 2.1.358, stable 2.1.352, next 2.1.358. The changelog dates 2.1.358 to December 24, 2026.
- Version floors: the docs say to use v2.1.354 or later with Opus 5.6 and Sonnet 5.6. The `haiku` alias resolves to Haiku 5.5 from v2.1.293, but only on the Anthropic API. On Claude Platform on AWS, Bedrock, Google Cloud and Microsoft Foundry it still resolves to Haiku 4.5.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Headless basics: `claude -p` exits 0 on success and non-zero on failure. Piped stdin is capped at 10MB. An API error can give `is_error: true` while `subtype` is still `"success"`.
- `--bare` skips discovery of hooks, skills, custom commands, subagents, MCP servers, auto memory and CLAUDE.md. It needs `ANTHROPIC_API_KEY` or an `apiKeyHelper` for the Anthropic API, and it disables background tasks and system reminders. The docs say it will become the default for `-p` in a future release.
- `--agents` takes JSON, or with `-p` a file path (v2.1.281+). Fields include description, prompt, tools, disallowedTools, model, maxTurns, omitClaudeMd, autoCompactWindow and effort.
- Helper model order: per-invocation `model` parameter, then the definition's `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. Setting `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` together with `CLAUDE_CODE_SUBAGENT_MODEL` (v2.1.257+) overrides the first two. Forks still use the parent's model.
- The built-in Explore helper runs on the parent's model, except when the parent runs Fable. `CLAUDE_CODE_SUBAGENT_MODEL` alone does not change Explore or Plan.
- Result accounting: `usage` excludes subagents. `total_cost_usd` and `modelUsage` include them, and `modelUsage` breaks tokens down by model (inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens, costUSD).
- `total_cost_usd` and `costUSD` are client-side estimates computed from a bundled price table, or from a `modelPricing` setting. The docs say not to make financial decisions from them.
- With `--resume` or `--continue`, totals include earlier spend (since v2.1.277), so summing results counts it twice. `--max-budget-usd` counts only the current call's spend, includes subagents, and can be overshot.
- Cache TTL: with an API key or cloud provider, both the main conversation and helpers default to 5 minutes. `ENABLE_PROMPT_CACHING_1H=1` requests 1 hour for both, and `FORCE_PROMPT_CACHING_5M=1` forces 5 minutes for both. The result's `usage.cache_creation` separates `ephemeral_5m_input_tokens` from `ephemeral_1h_input_tokens`.
- Cache behaviour: each hit resets the TTL. Switching model recomputes the whole request. Compaction invalidates the conversation layer. A helper starts its own cache. A fork reuses the parent's system prompt, tools and history, so it reads the parent's cache.
- List prices per MTok (input / 5m write / 1h write / cache read / output): Opus 5.6 $4/$5/$8/$0.20/$20. Sonnet 5.6 $2/$2.50/$4/$0.10/$10. Haiku 5.5 up to 100K prompt tokens $0.10/$0.125/$0.20/$0.01/$0.50. Haiku 5.5 above 100K $0.50/$0.625/$1/$0.05/$2.50.
- Derived from those prices: store over read is 40 for Sonnet 5.6 and Opus 5.6 only with 1-hour writes. With 5-minute writes it is 25.
- Transcripts are stored at `~/.claude/projects/<project>/<session-id>.jsonl`, helper transcripts in a `subagents/` subfolder, with 30-day default retention (`cleanupPeriodDays`). The docs say the entry format is internal and changes between versions.
- Auto-compaction on current 1M-window models defaults to about a 400K window. `--autocompact`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` and per-helper `autoCompactWindow` (minimum 100000, v2.1.296+) lower it.
- Command output: `BASH_MAX_OUTPUT_LENGTH` defaults to 30000 characters, with a maximum of 150000. The `bashOutputMaxChars` setting overrides it.

**Recommendations**
- Pin an exact version of 2.1.354 or later (2.1.358 is current), set `DISABLE_AUTOUPDATER=1`, and record `claude --version` with every run. Do not rely on the `stable` channel for now.
- Use full model IDs (for example `claude-haiku-5-5`), never aliases, so the helper model is the same across providers and releases.
- Base command for all three arms: `claude --bare -p "<task>" --model <strong-id> --output-format json --permission-mode <mode> --permission-prompts none --max-budget-usd <n> --max-turns <n>`. Pass helpers with `--agents <file>` and check the `system/init` tool list before paying for the test.
- To keep arm 2 and arm 3 identical apart from the model, use one agent file and set `CLAUDE_CODE_SUBAGENT_MODEL` with `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (strong ID in arm 2, cheap ID in arm 3). Then confirm in `modelUsage` that the intended models ran.
- Turn forks off in the helper arms (`CLAUDE_CODE_FORK_SUBAGENT=0` or a deny rule for `Agent(fork)`), because forks run on the parent's model. Consider `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` so helpers run in the foreground.
- Pin one cache TTL for every request in every arm. `ENABLE_PROMPT_CACHING_1H=1` matches the factor of 40; `FORCE_PROMPT_CACHING_5M=1` gives 25. In the replay, compute the restart factor from the price row for the TTL actually recorded, not from a constant.
- Score money from token records multiplied by a dated price table, and report `total_cost_usd` only as a cross-check. Reconcile against the provider's own billing or usage records.
- Price Haiku 5.5 per request, because the 100K tier cannot be recovered from `modelUsage` totals. Setting the helper's `autoCompactWindow` to 100000 should keep most requests in the low tier [uncertain: not tested, and one large tool result could still cross it].
- Implement a restart as a new `claude -p` call without `--resume` or `--continue`, passing the running note in the prompt or with `--append-system-prompt-file`.
- Keep the whole-test spending cap in the harness by summing each call's cost, since `--max-budget-usd` caps one call.
- Copy the past-work logs out of `~/.claude` or raise `cleanupPeriodDays` before the 30-day sweep. Read them as data through a versioned adapter into a provider-neutral record (model, input, cache write by TTL, cache read, output, timestamp, message ID), and count each message ID once.
- Control cache carry-over between test runs. Runs in the same directory with matching prefixes can read each other's cache, so randomize arm order or space runs beyond the TTL.

**current version:** 2.1.358 (latest, December 24, 2026); npm stable tag 2.1.352

**api surface**
- claude -p "<prompt>" (--print)
- claude --bare -p (needs ANTHROPIC_API_KEY or apiKeyHelper for the Anthropic API)
- --model <full-model-id>
- --output-format text|json|stream-json (stream-json is used with --verbose)
- JSON result fields: result, session_id, is_error, subtype, total_cost_usd, usage (including cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens), modelUsage, permission_denials, earlier_results
- --agents <json | file> with per-agent model, tools, prompt, maxTurns, omitClaudeMd, autoCompactWindow
- --append-system-prompt / --append-system-prompt-file / --append-subagent-system-prompt
- --system-prompt / --system-prompt-file / --system-prompt-snapshot off
- --tools, --allowedTools, --disallowedTools, --permission-mode, --permission-prompts none
- --max-budget-usd, --max-turns
- --resume <session-id>, --continue, --fork-session, --session-id <uuid>, --no-session-persistence (not for runs whose logs you need)
- --settings <file|json>, --autocompact <auto|tokens>, --exclude-dynamic-system-prompt-sections
- CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE
- CLAUDE_CODE_FORK_SUBAGENT=0, CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
- ENABLE_PROMPT_CACHING_1H, FORCE_PROMPT_CACHING_5M, CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL
- CLAUDE_CODE_AUTO_COMPACT_WINDOW, BASH_MAX_OUTPUT_LENGTH, DISABLE_AUTOUPDATER
- Transcript files: ~/.claude/projects/<project>/<session-id>.jsonl and <session-id>/subagents/agent-<id>.jsonl

**pitfalls**
- In `--bare` mode, `.claude/agents/` is not loaded, so helpers must be passed with `--agents`. The docs list only Bash, file read and file edit as bare-mode tools, so whether the Agent tool is present without naming it in `--tools` is unconfirmed [uncertain].
- Without `--bare`, `-p` runs the project's hooks and connects its `.mcp.json` servers even in a never-trusted folder.
- Since v2.1.302, a `-p` run with no permission mode set starts in Manual mode, where calls needing approval are denied unless something approves them.
- Fork mode is on by default from v2.1.302. Forks carry the whole conversation on the parent's model, which would distort a cheap-helper arm.
- The leader can pass a per-invocation model that overrides the helper definition's `model` unless the FORCE variables are set.
- Background helpers can be cut off by the 10-minute wait cap while the run still exits 0. Check stderr for `Background tasks still running`.
- `usage` omits helper tokens. Use `modelUsage` for the whole tree.
- Per-step `output_tokens` in streamed assistant messages is a placeholder. Messages from parallel tool calls share an ID and repeat the same usage.
- Whether transcript files hold final per-request output tokens was not confirmed [uncertain]. Check this before the replay relies on them.
- The client-side estimate can drift from the bill. A `modelPricing` key for Haiku 5.5 long prompts appears in 2.1.334, but whether the built-in estimate applies the 100K tier correctly was not confirmed [uncertain].
- A Haiku 5.5 helper compacts near 400K by default, far above the 100K price step.
- A crashed session can report zeroed cost fields, and on `error_max_budget_usd` the `usage` field leaves out the response that crossed the cap.
- A resumed conversation keeps its recorded system prompt until compaction, so changed `--append-system-prompt` text does not apply at once. Bare mode leaves this recording off by default.
- With a 1-hour TTL, a long idle conversation can be compacted automatically. `idleCompaction: false` turns this off (v2.1.290+).
- The cache is effectively scoped to one machine and directory, and the git status snapshot taken at startup can stop sequential sessions from sharing a prefix.
- Renames: the Claude Code SDK is now the Claude Agent SDK. The Task tool became Agent in v2.1.63, but `system:init` still lists `Task`, so match both names.
- Deprecations: `ANTHROPIC_SMALL_FAST_MODEL` (use `ANTHROPIC_DEFAULT_HAIKU_MODEL`), `--remote` (use `--cloud`), `--enable-auto-mode` (removed in v2.1.111), and `--advisor` (turns off from January 2027).
- These settings and flags are specific to Claude Code and Anthropic caching. The spec must state the equivalent for other providers or keep the replay input provider-neutral.

*As of: 2026-12-25 (Claude Code 2.1.358; documentation pages as served on that date)*

**Sources**
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Stop the run once estimated spend on API calls reaches this amount (print mode only)."
- [Run Claude Code programmatically - Claude Code Docs](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Added `cacheWrite5m`, `cacheWrite1h` and, for Haiku 5.5, `longPrompt` to `modelPricing` (2.1.334)"
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- "The npm package requires Node.js 18 or later."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Setting `CLAUDE_CODE_SUBAGENT_MODEL` by itself doesn't change the model the built-in Explore and Plan subagents run on."
- [Subagents in the SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/subagents) (official-docs) -- "The tool appears as "Agent" in tool_use blocks but as "Task" in the system:init tools list. Before Claude Code v2.1.63, tool_use blocks also named it "Task"."
- [Track cost and usage - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each request that hits the cache resets the timer"
- [Manage sessions - Claude Code Docs](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "A Haiku 5.5 request costs more per token when its prompt is longer than 100K tokens."
- [Environment variables - Claude Code Docs](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of characters of bash output that Claude Code reads back into a command's result. Default is 30000, maximum is 150000."
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The Claude Code SDK has been renamed to the Claude Agent SDK"
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."


### Official documentation: Claude Agent SDK
*Find the OFFICIAL documentation for "Claude Agent SDK": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

The current release of the TypeScript Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`, npm latest) is 0.3.358; it installs with npm and runs a bundled Claude Code binary. It covers the paid three-arm test: `query()`, programmatic `agents` with a per-helper `model`, hooks, and per-model token counts including helpers. The default settings would distort that test, because forks and built-in helpers run on the leader's model, the leader can override a helper's model per call, and `total_cost_usd` is only a client-side estimate. The SDK is also Claude-only in practice and not Apache-2.0, so the replay should not depend on it and the spec must say how each SDK feature maps to other providers.

**Key findings**
- Version: the npm registry 'latest' manifest shows 0.3.358, engines node >=18.14.0, license 'SEE LICENSE IN README.md'. Peer dependencies are zod ^4.0.0, @anthropic-ai/sdk >=0.93.0 and @modelcontextprotocol/sdk ^1.29.0. The native binary ships as per-platform optional dependencies.
- The changelog describes 0.3.355 to 0.3.358 as parity updates only. A search extract dates 0.3.358 to 2026-12-24 [uncertain]; the GitHub release pages returned HTTP 403, so the date was not confirmed.
- Install: `npm install @anthropic-ai/claude-agent-sdk`, with `ANTHROPIC_API_KEY` in the environment; the SDK does not load .env files. `npm ci --omit=optional` leaves no binary. The quickstart uses tsx, but Node itself can run the TypeScript.
- Node 22: type stripping is enabled by default and warning-free from 22.18.0, rated Release candidate on the 22.x docs. It does not allow enums, runtime namespaces, parameter properties or tsconfig paths. Imports need file extensions, type-only imports need `type`, and no type checking is done.
- Licence: use of the SDK is governed by Anthropic's Commercial Terms of Service, except where a component's LICENSE file says otherwise. It is not Apache-2.0 code.
- Helpers: `agents` takes AgentDefinition objects (`description` and `prompt` required; `tools`, `disallowedTools`, `model`, `maxTurns`, `effort`, `omitClaudeMd`, `autoCompactWindow`, `background` and others optional). `model` accepts an alias, a full ID or 'inherit'. No documented field caps report length, so the 150-word limit has to come from the prompt and be checked.
- Helper model order: (1) the per-call `model` argument the leader passes to the Agent tool, (2) the definition's `model`, (3) CLAUDE_CODE_SUBAGENT_MODEL, (4) the parent's model. Setting CLAUDE_CODE_SUBAGENT_MODEL with CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 (Claude Code v2.1.257+) forces one model on all subagents.
- Built-in Explore and general-purpose run on the parent's model by default, not on a cheap one. With an API key, a Fable parent gets Explore on Opus. CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1 removes all built-in types in non-interactive use.
- Forks are on by default from Claude Code v2.1.302. A fork inherits the whole conversation, system prompt, tools and model, and shares the parent's prompt cache. A non-fork subagent starts fresh with its own cache. Forks are stopped with a deny rule `Agent(fork)` or CLAUDE_CODE_FORK_SUBAGENT=0.
- The `haiku` alias resolves to Haiku 5.5 on the Anthropic API but to Haiku 4.5 on Bedrock, Google Cloud, Microsoft Foundry and Claude Platform on AWS.
- Result accounting: `usage` counts only the top-level loop. `total_cost_usd` and `modelUsage` include subagents. ModelUsage has inputTokens, outputTokens (thinking included), cacheReadInputTokens, cacheCreationInputTokens, optional 5m and 1h cache-write splits (SDK 0.3.311+), costUSD and costBasis.
- The docs call `total_cost_usd` and `costUSD` client-side estimates from a price table bundled at build time, not billing data. Per-step `output_tokens` on assistant messages is a placeholder; per-step input and cache counts are accurate.
- The OpenTelemetry `claude_code.api_request` event gives one record per request: model, input, output, cache read and cache creation tokens (5m/1h split from v2.1.300), cost_usd, request_id and query_source. User-defined agent names are replaced by 'custom' on the cost and token metrics unless OTEL_LOG_TOOL_DETAILS=1. SDK runs must use an OTLP exporter, not `console`.
- Provider billing records: the Usage and Cost API gives 1m, 1h or 1d buckets by model and API key, usually about 30 minutes late; cost data is daily only. It needs an Admin API credential that an individual Console account cannot create without first setting up an organization. It is now labelled legacy, with a beta Analytics API as successor.
- Cache lifetime with an API key defaults to 5 minutes for both the main conversation and subagents. It can be set per bucket with CLAUDE_CODE_PROMPT_CACHE_TTL and CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL (5m or 1h); 1h writes cost more. Each model has its own cache.
- Command-output trimming: a PostToolUse hook can return `updatedToolOutput`, but it must match the tool's output shape (Bash: stdout, stderr, interrupted, isImage). On a mismatch Claude can receive the original output instead.
- Settings isolation: omitting `settingSources` loads user, project and local settings and CLAUDE.md. `settingSources: []` turns these off, but managed policy, ~/.claude.json, auto memory and claude.ai connectors are controlled separately.
- Restart mechanics: a `query()` without `resume` or `continue` is a new conversation. `persistSession: false` avoids writing a transcript. In streaming mode `/clear` resets the running cost totals and the budget. Resumed sessions report the whole session's spend (from v2.1.277).
- Claude Code transcripts are JSONL under ~/.claude/projects/. The docs say the entry format is internal and changes between versions, so scripts that parse it can break on any release.
- Provider scope: the documented providers are the Claude API, Bedrock, Claude Platform on AWS, Google Cloud and Microsoft Foundry. Anthropic states it does not support routing Claude Code to non-Claude models through any gateway.

**Recommendations**
- Keep the free replay independent of the SDK: plain Node >=22.18 TypeScript that reads a neutral per-request record (model, input, output, cache read, cache write 5m and 1h, timestamp) and applies a versioned price table. Each provider or harness then needs only an input adapter.
- For the paid test, pin exactly 0.3.358 (no caret) when Phase 1 is built, and record the SDK and Claude Code versions in every result file. Do not vendor SDK code; state in the spec that it is a separately licensed external dependency. This research run changes no package.json.
- Give all arms one base configuration: `settingSources: []`, `strictMcpConfig: true`, full model IDs, the same explicit `systemPrompt`, `effort`, `permissionMode`, tool list and cache TTL, and a fresh working directory per run. Set CLAUDE_CODE_DISABLE_AUTO_MEMORY=1 and CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1 (stops a Haiku-class title request that would pollute the baseline). Spread `process.env` into `options.env`.
- Arm 1 (plain strong agent): deny the `Agent` tool.
- Arms 2 and 3: identical definitions and instruction, differing only in helper model (strong ID versus `claude-haiku-5-5`). Set it in both AgentDefinition.model and CLAUDE_CODE_SUBAGENT_MODEL with CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1. Set CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1, CLAUDE_CODE_FORK_SUBAGENT=0, CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1 and CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1.
- Add a yes/no validity check on every run: arm 1 shows no helper requests, arm 3 helper requests show only the pinned cheap ID, and arm 2 only the strong ID. A run that fails it is invalid, a rule to fix before any run.
- Define the 'agent's own built-in helper' rival as the stock built-ins left on, and report the model they actually ran on. Do not assume it is a cheap one.
- Compute money from returned token counts times the checked price table, not from `total_cost_usd`; report the SDK figure beside it. Capture per-request records with OTLP `api_request` events and OTEL_LOG_TOOL_DETAILS=1. Reconcile arm totals against the provider's usage records using a separate API key per arm or non-overlapping time windows.
- Set `maxBudgetUsd` per run below the spec's overall cap, leaving headroom for overshoot, and enforce the overall cap in the runner. Wrap `query()` in try/catch and count the cost of failed runs in money per correctly finished job.
- To have code copy the cited lines, keep helpers in the foreground and prototype a PostToolUse hook on the Agent tool that rewrites the report [uncertain]. This is inferred from the hook and subagent docs; no page read shows it for Agent results. Verify it before the spec relies on it.
- If a hook trims command output, test that the replacement reaches the model by checking the recorded tool result and token counts, and keep the full output on disk.
- In the spec, give the provider-neutral form of each SDK feature: a helper is a separate conversation on the reader model returning a short report; usage is the provider's usage fields; output trimming is a wrapper around the command tool; restart is a new conversation seeded with the note. State that the SDK harness is validated for Claude models only and that non-Claude providers need another harness.

**current version:** 0.3.358 (npm latest for @anthropic-ai/claude-agent-sdk; the release date 2026-12-24 is [uncertain])

**api surface**
- npm install @anthropic-ai/claude-agent-sdk; env ANTHROPIC_API_KEY
- query({ prompt: string | AsyncIterable<SDKUserMessage>, options?: Options }): Query, an AsyncGenerator<SDKMessage, void>
- Options: model, systemPrompt, agents, tools, allowedTools (pre-approves only), disallowedTools, permissionMode, canUseTool, settingSources, strictMcpConfig, cwd, env, effort, maxTurns, maxBudgetUsd, hooks, persistSession, resume, forkSession, pathToClaudeCodeExecutable, stderr
- AgentDefinition: { description, prompt, tools?, disallowedTools?, model?, maxTurns?, effort?, omitClaudeMd?, background?, autoCompactWindow?, skills?, mcpServers?, memory?, permissionMode? }
- SDKResultMessage: subtype success | error_max_turns | error_during_execution | error_max_budget_usd | error_max_structured_output_retries; total_cost_usd, usage, modelUsage, num_turns, session_id, duration_ms, is_error
- ModelUsage: inputTokens, outputTokens, thinkingTokens?, cacheReadInputTokens, cacheCreationInputTokens, [redacted:a long random-looking token]?, [redacted:a long random-looking token]?, costUSD, costBasis?
- SDKAssistantMessage: message.id (deduplicate on it), message.usage, parent_tool_use_id, agent_id?; SDKCompactBoundaryMessage: compact_metadata.trigger and pre_tokens
- hooks: PreToolUse (permissionDecision, updatedInput), PostToolUse (updatedToolOutput, additionalContext), SubagentStart, SubagentStop, PreCompact; tool hooks carry agent_id and agent_type inside subagents
- env: CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE, CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS, CLAUDE_CODE_FORK_SUBAGENT, CLAUDE_CODE_DISABLE_BACKGROUND_TASKS, CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH, CLAUDE_CODE_DISABLE_AUTO_MEMORY, CLAUDE_CODE_DISABLE_TERMINAL_TITLE, CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL
- OTel env: CLAUDE_CODE_ENABLE_TELEMETRY=1, OTEL_LOGS_EXPORTER=otlp, OTEL_EXPORTER_OTLP_PROTOCOL, OTEL_EXPORTER_OTLP_ENDPOINT, OTEL_LOGS_EXPORT_INTERVAL, OTEL_LOG_TOOL_DETAILS=1; event claude_code.api_request
- Provider records: GET /v1/organizations/usage_report/messages and /v1/organizations/cost_report (Admin API credential)

**pitfalls**
- Renamed package: @anthropic-ai/claude-code became @anthropic-ai/claude-agent-sdk. Since 0.1.0 the Claude Code system prompt is not included by default. The 0.1.0 change that stopped loading filesystem settings was later reverted, so omitting settingSources loads them.
- TypeScript `options.env` replaces the inherited environment (0.2.113+), so spread process.env into it.
- The V2 session API was removed in 0.3.142. In that release @anthropic-ai/sdk and the MCP SDK had not yet moved; they became peer dependencies in 0.3.143.
- The Agent tool was formerly named Task, and the init tools list still says 'Task'. Match both names.
- Subagents run in the background by default. The Agent result is then 'async_launched', the report arrives later, and extra result messages can appear. Read the last nonzero total, not the sum.
- The leader can pass a model alias on an Agent call, which beats the definition's model unless the FORCE variable is set.
- Forks bypass the cheap reader because they run on the parent's model with the full history.
- `usage` omits subagent tokens, assistant-message output_tokens is a placeholder, and messages from parallel tool calls share one ID. A log built from the message stream can therefore undercount output or double-count input.
- A session crash can zero the cost fields. A single-shot query() throws after yielding an error result. `maxBudgetUsd` is checked after each response, so spend can pass it.
- Omitted permissionMode now follows Claude Code's default (changes in 0.3.286 and 0.3.302). Since 0.3.347 some Bash commands that were auto-approved as read-only or under acceptEdits go to canUseTool and are denied without one, which could fail benchmark runs for reasons unrelated to the design.
- Since 0.3.162 native builds use embedded find and grep in Bash instead of registering Grep and Glob; name those tools in `tools` or `allowedTools` to keep them.
- Since 0.3.334 the auto-compact default is near 400K tokens on most 1M models. Record compact_boundary events so compaction is not mistaken for a restart effect.
- On most models a change of model or effort level misses the cache; some newer models keep it across effort changes on some setups. Keep both fixed within a run.
- With the `claude_code` preset and Opus 5, Claude Code adds a line telling Claude not to call the Agent tool unless asked; the page names Opus 5 only. Put the delegation instruction in the arm 2 and 3 prompts.
- Subagents load project CLAUDE.md unless `omitClaudeMd` is set (0.3.271+).
- The `console` OTel exporter corrupts the SDK's message channel. Export errors are silent by default, and short runs can drop buffered events.
- The `haiku` alias means different models on different providers.
- Parsing Claude Code transcript JSONL for the replay is fragile; record which version wrote each log.
- Third-party products may not offer claude.ai login or its rate limits without Anthropic's approval; use API keys.

*As of: 2026-12-25; @anthropic-ai/claude-agent-sdk 0.3.358 (npm latest), official Claude Code and Claude Platform docs as served on that date*

**Sources**
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview) (official-docs) -- "Use of the Claude Agent SDK is governed by Anthropic's Commercial Terms of Service"
- [Agent SDK quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart) (official-docs) -- "The TypeScript SDK installs its binary through npm optional dependencies"
- [Agent SDK reference: TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript) (official-docs) -- "When `settingSources` is omitted or `undefined`, `query()` loads user, project, and local settings."
- [Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Subagents in the SDK](https://code.claude.com/docs/en/agent-sdk/subagents) (official-docs) -- "By default, a subagent your main agent spawns runs in the background."
- [Create custom subagents (Claude Code)](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "By default, a subagent you define runs on the same model as the conversation that starts it."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache."
- [How the agent loop works](https://code.claude.com/docs/en/agent-sdk/agent-loop) (official-docs) -- "Spend can therefore pass the cap by up to the cost of that one response"
- [Work with sessions](https://code.claude.com/docs/en/agent-sdk/sessions) (official-docs) -- "set `persistSession: false` (TypeScript only). The session exists only in memory"
- [Manage sessions (Claude Code)](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions"
- [Use Claude Code features in the SDK](https://code.claude.com/docs/en/agent-sdk/claude-code-features) (official-docs) -- "To run without these, pass `settingSources: []`."
- [Intercept and control agent behavior with hooks (SDK)](https://code.claude.com/docs/en/agent-sdk/hooks) (official-docs) -- "To replace the tool's output before Claude sees it, set `updatedToolOutput`"
- [Hooks reference (Claude Code)](https://code.claude.com/docs/en/hooks) (official-docs) -- "The value must match the tool's output shape."
- [Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Two sources take precedence over it: a model Claude passes when it spawns the agent, and a `model` field in the agent's definition"
- [Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "haiku: Anthropic API Haiku 5.5; Amazon Bedrock, including Mantle, Haiku 4.5"
- [Monitoring (OpenTelemetry)](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "Other user-defined agent names are replaced with "custom"."
- [Observability with OpenTelemetry (SDK)](https://code.claude.com/docs/en/agent-sdk/observability) (official-docs) -- "Do not set `console` as an exporter value when running through the SDK."
- [Other LLM gateways](https://code.claude.com/docs/en/llm-gateway) (official-docs) -- "doesn't support routing Claude Code to non-Claude models through any gateway"
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The SDK no longer uses Claude Code's system prompt by default."
- [Usage and Cost API (legacy)](https://platform.claude.com/docs/en/build-with-claude/usage-cost-api) (official-docs) -- "an individual Claude Console account can't create an Admin API key"
- [TypeScript Agent SDK CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-agent-sdk-typescript/main/CHANGELOG.md) (repo) -- "`options.env` replaces `process.env` for the CLI subprocess instead of overlaying it."
- [npm registry: @anthropic-ai/claude-agent-sdk latest](https://registry.npmjs.org/@anthropic-ai/claude-agent-sdk/latest) (other) -- "version: 0.3.358; engines: node >=18.14.0"
- [Node.js 22 documentation: TypeScript](https://nodejs.org/docs/latest-v22.x/api/typescript.html) (official-docs) -- "v22.18.0: Type stripping is enabled by default."


### Official documentation: OpenAI API prompt caching
*Find the OFFICIAL documentation for "OpenAI API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

OpenAI prompt caching is a server-side feature of the Responses and Chat Completions APIs, with nothing to install. It works automatically, and for gpt-5.6 and later it is tuned with `prompt_cache_options` and `prompt_cache_breakpoint`. For Phase 1, price each request from the returned usage fields, including `cache_write_tokens`, against a per-model, per-lifetime price table, because OpenAI's write/read ratio is not a fixed 40. OpenAI's documentation hosts refused the fetches, so field names and parameters here come from its official SDK repositories, while prices, lifetime renewal and invalidation rules are search extracts only and marked [uncertain].

**Key findings**
- SDK docstring (opened): `prompt_cache_options` applies to gpt-5.6 and later. By default there is one implicit breakpoint. `mode` is `implicit` (default) or `explicit`. A request writes at most 4 breakpoints, and matching considers up to the latest 80.
- SDK docstring (opened): `explicit` mode with no explicit breakpoints means the request does not use caching.
- Lifetime (opened): Responses create and breakpoints accept `ttl` of `30m` (default) or `12h`. The Chat Completions and `responses/compact` parameter docstrings list `30m` as the only value. `ttl` is a minimum lifetime, and the backend may keep entries longer.
- SDK docstring (opened): `prompt_cache_retention` (`in_memory` or `24h`) is deprecated in favour of `prompt_cache_options.ttl`. gpt-5.5, gpt-5.5-pro and later support only `24h` for that field. It is a maximum retention and is independent of `ttl`.
- Responses usage fields (opened): `input_tokens`; `input_tokens_details.cached_tokens`, `.cache_write_tokens`, `.cache_write_tokens_details.ttl_30m_tokens` and `.ttl_12h_tokens`; `output_tokens`; `output_tokens_details.reasoning_tokens`; `total_tokens`.
- Chat Completions usage fields (opened): `prompt_tokens`; `prompt_tokens_details.cached_tokens` and `.cache_write_tokens`; `completion_tokens`; `total_tokens`.
- SDK changelog (opened, partly read): prompt cache diagnostics in 3.9.0 (2026-09-05); prewarming in 3.15.0 (2026-09-18); cache settings and key options in 3.32.0 (2026-10-16); 30-minute write usage counts in 3.36.0 (2026-10-21); 12-hour Responses caching and write usage in 3.45.0 (2026-11-03). Entries before 1.88.0 and part of the file were not read.
- Server-side compaction (opened): `context_management` takes `{type: 'compaction', compact_threshold}`, and `compaction` is the only supported type. A minimum threshold of 1000 is reported [uncertain: search extract].
- [uncertain: search extract] Write price on gpt-5.6 and later is 1.25x uncached input for 30m and 2.5x for 12h. Reads are 0.1x, or 0.05x on some models, and are the same for both lifetimes. Models before gpt-5.6 have no extra write charge.
- [uncertain: search extract] Renewal: a read on a 30m entry extends coverage to at least 30 minutes after that read. A read on a 12h entry keeps the later of the existing expiry or 30 minutes after the read, does not restart the 12h clock and adds no write charge.
- [uncertain: search extract] Before gpt-5.6, the default in-memory lifetime is about 5 to 10 minutes of inactivity, up to one hour.
- [uncertain: search extract] The minimum cacheable prompt is 1,024 tokens on gpt-5.6 and later, and varies with request settings on earlier models. Hidden system content does not count. Earlier models report cached tokens rounded down to multiples of 128.
- [uncertain: search extract] Diagnostic miss reasons: `model_changed`, `prompt_cache_key_changed`, `service_tier_changed`, `tools_changed`, `text_format_changed`, `reasoning_effort_changed`, `verbosity_changed`, `context_compacted`, `input_changed`.
- [uncertain: search extract] Standard prices per 1M tokens up to 272K input, as input / cached / 30m write / output. gpt-6-astra: $10 / $1.00 / $12.50 / $50. gpt-6.2-astra: $8 / $0.40 / $10 / $40 (12h write $20). gpt-6.1-sol and gpt-6.2-sol: $2 / $0.10 / $2.50 / $10 (12h write $5). gpt-6-sol: $2 / $0.20 / $2.50 / $10 (one changelog extract says cached $0.10). gpt-6-luna: $0.10 / $0.01 / $0.125 / $0.50.
- [uncertain: search extract] Long context and tiers: for gpt-6.1-sol, over 272K input tokens the whole request costs 2x on input and cache and 1.5x on output. Batch and Flex are 0.5x standard and Fast is 2x.
- [uncertain: derived from the extract prices] The 30m write/read ratio is 12.5 (gpt-6-astra, gpt-6-luna) or 25 (gpt-6.1-sol, gpt-6.2-sol, gpt-6.2-astra). With 12h writes it is 50 on the three 25-ratio models.
- No official price was found here for gpt-6.1-terra or gpt-6.3-astra, although both ids appear in the SDK's model list (opened).
- Failed calls, which do not mean the pages are absent. The proxy refused developers.openai.com, platform.openai.com, openai.com, cookbook.openai.com, community.openai.com and learn.microsoft.com. Some github.com HTML pages returned 403. Two raw.githubusercontent.com paths (the cookbook notebook and the Azure include file) returned 404.

**Recommendations**
- In the price table, key each row by provider, model, service tier and context band. Give it input, cache read, write price per lifetime, output, minimum lifetime, renewal rule and a mark (confirmed, different or not verifiable). Mark every OpenAI price 'not verifiable (search extract only)' until the pricing page is opened.
- Compute the restart factor as write price for the lifetime used divided by read price, per model, and do not hard-code 40. Where a model has no write charge, use the uncached input price as the cost of storing.
- Count cost per request as uncached x input + cached x read + writes per lifetime x write price + output x output price. Take uncached as `input_tokens - cached_tokens - cache_write_tokens` [uncertain: the subset relationship was not confirmed from an opened page]. Check this against one real usage record and the provider's billing before scoring. Do not add reasoning tokens a second time.
- In the replay, treat a missing `cache_write_tokens` in an old log as unknown, not zero, and report how many records lack it.
- Include the cheap model's own requests, with their cache writes, in the bill. For the OpenAI adapter, gpt-6-luna is the low-price candidate found [uncertain: price from search extract].
- Keep tools, model, service tier, reasoning effort, verbosity, text format and `prompt_cache_key` stable within a conversation. Put the running note and other changing text after the stable prefix [uncertain: invalidation list from search extract].
- Default to the 30m lifetime. Choose 12h only where the replay shows gaps over 30 minutes that repay the doubled write price [uncertain: price from search extract].
- Do not build a keep-alive on the assumption that it is free. A read costs the read price on the whole cached prefix, so price it in the replay against a restart. Do not rely on `prewarm` until its billing is verified [uncertain].
- Keep provider-specific features (breakpoints, diagnostics, compaction, 12h lifetime) optional in an adapter. For other providers, fall back to a stable append-only prefix, that provider's usage records and its own price row.
- Phase 1 needs no paid package. Call the HTTP API with Node 22's built-in fetch, or use openai-node (Apache-2.0, Node >= 22). API usage itself is billed.

**current version:** The API is the /v1 Responses and Chat Completions API; no separate version number for prompt caching was found. Official SDKs read: openai-python 3.76.1 (2026-12-23) and openai-node 7.82.1.

**api surface**
- POST /v1/responses: `prompt_cache_key`, `prompt_cache_options.{mode, ttl, comparison_response_id, prewarm}`, `context_management`
- `prompt_cache_breakpoint: {mode: 'explicit', ttl?: '30m'|'12h'}` on input content blocks
- POST /v1/responses/compact: `prompt_cache_key`, `prompt_cache_options`, `prompt_cache_retention`
- POST /v1/chat/completions: `prompt_cache_key`, `prompt_cache_options` (ttl 30m only)
- Responses usage: `usage.input_tokens`, `usage.input_tokens_details.{cached_tokens, cache_write_tokens, cache_write_tokens_details.{ttl_30m_tokens, ttl_12h_tokens}}`, `usage.output_tokens`
- Chat usage: `usage.prompt_tokens`, `usage.prompt_tokens_details.{cached_tokens, cache_write_tokens}`, `usage.completion_tokens`
- Response field `prompt_cache_diagnostics`, requested through `comparison_response_id` [uncertain: field name from search extract]

**pitfalls**
- `prompt_cache_retention` is deprecated. The SDK corrected its value from `in-memory` to `in_memory` (changelog 2.33.0 and 2.34.0, 2026).
- `ttl: '12h'` is listed for Responses create and breakpoints, but not for Chat Completions or compact.
- `explicit` mode with no breakpoints turns caching off for that request.
- Cache writes now appear as their own usage count. A parser that reads only `cached_tokens` misses the write premium on gpt-5.6 and later [uncertain: premium from search extract].
- [uncertain: search extract] Changing reasoning effort, tools, model, service tier, verbosity, text format or cache key, or compacting, can cause a miss. For gpt-6 and later the docs suggest appending a `configuration_update` input item instead of changing the request-level reasoning effort.
- [uncertain: search extract] Caching is best-effort and a key does not pin a machine. About 15 requests per minute per key can lead to overflow routing. Parallel helpers that share a prefix may therefore miss or write repeatedly.
- [uncertain: search extract] On gpt-5.6 and later the key is used for separate cache accounting. A different key per helper would pay the shared prefix write once per key.
- [uncertain: unconfirmed developer reports, search extracts only] A breakpoint on `function_call_output` may be accepted but write nothing; strict JSON schema output may block writes; requests that trigger native compaction may show zero cache reads and writes.
- [uncertain: search extract] A minimum lifetime does not guarantee a hit, and manual cache clearing is not available. The three test arms need distinct prefixes or recorded cache counts so that one arm's warm cache does not lower another's cost.
- The 2025 to 2026 model list and prices changed often. Record the model id and the price-table date with each run.

*As of: 2026-12-25. SDK facts were read from the main/master branches that day: openai-python 3.76.1 (released 2026-12-23) and openai-node 7.82.1. Search extracts for the documentation pages are of mixed age, some about 127 to 469 days old [uncertain].*

**Sources**
- [[opened in part] openai-python: response_create_params.py (official SDK API reference docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (official-docs) -- "Use `prompt_cache_options.ttl` instead."
- [[opened] openai-python: response_compact_params.py (official SDK API reference docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compact_params.py) (official-docs) -- "A key to use when reading from or writing to the prompt cache."
- [[opened] openai-python: response_input_text.py (breakpoint docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_input_text.py) (official-docs) -- "Marks the exact end of a reusable prompt prefix."
- [[opened] openai-python: response_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (repo) -- "Field names: cache_write_tokens, cached_tokens, cache_write_tokens_details, ttl_12h_tokens, ttl_30m_tokens"
- [[opened] openai-python: completion_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py) (repo) -- "Breakdown of tokens used in the prompt."
- [[opened] openai-python: completion_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py) (official-docs) -- "Field docstrings (paraphrased): prompt_cache_options is for gpt-5.6 and later; ttl 30m is the only supported value here."
- [[opened in part] openai-python CHANGELOG.md](https://raw.githubusercontent.com/openai/openai-python/main/CHANGELOG.md) (repo) -- "add 12-hour Responses caching and cache-write usage"
- [[opened] openai-python: chat_model.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/shared/chat_model.py) (repo) -- "gpt-6-luna"
- [[opened] openai-node package.json](https://raw.githubusercontent.com/openai/openai-node/master/package.json) (repo) -- "Version 7.82.1; license Apache-2.0; engines.node >=22.0.0"
- [[search extract only, page not opened] Prompt caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) (official-docs) -- "[uncertain] Search-tool paraphrase, not verbatim: 30m writes cost 1.25x and 12h writes 2.5x uncached input; a read extends a 30m entry."
- [[search extract only, page not opened] Prompt cache diagnostics](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics) (official-docs) -- "[uncertain] Search-tool paraphrase, not verbatim: reuse needs an exact prefix match and matching model, service tier and tools."
- [[search extract only, page not opened] Pricing](https://developers.openai.com/api/docs/pricing) (official-docs) -- "[uncertain] Search-tool paraphrase, not verbatim: gpt-6.1-sol $2 input, $0.10 cached, $2.50 30m write, $10 output."
- [[search extract only, page not opened] GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna) (official-docs) -- "[uncertain] Search-tool paraphrase, not verbatim: $0.10 input, $0.01 cached, $0.125 cache writes, $0.50 output."
- [[search extract only, page not opened] GPT-6.2 Astra model page](https://developers.openai.com/api/docs/models/gpt-6.2-astra) (official-docs) -- "[uncertain] Search-tool paraphrase, not verbatim: $8 input, $0.40 cached, $10 30m write, $20 12h write, $40 output."
- [[search extract only, page not opened] Developer forum: breakpoint on function_call_output never writes cache](https://community.openai.com/t/gpt-5-6-responses-api-breakpoint-on-function-call-output-is-accepted-but-never-writes-cache/1386415) (forum) -- "[uncertain] Search-tool paraphrase: the request is accepted but the breakpoint never creates a cache write."


### Official documentation: OpenAI API pricing
*Find the OFFICIAL documentation for "OpenAI API pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

OpenAI's price and prompt-caching pages could not be opened (the proxy refused the connection), so every dollar figure here comes from a search extract only [uncertain] and cannot mark an EVIDENCE.md price as confirmed. What I did open, OpenAI's official SDK source on GitHub, confirms per-request usage fields for cache reads and writes (split 30m/12h on Responses), the cache TTL settings, and the organization usage and cost endpoints. For the build, price each request from its own usage record with a dated per-model table, and derive the restart constant per model: the extracted prices give store/read ratios of 25 or 12.5 for 30-minute writes, not 40 [uncertain]. Nothing needs installing, since Node 22 can call the HTTP API directly; an API key is needed, and an admin key for the cost records.

**Key findings**
- FAILED CALLS, not 'nothing found': the proxy refused developers.openai.com, openai.com, platform.openai.com, help.openai.com and cookbook.openai.com. github.com/openai/openai-python/releases returned HTTP 403. raw.githubusercontent.com worked.
- Opened: Responses usage has input_tokens, input_tokens_details.cached_tokens, input_tokens_details.cache_write_tokens, an optional cache_write_tokens_details.{ttl_30m_tokens, ttl_12h_tokens}, output_tokens, output_tokens_details.reasoning_tokens and total_tokens.
- Opened: Chat Completions usage has prompt_tokens, completion_tokens and prompt_tokens_details.{cached_tokens, cache_write_tokens}. Its cache-write count is a single number with no TTL split.
- Opened: prompt_cache_options applies to gpt-5.6 and later, with mode 'implicit' (default) or 'explicit', ttl '30m' (default) or '12h', and prewarm. Up to four explicit breakpoints per request. ttl is a minimum lifetime, and entries may be kept longer.
- Opened: prompt_cache_retention ('in_memory' | '24h') is deprecated in favour of prompt_cache_options.ttl. For gpt-5.5, gpt-5.5-pro and future models only '24h' is supported.
- Search extract only [uncertain], Standard tier, USD per 1M tokens, prompts up to 272K, as input / cached read / 30m write / 12h write / output. gpt-6.3-astra: 8 / 0.40 / 10 / 20 / 40. gpt-6.2-sol: 2 / 0.10 / 2.50 / 5 / 10. gpt-6.1-sol: 2 / 0.10 / 2.50 / 5 / 10. gpt-6.1-terra: 1 / 0.05 / 1.25 / 2.50 / 5. gpt-6-luna: 0.10 / 0.01 / 0.125 / 0.25 / 0.50. Page: https://developers.openai.com/api/docs/pricing
- Search extract only [uncertain]: gpt-6-astra is 10 input, 1.00 cached, 12.50 write, 50 output. gpt-6-sol is 2 input, 0.20 cached, 2.50 write, 10 output. One extract also showed an unlabeled 4/20 block for gpt-6-astra.
- Search extract only [uncertain]: a 30m write costs 1.25x input and a 12h write 2.5x. A read costs 0.1x input on most models and 0.05x on some (the guide names gpt-6.1-sol and gpt-6.1-terra; the gpt-6.2-sol and gpt-6.3-astra prices also work out to 0.05x). Page: https://developers.openai.com/api/docs/guides/prompt-caching
- Derived from the extracted prices [uncertain]: 30m write over read is 25 for gpt-6.3-astra, 6.2-sol, 6.1-sol and 6.1-terra, and 12.5 for gpt-6-astra, gpt-6-sol and gpt-6-luna. With 12h writes the ratio doubles (50 or 25).
- Search extract only [uncertain]: above 272K input tokens the whole request is repriced at 2x input and cache rates and 1.5x output.
- Search extract only [uncertain]: Batch is 50% of Standard. Flex is also 50% where offered, but not for gpt-6.3-astra, gpt-6.2-astra or gpt-6.2-sol. Fast mode is 2x. Regional processing adds 10% for models released on or after 2026-03-05.
- Search extract only [uncertain], renewal: a read of a 30m entry extends it to at least 30 minutes past that read. A read of a 12h entry keeps the later of the existing expiry or read plus 30 minutes, and does not restart the 12-hour clock. Older models' in_memory entries last about 5-10 minutes idle (up to 1 hour), and 24h entries up to 24 hours.
- Search extract only [uncertain], what breaks the cache: any change to the rendered prefix before a breakpoint (tools, schemas, tool order, instructions, timestamps), a different model, compaction, or a changed reasoning effort. On GPT-6 and later, effort can reportedly be changed by appending a configuration update without losing the prefix.
- Search extract only [uncertain]: the minimum cacheable prompt is 1,024 tokens on GPT-5.6 and later. The guide suggests about 15 requests per minute per prompt_cache_key before traffic may overflow to machines with a cold cache.
- Search extract only [uncertain]: uncached input = input_tokens - cached_tokens - cache_write_tokens, and each of the three buckets is billed at its own rate.
- Opened: GET /organization/usage/completions and GET /organization/costs both require admin-key auth. Costs accept bucket_width '1d' only, with limit 1-180 (default 7), and group_by project_id, user_id, line_item, api_key_id, api_source, completion_window or model_family.
- Opened: the completions usage record includes input_uncached_tokens, input_cached_tokens, input_cache_write_tokens, input_cache_write_30m_tokens, input_cache_write_12h_tokens, output_tokens, num_model_requests, model, service_tier and batch.
- Opened: context_management supports type 'compaction' with compact_threshold. A compact() method exists and its CompactedResponse carries its own usage field.
- Question 5 relevance, search extract only [uncertain]: a different model processing the request is reported as a cache-miss reason, so a cheap-model fork should not be assumed to read the strong leader's stored prompt.

**Recommendations**
- For EVIDENCE.md, mark OpenAI prices 'not verifiable (official page blocked; search extract only)', noting any match or difference against the extract. Do not mark them 'confirmed'.
- Keep prices in a dated data table keyed by provider, model id, tier and context band, with fields input, cache_read, cache_write by TTL, output and source mark. The replay reads this table, so another provider only needs new rows.
- Compute the restart rule as (cache_write price / cache_read price) x (note + text to find again) / conversation size, using the TTL actually used. Never use a constant.
- Store the raw usage object, model id, service_tier and timestamp for every request, including helper and compaction requests. Compute money per job from these, and report tokens beside it.
- For the paid test, if an OpenAI arm is run, give each arm its own project and reconcile the per-request totals with /organization/costs grouped by project_id. State in advance what mismatch fails the check.
- Run at Standard tier with 30m ttl, and keep every request under 272K input tokens or price the long band explicitly.
- In the replay, price a pause longer than the cache lifetime as a full rewrite, using the lifetime rule of the recorded model. Treat hits as not guaranteed and prefer the recorded cached_tokens.
- Keep tools, instructions and reasoning effort unchanged within a conversation, and put changing text last.
- Avoid adding the openai package for Phase 1; plain fetch keeps the no-paid-dependency, Node 22 constraint simple and provider-neutral.
- Before any paid run, have someone with access re-open the official pricing and prompt-caching pages, since all prices here are extract-only [uncertain].

**current version:** The REST API is served as v1 [uncertain] and I saw no version number for the price list [uncertain]. Latest official SDK releases in their changelogs: openai-python 3.76.1 and openai-node 7.82.1, both dated 2026-12-23.

**api surface**
- No install needed: use Node 22 built-in fetch against https://api.openai.com/v1 with a bearer API key [uncertain]. The optional SDK is the npm package 'openai' (licence not checked [uncertain]).
- client.responses.create, HTTP POST /v1/responses [uncertain path]: model, instructions, input, service_tier, truncation, prompt_cache_key, prompt_cache_options {mode, ttl, prewarm, comparison_response_id}
- prompt_cache_breakpoint on content blocks, with prompt_cache_breakpoint.ttl overriding the request ttl (override rule from search extract [uncertain])
- response.usage: input_tokens, input_tokens_details.{cached_tokens, cache_write_tokens, cache_write_tokens_details.{ttl_30m_tokens, ttl_12h_tokens}}, output_tokens, output_tokens_details.reasoning_tokens
- response.service_tier: the tier actually used
- Chat Completions usage: prompt_tokens, completion_tokens, prompt_tokens_details.{cached_tokens, cache_write_tokens}
- context_management [{type:'compaction', compact_threshold}] and client.responses.compact(), only if a replay must price compaction
- GET /v1/organization/usage/completions (admin key; start_time required)
- GET /v1/organization/costs (admin key; start_time required; daily buckets only)

**pitfalls**
- Do not hard-code 0.1x reads or 40 as the store/read ratio. The extracted OpenAI ratios differ by model [uncertain].
- Do not add cached_tokens or cache_write_tokens on top of input_tokens; the extracted formula treats both as parts of it [uncertain].
- service_tier defaults to 'auto', which follows the project setting, and the tier used may differ from the one requested. Set 'default' and record response.service_tier.
- truncation 'auto' drops items from the start of the conversation, which would change the cached prefix (cache effect inferred). The default is 'disabled', which returns a 400 on overflow.
- Chat Completions usage cannot separate 30m from 12h writes. Use Responses if 12h is ever tested.
- One API reference extract says ttl supports only '30m', while the current Python SDK types list '30m' and '12h' [uncertain for server behaviour].
- prompt_cache_retention is deprecated. A search extract of the changelog says its default for non-ZDR organizations became '24h' instead of 'in_memory' on May 29 (year taken to be 2026) [uncertain].
- Search extract only [uncertain]: gpt-5, gpt-5-mini, gpt-5-nano, gpt-5-pro and o3 were scheduled for shutdown on 2026-12-11, and /v1/prompts on 2026-11-30. A community post lists GPT-4o and GPT-4.1 models for 2027-01-14. Page: https://developers.openai.com/api/docs/deprecations
- Long-context repricing above 272K applies to the whole request, not just the excess [uncertain].
- Daily cost buckets cannot price a single job or separate arms that share a project on the same day.
- Prices move between model point releases (gpt-6-sol cached 0.20 against gpt-6.2-sol 0.10 [uncertain]), so key the table on the exact model id. Aggregator sites showed stale or conflicting figures.
- The SDKs release very often and some 2026 releases changed types (for example python 3.64.0 provider.region, node 7.44.0 and 7.48.0). Pin an exact version if an SDK is used at all.

*As of: 2026-12-25 (SDK files read from the default branches that day). Price and guide figures are search extracts of unknown snapshot date [uncertain].*

**Sources**
- [openai-python: types/responses/response_usage.py (official SDK reference, generated from OpenAI's OpenAPI spec)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (official-docs) -- "The number of input tokens that were written to the cache."
- [openai-python: types/responses/response_create_params.py (official parameter reference docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (official-docs) -- "The minimum lifetime applied to every implicit and explicit cache breakpoint written by the request."
- [openai-python: types/completion_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py) (official-docs) -- "cache_write_tokens"
- [openai-python: types/admin/organization/usage_costs_response.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/admin/organization/usage_costs_response.py) (official-docs) -- "input_cache_write_30m_tokens"
- [openai-python: types/admin/organization/usage_costs_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/admin/organization/usage_costs_params.py) (official-docs) -- "1d"
- [openai-node: resources/admin/organization/usage.ts](https://raw.githubusercontent.com/openai/openai-node/master/src/resources/admin/organization/usage.ts) (repo) -- "__security: { adminAPIKeyAuth: true }"
- [openai-node: resources/responses/responses.ts (first part of file read)](https://raw.githubusercontent.com/openai/openai-node/master/src/resources/responses/responses.ts) (repo) -- "Compact a conversation. Returns a compacted response object."
- [openai-python CHANGELOG (first part read)](https://raw.githubusercontent.com/openai/openai-python/main/CHANGELOG.md) (repo) -- "add 12-hour Responses caching and cache-write usage"
- [openai-node CHANGELOG (first part read)](https://raw.githubusercontent.com/openai/openai-node/master/CHANGELOG.md) (repo) -- "7.82.1"


### Official documentation: Google Gemini API context caching
*Find the OFFICIAL documentation for "Google Gemini API context caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Google's caching has two forms: implicit (automatic prefix discount) and explicit (`cachedContents` objects with a TTL and hourly storage billing, on `v1beta` only). Google's cookbook says Gemini 4 and Helium models support implicit caching only, and nothing needs installing beyond an optional SDK, `@google/genai` 3.12.0. For this build, re-price Gemini from its own usage fields and a dated, per-model price table, without reusing another provider's write/read ratio. The Gemini Developer API guide and price page on ai.google.dev could not be opened (proxy refused), so prices here come from Google Cloud's pricing page and may not match the Developer API.

**Key findings**
- Failed calls, which do not mean the information is absent: the proxy refused ai.google.dev (caching guide, pricing page, caching API reference), docs.cloud.google.com (two caching overview URLs) and developers.googleblog.com. The js-genai releases page on github.com returned HTTP 403.
- REST surface, from the v1beta discovery document (revision 20261223): `cachedContents` has create (POST), list (GET), get (GET), patch (PATCH) and delete (DELETE).
- `CachedContent` requires an immutable `model` (`models/{model}`). `contents`, `systemInstruction`, `tools` and `toolConfig` are input-only and immutable. Expiry is set with `ttl` or `expireTime`. `usageMetadata.totalTokenCount` gives the tokens the cache holds.
- `GenerateContentRequest` takes `cachedContent` (`cachedContents/{id}`) and `cacheControl`. The two cannot be combined unless `cacheControl.mode` is `OFF`; otherwise the API returns `INVALID_ARGUMENT`.
- `UsageMetadata` includes `promptTokenCount` (includes cached tokens), `cachedContentTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`, `toolUsePromptTokenCount`, `totalTokenCount`, `serviceTier` and per-modality details. The property list read contains no cache-write count and no storage charge.
- Google's cookbook: explicit caching is supported on Gemini 3 models and `gemini-2.5-flash-lite`. `gemini-helium` and the `gemini-4-*` models cache automatically and do not support explicit creation. For those, repeated prefixes of at least 4,096 tokens get a discount.
- Google's cookbook: an explicit cache lives one hour by default, its TTL can be changed with `caches.update`, a cache works only with the model that created it, and it should be deleted when unused because storage keeps being billed.
- The SDK README says implicit caching on Interactions is best effort: keep the shared prefix (system instruction, tools, start of input) first and identical, and check `usage.total_cached_tokens`. Some calls may report 0.
- Google Cloud price page, Standard tier, global endpoint, prompts up to 200K, USD per 1M tokens as input / cached input / output. Gemini 4 Titanium 6.00/0.30/30. Neon 3.00/0.15/15. Carbon and Argon 4.00/0.20/20 (from 2026-12-01). Hydrogen and Helium 1.50/0.075/7.50. 3.1 Pro Preview 2.00/0.20/12.
- Same page, cheaper reader candidates: 3.5 Flash-Lite 0.30/0.03/2.50, 3.1 Flash-Lite 0.25/0.025/1.50, 2.5 Flash-Lite 0.10/0.01/0.40. Gemini 3.8, 3.7 and 3.6 Flash are 0.75/0.075/3.75 through 2026-12-31 and 1.50/0.15/7.50 from 2027-01-01.
- Same page, explicit cache storage per 1M tokens per hour: 4.50 USD for Gemini 3.1 Pro, 3 Pro and 2.5 Pro; 1.00 USD for the listed Flash and Flash-Lite models.
- Same page: Gemini 4 cache-write pricing starts 2027-01-12, for example 3.75 USD per 1M for Neon and 7.50 USD for Titanium, which is 1.25x their input price.
- My arithmetic from those prices: cached input is 0.1x input on the listed Gemini 2.5, 3.x models and 0.05x on Gemini 4. A write/read price ratio is therefore 10 on 2.5 and 3.x (write at input price), 20 on Gemini 4 now, and 25 on Gemini 4 from 2027-01-12. This leaves out hourly storage for explicit caches.
- Search extract only, page not opened (https://ai.google.dev/gemini-api/docs/generate-content/caching): implicit caching is on by default for Gemini 2.5 and newer with no storage fee, and explicit caching is in Beta for Gemini 3 and 2.5 [uncertain]. Gemini 3.8 Flash and 3.5 Flash have a 4,096-token minimum [uncertain]. No Flash-Lite minimum was seen [uncertain].
- Search extract only: the Interactions API does not support explicit caching [uncertain].

**Recommendations**
- For the Google column of the question 6 table, renewal: explicit TTL is set at creation and changed by PATCH. Whether a cache read renews it, and how long implicit entries live, are not verified [uncertain].
- Google column, storing and reading: explicit storage is billed per token-hour and cached reads at the model's cached-input price, both from the Cloud price page. The explicit cache creation charge and Developer API price parity are not verified [uncertain].
- Google column, what breaks it: a changed prefix (SDK README), a different model (cookbook), expiry or deletion (cookbook), and `cacheControl.mode=OFF` stopping new writes (discovery document and SDK changelog). Treat implicit hits as best effort, never guaranteed.
- In the free replay, price Gemini as (promptTokenCount - cachedContentTokenCount) at the input or write rate, cachedContentTokenCount at the cached rate, and candidatesTokenCount plus thoughtsTokenCount at the output rate. Billing thoughts as output, and tool-use tokens as input on top of the prompt count, are assumptions to verify [uncertain].
- Key the price table by model, tier, prompt-size band and effective date, and compute the restart threshold from it. Do not carry the 40 multiplier over to Gemini.
- For explicit caches, add storage to money per finished job as cached tokens x hours alive x storage rate, and log create, update and delete times, because the per-request usage record does not carry that charge.
- Do not make the design depend on explicit caching, since newer Gemini models do not offer it. Keep a stable prefix for implicit caching and keep the index layer outside any provider cache.
- Phase 1 needs no Google dependency: the replay needs only the price table and recorded usage fields. If Gemini is called later, plain `fetch` to REST avoids a dependency; if the SDK is used, pin an exact version and set `apiVersion: 'v1beta'` for `caches`.
- Before fixing pass marks, re-check prices against the Developer API price page from a network that can reach it, and mark them not verifiable until then.

**current version:** Gemini API: `v1` is the stable version, but `cachedContents` is served on `v1beta` (discovery revision 20261223). JavaScript SDK `@google/genai` 3.12.0, released 2026-12-18.

**api surface**
- POST v1beta/cachedContents: create, with model, contents, systemInstruction, tools, toolConfig, displayName, and ttl or expireTime
- GET v1beta/cachedContents (list) and GET v1beta/cachedContents/{id}
- PATCH v1beta/cachedContents/{id}: change expiry
- DELETE v1beta/cachedContents/{id}
- generateContent request fields: cachedContent, cacheControl.mode
- Response usageMetadata: promptTokenCount, cachedContentTokenCount, candidatesTokenCount, thoughtsTokenCount, toolUsePromptTokenCount, totalTokenCount, serviceTier
- Interactions response: usage.total_cached_tokens
- SDK (optional): npm install @google/genai; ai.caches.create, list, get, update, delete; Node >=22; apiVersion 'v1beta'

**pitfalls**
- SDK 3.0.0 (2026-11-06) changed the Developer API default from `v1beta` to `v1`, where `caches` is not available. Set `v1beta` explicitly.
- SDK 3.0.0 also raised the minimum Node version to 22.
- The SDK README advises pinning below 3.0.0 to avoid unexpected breaking changes, although 3.12.0 is current. Pin an exact version and test upgrades.
- SDK 2.0.0 (2026-05-07) made breaking changes to Interactions, including renamed stream events and a new `response_format`.
- Explicit caching is not offered on Gemini 4 or Helium models, so code that creates a cache cannot be moved to them unchanged.
- From 2027-01-12, Gemini 4 cache writes are priced at 1.25x input on the listed examples. A replay dated before that understates later cost.
- Gemini 3.8, 3.7 and 3.6 Flash prices double on 2027-01-01, and prompts over 200K tokens are billed at long-context rates.
- The discovery document says `totalTokenCount` is prompt plus tool-use prompt, thoughts and candidates, with cached tokens inside the prompt count. The cookbook text, as returned by the fetch tool, says cached tokens are excluded from the total. Compute cost from the separate fields, not the total.
- Developer forum titles and extracts report implicit caching missing on long repeated prefixes, including on Gemini 4; these are user reports, not opened or confirmed [uncertain].
- Search extract only: a five-minute minimum lifetime for discounted reads and up to 12 hours of durable implicit-cache storage on Gemini 4 were reported by third-party summaries [uncertain].

*As of: 2026-12-25 (v1beta discovery revision 20261223; @google/genai 3.12.0 of 2026-12-18)*

**Sources**
- [Generative Language API v1beta discovery document](https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta) (official-docs) -- "Content that has been preprocessed and can be used in subsequent request to GenerativeService."
- [Google Cloud: Gemini pricing (Vertex AI / Gemini Enterprise Agent Platform)](https://cloud.google.com/vertex-ai/generative-ai/pricing) (official-docs) -- "Gemini 4 cache write pricing takes effect January 12, 2027"
- [google-gemini/cookbook: Caching quickstart notebook](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (repo) -- "client.caches.update(name=apollo_cache.name, config=types.UpdateCachedContentConfig(ttl="7200s"))"
- [googleapis/js-genai CHANGELOG](https://raw.githubusercontent.com/googleapis/js-genai/main/CHANGELOG.md) (repo) -- "The Live API and context caching (`caches`) are not available on `v1`."
- [googleapis/js-genai README](https://raw.githubusercontent.com/googleapis/js-genai/main/README.md) (repo) -- "npm install @google/genai"
- [googleapis/js-genai package.json](https://raw.githubusercontent.com/googleapis/js-genai/main/package.json) (repo) -- "version 3.12.0; engines node >=22.0.0; license Apache-2.0"
- [googleapis/js-genai src/caches.ts](https://raw.githubusercontent.com/googleapis/js-genai/main/src/caches.ts) (repo) -- "class Caches: list, create, get, delete, update"


### Official documentation: Google Gemini API pricing
*Find the OFFICIAL documentation for "Google Gemini API pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

Google's pricing and caching pages on ai.google.dev could not be opened (proxy refused), so the prices here come from Google Cloud's Vertex / Agent Platform page; whether the Gemini Developer API charges the same is [uncertain]. The cached read price is 10% of input on the Gemini 3.x models and 5% on Gemini 4, and several prices change around the turn of 2027, so the replay needs a dated price table. The response usage fields show cached reads but have no cache-write count, so from 12 January 2027 the Gemini 4 write surcharge cannot be read directly from usage records. Phase 1 needs no install, only a price table and, if Gemini is run, REST calls or @google/genai on Node 22.

**Key findings**
- Failed calls, not missing documentation: the proxy refused ai.google.dev (pricing, caching), docs.cloud.google.com (context-cache overview, model versions) and developers.googleblog.com. Items below marked 'search extract only' were not opened.
- Opened, Google Cloud pricing, Standard tier, global endpoint, prompts up to 200K, USD per 1M tokens (input / cached input / output): gemini-3.1-flash-lite 0.25 / 0.025 / 1.50 (text, image, video input); gemini-3.5-flash-lite 0.30 / 0.03 / 2.50; gemini-2.5-flash-lite 0.10 / 0.01 / 0.40.
- Same page, strong models: Gemini 3.1 Pro Preview 2.00 / 0.20 / 12.00 (above 200K: 4.00 / 0.40 / 18.00). Gemini 4 Hydrogen and Helium 1.50 / 0.075 / 7.50; Neon 3.00 / 0.15 / 15.00; Titanium 6.00 / 0.30 / 30.00; Carbon and Argon 4.00 / 0.20 / 20.00 from 1 December 2026 (2.00 / 0.10 / 10.00 before).
- Same page: Gemini 3.6, 3.7 and 3.8 Flash cost 0.75 / 0.075 / 3.75 through 31 December 2026 and 1.50 / 0.15 / 7.50 from 1 January 2027.
- Same page, storage for explicit caches, per 1M tokens per hour: 4.50 for Gemini 2.5 Pro, 3 Pro and 3.1 Pro; 1.00 for Flash and Flash-Lite models. No Gemini 4 storage row was seen. For 3.8 Flash, search extracts of the Developer API pricing page give 0.50 through 31 December 2026 [uncertain], which differs from the Cloud page's 1.00.
- Same page, Gemini 4 cache write, effective 12 January 2027, Standard global: Hydrogen and Helium 1.875, Neon 3.75, Titanium 7.50 (1.25 x input). Carbon and Argon show N/A. A search extract of third-party GitHub notes says they are billed at 5.00 [uncertain].
- Developer API caching docs, search extract only (https://ai.google.dev/gemini-api/docs/generate-content/caching): from 12 January 2027 all Gemini 4 cache writes cost 1.25 x base input, reads stay at 0.05 x, the default minimum TTL is 5 minutes, and Gemini 3 and earlier are unchanged [uncertain].
- Renewal. Explicit cache: default TTL is 1 hour and can be updated to keep the cache alive (opened, Google cookbook). Implicit cache: best effort, up to 24 hours in RAM, and keep-alive requests do not guarantee a prefix stays cached (search extract only) [uncertain].
- What breaks or limits a cache: explicit caches are model-specific (opened, cookbook). Gemini 4 and Helium support implicit caching only, at 95% off repeated prefixes of 4,096 tokens or more (opened, cookbook). Changing the prefix, for example a timestamp in the system prompt, causing a miss is forum advice seen in a search extract [uncertain].
- Gemini 4 always bills at least the last 2,050 tokens of every request at the standard input rate (search extract of the Developer API caching docs only) [uncertain].
- Opened, v1beta discovery document revision 20261223: UsageMetadata has promptTokenCount (includes cached tokens), cachedContentTokenCount, candidatesTokenCount, thoughtsTokenCount, toolUsePromptTokenCount, totalTokenCount, serviceTier and four per-modality detail lists. It has no cache-write field.
- Opened, same document: generateContent accepts cacheControl (RequestCacheControl) with mode OFF, which stops cache writes for that request while still allowing cached reads.
- Opened, Cloud pricing: requests that do not return 200 are not charged for input or output. One exception: from 13 November 2026, Gemini 4 completions over 32K tokens are charged for retrievable tokens even if the request fails on a timeout.
- Derived from the opened list prices, not a Google statement: the store-to-read ratio for implicit caching is 10 on Gemini 3.x (write at plain input), 20 on Gemini 4 before 12 January 2027, and 25 afterwards where the 1.25 x write applies. None of these is 40.

**Recommendations**
- In the price table, key each row by provider, surface (Developer API or Vertex), model ID, tier, context band and effective date. Price every recorded request at the rate in force on its own date, and show the post-January 2027 rates as a second column.
- Mark each Gemini price in EVIDENCE.md as 'not verifiable' for the Developer API. Where the Cloud page matches or differs, record that separately as a Vertex price, with the value found.
- Compute the restart multiplier from the table (store price over read price) instead of hard-coding 40. For explicit caches, add the storage term: tokens x hourly storage price x hours held.
- Normalise Gemini usage as: uncached input = promptTokenCount - cachedContentTokenCount; cached input = cachedContentTokenCount (treat a missing value as 0 [uncertain]); output = candidatesTokenCount + thoughtsTokenCount. Billing thinking tokens at the output rate is from a search extract of the release notes [uncertain]. Price toolUsePromptTokenCount as input and check it against a bill before relying on it [uncertain].
- For Gemini 4 from 12 January 2027, either send cacheControl mode OFF on one-off requests, or price uncached tokens of cache-eligible requests at the write rate and label that figure as inferred, not read from usage records.
- Do not build any saving on keep-alive or a guaranteed implicit hit. Count only cachedContentTokenCount actually reported.
- If a Gemini cheap reader is used, prefer gemini-3.1-flash-lite (cheaper) or gemini-3.5-flash-lite (later retirement) and keep the ID in configuration. Do not pick a gemini-2.5 model despite its lower price: Google's skill file lists gemini-2.5-* as deprecated.
- Keep the provider layer behind a small interface. Plain REST via Node 22's built-in fetch avoids a dependency; if the SDK is used, pin its major version (it is Apache-2.0 [uncertain]).

**current version:** Gemini API: v1 is the SDK default since @google/genai 3.0.0 (2026-11-06), but context caching requires v1beta. Latest JS SDK is 3.12.0 (2026-12-18). The pricing page carries no version number.

**api surface**
- POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent, with optional cachedContent (cachedContents/{id}) and cacheControl.mode = OFF
- Response usageMetadata: promptTokenCount, cachedContentTokenCount, candidatesTokenCount, thoughtsTokenCount, toolUsePromptTokenCount, totalTokenCount, serviceTier
- Explicit caches (v1beta, not on Gemini 4 or Helium): SDK ai.caches, including TTL update; default TTL 1 hour
- Install, only if the SDK is used: npm install @google/genai (Node.js 22 or later for 3.x)
- Authentication by API key on a billed project; the header name and billing setup were not checked on an opened page [uncertain]
- Model IDs for the price table: gemini-3.1-flash-lite, gemini-3.5-flash-lite (cheap); gemini-4-carbon, gemini-4-neon, gemini-helium, gemini-4-hydrogen (strong)

**pitfalls**
- @google/genai 3.0.0 (2026-11-06): the default Developer API version changed from v1beta to v1, caching is unavailable on v1, and minimum Node.js rose from 20 to 22.
- Prices move inside and just after the research window: Carbon and Argon doubled on 1 December 2026; Gemini 3.6 to 3.8 Flash double on 1 January 2027; Gemini 4 cache writes become 1.25 x input on 12 January 2027.
- No cache-write token count exists in UsageMetadata, so usage-based cost tracking can understate Gemini 4 cost after 12 January 2027.
- The Cloud pricing page is for Vertex / Agent Platform, has higher non-global rates for Gemini 3 and later, and charges all tokens at long-context rates when input exceeds 200K.
- Search extracts of the Developer API release notes say gemini-2.5-flash requests route to gemini-3.5-flash-lite from 1 December 2026 and bill at its rates, so a recorded model name may not be the model billed [uncertain].
- Search extract of the deprecations page: gemini-3.1-flash-lite has an earliest shutdown date of 7 May 2027, replaced by gemini-3.5-flash-lite [uncertain].
- Search extracts say temperature, top_p and top_k were deprecated on 21 July 2026 and thinking_level replaces thinking_budget [uncertain].
- SDK changelog 2.11.0 removed cached_content from the Interactions API, so do not assume explicit caching works there; this build's surface is generateContent.
- Implicit-cache hits are reported as inconsistent on Google's developer forum, some only above the documented minimum (search extract only) [uncertain].

*As of: 2026-12-25. Cloud pricing page as fetched that day; discovery document revision 20261223; @google/genai changelog up to 3.12.0 (2026-12-18).*

**Sources**
- [Google Cloud: Gemini Enterprise Agent Platform generative AI pricing](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing) (official-docs) -- "You're charged only for requests that return a 200 response code."
- [Gemini API v1beta discovery document (revision 20261223)](https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta) (official-docs) -- "Optional. Request-level prefix caching controls. When omitted, the project or platform default applies."
- [googleapis/js-genai README](https://raw.githubusercontent.com/googleapis/js-genai/main/README.md) (repo) -- "Starting from SDK version 3.0.0, Node.js version 22 or later is required."
- [googleapis/js-genai CHANGELOG](https://raw.githubusercontent.com/googleapis/js-genai/main/CHANGELOG.md) (repo) -- "The Live API and context caching (`caches`) are not available on `v1`."
- [googleapis/js-genai src/types.ts](https://raw.githubusercontent.com/googleapis/js-genai/main/src/types.ts) (repo) -- "Usage metadata about the content generation request and response."
- [google-gemini/cookbook: Caching quickstart](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (repo) -- "by default it is only saved for an hour."
- [google-gemini/gemini-skills: gemini-api-dev SKILL.md](https://raw.githubusercontent.com/google-gemini/gemini-skills/main/skills/gemini-api-dev/SKILL.md) (repo) -- "Deprecated, never use: gemini-2.5-*, gemini-2.0-*, gemini-1.5-*, gemini-4-argon"


### Official documentation: Node.js 22 TypeScript type stripping
*Find the OFFICIAL documentation for "Node.js 22 TypeScript type stripping": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

For this build, use Node.js 22.18.0 or later (current 22.x is 22.24.0, released 2026-12-09), where `node file.ts` runs erasable TypeScript with no flag and no experimental warning. In the 22 line the feature is still marked "Stability: 1.2 - Release candidate", it does no type checking and it ignores tsconfig.json, so type checking needs a separate `tsc --noEmit` step. Node 22 reaches end of life on 2027-04-30, about four months after the date of this research (2026-12-25).

**Key findings**
- Latest 22.x is v22.24.0 'Jod' (LTS), dated 2026-12-09. It is a security release, and its release page mentions nothing about TypeScript, amaro or type stripping.
- Release schedule for v22: start 2024-04-24, LTS 2024-10-29, maintenance 2025-10-21, end 2027-04-30. The site also lists v24.24.0 and v26.15.1 as LTS.
- Type stripping was added in v22.6.0 behind `--experimental-strip-types`. The v22.17.0 docs still require that flag and rate the feature 'Stability: 1 - Active development'.
- v22.18.0 (2025-07-31) enabled type stripping by default and removed the experimental warning. The opt-out is `--no-experimental-strip-types`. The release post called the feature experimental and subject to change.
- The v22.24.0 docs rate type stripping 'Stability: 1.2 - Release candidate'. The docs for v26.15.1 say it became stable in v24.12.0 and v25.2.0; their history lists no 22.x version for that.
- Node replaces inline type annotations with whitespace and does no type checking. Line numbers are preserved, so no source maps are generated or needed.
- Without `--experimental-transform-types` (added v22.7.0), `enum`, namespaces with runtime code, parameter properties and import aliases are unsupported. The documented error is ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX (added v22.14.0). Decorators cause a parser error.
- File extensions are mandatory in imports (`./file.ts`), type-only imports need the `type` keyword, `.tsx` is unsupported, and tsconfig.json is not read (no `paths`).
- Node refuses to process TypeScript files under any `node_modules` path (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING, added v22.6.0).
- The docs recommend TypeScript 5.8 or newer with noEmit, target esnext, module nodenext, rewriteRelativeImportExtensions, erasableSyntaxOnly and verbatimModuleSyntax. erasableSyntaxOnly makes TypeScript report constructs that have runtime behaviour.
- `node --test` also matches `.ts`, `.mts` and `.cts` test file patterns by default, unless `--no-experimental-strip-types` is supplied.
- The official v22 download archive offers v22.24.0 binaries, source tarball and signed SHASUMS under https://nodejs.org/dist/v22/. The pages as fetched showed no nvm or package-manager install commands.
- Not retrieved: the GitHub release page for v22.18.0 (HTTP 403) and the typescriptlang.org TypeScript 5.8 notes (proxy refused). The nodejs.org release post and the TypeScript-Website repository source were opened instead. The 22.x changelog was read only in its first part.

**Recommendations**
- Require `"engines": { "node": ">=22.18.0" }` so no flag is needed, and run replay and test work on 22.24.0 to include the December 2026 security fixes. Record the exact `node --version` with the results.
- Set `"type": "module"` in the nearest package.json and write `.ts` ES modules that are run as `node path/to/script.ts`.
- Use only erasable syntax: no enum, runtime namespace, parameter properties, import aliases or decorators. Use union types or `as const` objects in place of enums.
- Do not rely on `--experimental-transform-types`, which was removed in v26.0.0.
- Write relative imports with the `.ts` extension and use `import type` or inline `type` for type-only imports. Do not use tsconfig `paths`; use `#` subpath imports if an alias is needed.
- Add the documented tsconfig settings and run `tsc --noEmit` as a separate check, with TypeScript 5.8 or newer as a free development dependency. A successful `node` run does not show that the types are correct.
- Run tests with the built-in `node --test`, naming files `*.test.ts`.
- Do not add tsx or another loader: built-in stripping covers this build if the syntax limits are kept.
- Note in the spec that Node 22 ends on 2027-04-30, and keep the code free of 22-only behaviour so it can also run on 24 or 26. This meets the locked Node 22 constraint without changing it.

**current version:** Node.js 22.24.0 (LTS 'Jod', 2026-12-09); type stripping in the 22 line is Stability 1.2 (Release candidate), on by default since 22.18.0

**api surface**
- `node file.ts`: runs erasable TypeScript with no flag on 22.18.0 and later
- `node --test`: picks up `*.test.ts`, `*-test.ts`, `*_test.ts`, `test-*.ts`, `test.ts` and `test/**/*.ts` (also .mts and .cts) by default
- package.json: `"type": "module"` and `"engines": { "node": ">=22.18.0" }`
- Imports: `import { x } from './mod.ts'` and `import type { T } from './types.ts'`
- tsconfig.json (read by tsc only): noEmit, target esnext, module nodenext, rewriteRelativeImportExtensions, erasableSyntaxOnly, verbatimModuleSyntax
- `tsc --noEmit` with TypeScript 5.8 or newer, for type checking outside Node
- `--no-experimental-strip-types`: the opt-out flag, not to be used by this build

**pitfalls**
- On 22.6.0 to 22.17.x, `node file.ts` needs `--experimental-strip-types`, so a bare `>=22` engine range is too loose.
- No type checking happens at run time; type errors run silently.
- A missing `type` keyword on a type-only import causes a runtime error.
- Extensionless relative imports fail.
- enum, runtime namespaces, parameter properties, import aliases and decorators fail without transformation, and decorators fail at parse time.
- tsconfig.json is ignored by Node, including `paths` and downlevelling.
- TypeScript files under node_modules are refused, so a tool shipped as an installed package cannot ship only `.ts` files.
- `.tsx` is unsupported, and TypeScript syntax does not work in the REPL, `node --check` or `inspect`.
- `--experimental-transform-types` was removed in Node 26.0.0, so code that relies on it will not carry forward.
- The feature is a release candidate in 22.x, not stable, and patch releases update the bundled amaro stripper (for example 1.1.8 in 22.22.3), so record the exact Node version.
- Node 22 is in maintenance and ends on 2027-04-30.

*As of: 2026-12-25; Node.js v22.24.0 documentation and release (2026-12-09)*

**Sources**
- [Modules: TypeScript (Node.js v22.24.0 documentation)](https://nodejs.org/docs/latest-v22.x/api/typescript.html) (official-docs) -- "Node.js will replace inline type annotations with whitespace, and no type checking is performed."
- [Command-line API (Node.js v22.24.0 documentation)](https://nodejs.org/docs/latest-v22.x/api/cli.html) (official-docs) -- "Disable experimental type-stripping for TypeScript files."
- [Test runner (Node.js v22 documentation)](https://nodejs.org/docs/latest-v22.x/api/test.html) (official-docs) -- "Unless --no-experimental-strip-types is supplied, the following additional patterns are also matched"
- [Errors (Node.js v22 documentation)](https://nodejs.org/docs/latest-v22.x/api/errors.html) (official-docs) -- "Type stripping is not supported for files descendent of a node_modules directory."
- [Modules: TypeScript (Node.js v22.17.0 documentation)](https://nodejs.org/docs/v22.17.0/api/typescript.html) (official-docs) -- "The flag --experimental-strip-types enables Node.js to run TypeScript files."
- [Modules: TypeScript (Node.js v26.15.1 documentation)](https://nodejs.org/api/typescript.html) (official-docs) -- "v25.2.0, v24.12.0: Type stripping is now stable."
- [Node.js 22.18.0 (LTS) release post](https://nodejs.org/en/blog/release/v22.18.0) (official-docs) -- "Node.js can run TypeScript files without extra configuration"
- [Node.js 22.24.0 (LTS) release post](https://nodejs.org/en/blog/release/v22.24.0) (official-docs) -- "This is a security release."
- [Node.js previous releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "22 | Jod | LTS | v22.24.0"
- [Node.js v22 download archive](https://nodejs.org/en/download/archive/v22) (official-docs) -- "node-v22-linux-x64.tar.xz"
- [Node.js release schedule (schedule.json)](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json) (repo) -- ""v22": {"start": "2024-04-24", "lts": "2024-10-29", "maintenance": "2025-10-21", "end": "2027-04-30""
- [Node.js 22 changelog](https://raw.githubusercontent.com/nodejs/node/main/doc/changelogs/CHANGELOG_V22.md) (repo) -- "Update amaro to 1.1.8"
- [TypeScript 5.8 release notes (TypeScript-Website repository)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.8.md) (official-docs) -- "it must be possible to easily *erase* or "strip out" any TypeScript-specific syntax from a file"


### Official documentation: Apache License 2.0
*Find the OFFICIAL documentation for "Apache License 2.0": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the January 2025 to December 2026, [OSA: truncated, the planner wrote 87 characters].*

The current version of the Apache License is 2.0, dated January 2004 (an older source than the research window, but still the one apache.org labels current); I saw no newer version or 2025-2026 change in the pages opened or in one web search. There is nothing to install: the project ships the license text as LICENSE, declares "Apache-2.0" and, when it reuses Apache-licensed code, meets the Section 4 redistribution conditions. Delegent's repository has an Apache 2.0 LICENSE and a NOTICE file, so any later step that copies its code must carry the NOTICE attributions that apply. This run writes documentation only, so the spec should record these as Phase 1 constraints and change no license or package files.

**Key findings**
- Version: "Apache License, Version 2.0, January 2004". The apache.org licenses page calls it "Our current license" (opened 2026-12-25).
- SPDX identifier: "Apache-2.0", as written in the ASF source header policy line "SPDX-License-Identifier: Apache-2.0".
- Section 4(a): recipients of the Work or Derivative Works must be given a copy of the License.
- Section 4(b): "You must cause any modified files to carry prominent notices stating that You changed the files".
- Section 4(c): the Source form of distributed Derivative Works must retain the copyright, patent, trademark and attribution notices from the original Source form, excluding those that do not pertain to any part of the Derivative Works.
- Section 4(d): if the Work includes a NOTICE file, Derivative Works must include a readable copy of its pertinent attribution notices in at least one of three places: a NOTICE file, the Source form or documentation, or a display where third-party notices normally appear.
- Section 3 grants a patent license. Patent licenses granted to a party for the Work terminate if that party starts patent litigation alleging the Work infringes. Section 6 grants no trademark rights beyond reasonable and customary use in describing origin and reproducing NOTICE content.
- The appendix boilerplate begins "Copyright [yyyy] [name of copyright owner]" and "Licensed under the Apache License, Version 2.0 (the "License");".
- The ASF FAQ says non-ASF parties may use the license and that sharing modifications is not required.
- npm's package.json documentation asks for a current SPDX identifier in "license" and marks the license-object and "licenses" array forms as deprecated. It lists LICENSE/LICENCE and README among files always included in a package; NOTICE is not mentioned.
- Delegent (main branch, read as text on 2026-12-25; commit not recorded): LICENSE is Apache 2.0. NOTICE begins "Copyright 2026 Delegent contributors" and attributes AREX-Turbo research-agent prompts and tool schemas (Apache 2.0), located in src/delegent/prompts/arex.py. The README says Delegent does not bundle Claude Code.
- Failed calls, not evidence of absence: infra.apache.org/licensing-howto.html (proxy refused, tried twice), spdx.org (proxy refused), docs.npmjs.com (proxy refused; the npm/cli source of the page on raw.githubusercontent.com opened), and the github.com/castorini/delegent page (HTTP 403; the raw files opened).

**Recommendations**
- In the Phase 1 spec, state: license Apache-2.0; a root LICENSE holding the unmodified text from https://www.apache.org/licenses/LICENSE-2.0.txt; "license": "Apache-2.0" in package.json.
- Do not create or edit LICENSE, NOTICE or package.json in this run, because only files under docs/seventy-five/ may change.
- For any code copied from an Apache-2.0 project, record the source repository, commit and paths; keep existing header notices; add a prominent "changed by this project" line to each modified file; carry over the pertinent NOTICE attributions; keep the license copy.
- If Delegent code is reused, review its NOTICE and carry the attributions that pertain to what was copied. The AREX-Turbo line applies if those prompts or tool schemas are taken. Keeping the Delegent copyright line as well is the cautious choice.
- For the project's own copyright line, use a collective form such as "<project> contributors" so no personal name is introduced.
- Before copying any file, check its notices for personal names or e-mail addresses. Section 4(c) requires retaining pertinent notices, which could conflict with the no-personal-names rule. In that case, do not copy the file, and do not strip the notice.
- If package.json uses a "files" list, include NOTICE in it explicitly and check the packed file list.
- Do not copy the ASF-specific header wording ("Licensed to the Apache Software Foundation") into this project. A one-line "SPDX-License-Identifier: Apache-2.0" is a reasonable choice for a non-ASF project (my inference; ASF's own SPDX form requires three lines for ASF files).
- In the research document, mark the license pages as opened in full only if the writer's standard allows a fetch tool's converted or condensed rendering. The quotes here come from that rendering.

**current version:** 2.0 (January 2004)

**api surface**
- LICENSE file at the distribution root: full, unmodified Apache 2.0 text
- NOTICE file beside LICENSE: optional for a non-ASF project's own work; pertinent upstream attributions must be preserved under Section 4(d)
- package.json field: "license": "Apache-2.0"
- Source header, optional: "SPDX-License-Identifier: Apache-2.0" or the appendix boilerplate
- Modification notice in every changed upstream file (Section 4(b))
- Retention of upstream copyright, patent, trademark and attribution notices (Section 4(c))
- No installation, dependency, runtime API or fee is involved

**pitfalls**
- No breaking change, deprecation or newer license version for January 2025 to December 2026 was seen on the apache.org pages opened or in one web search. This is not an exhaustive check.
- Keeping only the LICENSE copy is not enough when the upstream project has a NOTICE file: Section 4(d) also applies.
- Modified upstream files need their own change notice. Relying on git history alone may not satisfy "prominent notices" in the files (interpretation, not legal advice).
- npm's documentation lists LICENSE as always included but does not mention NOTICE, so a restrictive "files" list may leave NOTICE out of a published package [uncertain].
- The deprecated package.json forms (license object, "licenses" array) should not be used.
- Retaining upstream notices can bring personal names into a public repository, which conflicts with the no-personal-names rule.
- The license grants no right to use upstream project names or trademarks as branding.
- Delegent's NOTICE shows it reuses third-party material, so copying from it can carry a second party's attribution as well.

*As of: 2026-12-25. License text is Version 2.0, January 2004. Delegent files are from the main branch as read on this date.*

**Sources**
- [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0) (official-docs) -- "You must give any other recipients of the Work or Derivative Works a copy of this License."
- [Apache License, Version 2.0 (plain text)](https://www.apache.org/licenses/LICENSE-2.0.txt) (official-docs) -- "You must cause any modified files to carry prominent notices stating that You changed the files; and"
- [Apache License, Version 2.0 (HTML page, Section 4(c)-(d))](https://www.apache.org/licenses/LICENSE-2.0.html) (official-docs) -- "excluding those notices that do not pertain to any part of the Derivative Works"
- [ASF Licenses](https://www.apache.org/licenses/) (official-docs) -- "Our current license."
- [Applying the Apache License, Version 2.0](https://www.apache.org/legal/apply-license.html) (official-docs) -- "include a correct NOTICE file in the same directory as the LICENSE file."
- [ASF Source Header and Copyright Notice Policy](https://www.apache.org/legal/src-headers.html) (official-docs) -- "Do not modify or remove any copyright notices or licenses within third-party works."
- [Apache License FAQ](https://www.apache.org/foundation/license-faq.html) (official-docs) -- "Version 2.0 of the license was designed to be reusable, and many parties other than the ASF use it."
- [npm CLI documentation source: package.json](https://raw.githubusercontent.com/npm/cli/latest/docs/lib/content/configuring-npm/package-json.md) (official-docs) -- "a current SPDX license identifier"
- [castorini/delegent LICENSE](https://raw.githubusercontent.com/castorini/delegent/main/LICENSE) (repo) -- "Version 2.0, January 2004"
- [castorini/delegent NOTICE](https://raw.githubusercontent.com/castorini/delegent/main/NOTICE) (repo) -- "This product includes the AREX-Turbo research-agent prompts and tool schemas"
- [castorini/delegent README](https://raw.githubusercontent.com/castorini/delegent/main/README.md) (repo) -- "The SLM search subagent reuses the prompts and tool definitions of AREX-Turbo (Apache 2.0); see NOTICE."


### Does a running note keep what a strong model needs after a restart
*What do published systems measure for re-reading, lost constraints and task success after compaction, restart from a note or hand-over, and does a note kept by code and a cheap model (files with hashes, decision records, check state, evidence ids) do better than a summary written at the end by the strong model?*

I found no controlled comparison of a note kept by code and a cheap model against an end-of-run summary by the strong model, measured on re-reading, lost constraints and task success after a restart, so the running note's verdict is 'not yet proven'. Opened sources show that compaction can drop exact detail, that summarising with a model did not consistently beat simply hiding old tool output on SWE-bench Verified, and that any hand-over context cuts a successor's rediscovery work, with smaller and model-dependent effects on solve rate. Papers seen only as search extracts suggest that constraints and commitments kept word for word survive better than paraphrases, that rewriting a note from the previous note loses information, and that a small summariser can hurt some models [uncertain]. The build should therefore have code keep the exact items, have the cheap model write only a short narrative from the raw record, and measure re-reading in the replay instead of assuming it.

**Key findings**
- ACCESS: arxiv.org, huggingface.co, alphaxiv.org, aclanthology.org, openreview.net, bytez.com, factory.ai, blog.jetbrains.com, developers.openai.com, dev.to and several mirror and blog hosts were refused by the proxy. cognition.ai and github.com HTML pages returned HTTP 403. These are failed calls, not 'no papers found'. Every paper figure marked SEARCH EXTRACT below was not opened.
- OPENED (vendor cookbook, one run, research task, not coding): after compaction the summary kept 3 of 3 high-level facts and 0 of 3 obscure exact values. The compaction and clearing runs made 8 file reads, the same as the baseline, so no extra re-reading was observed. In a separate two-session case, saved memory notes cut file reads from 8 to 4.
- OPENED (repository README for arXiv 2508.21433, SWE-bench Verified): context management cuts cost by about 50% without significantly degrading performance. LLM summarisation did not consistently or significantly beat observation masking, which needs no model. Combining the two was 7% cheaper than masking alone and 11% cheaper than summarisation alone.
- OPENED (README for arXiv 2606.02875; 75 tasks, 181 hand-over points, 3 successor models): hand-overs that carry context cut median agent events by 20-59% and prompt tokens by 42-63% against handing over the repository only. Solve-rate effects were smaller and model-dependent. The views were repository only, raw trace, summary notes and structured notes.
- SEARCH EXTRACT [uncertain], same paper: raw trace cut events 57-59%, while summary notes and structured notes cut 20-46%. Structured notes mix fields computed from the trajectory (changed files, latest validation command and result) with model-written fields. Summary notes are written by the predecessor model. Structured notes did not uniformly beat summaries.
- SEARCH EXTRACT [uncertain], arXiv 2609.26779: almost all extra steps caused by compaction were re-reads of files already opened. The full-context baseline already had 10.90 re-reads per instance, so only the excess counts. Resolve rate was 73.87% with full context and 73.27% at a 32K threshold.
- SEARCH EXTRACT [uncertain], a single-user GitHub issue, page returned 403 (105 transcripts, 345 compactions): re-reads after compaction were about 2.1% of cost, about 3.8% with repeated searches. Rebuilding the cache on the first step after a restart added about 7%.
- SEARCH EXTRACT [uncertain], arXiv 2611.38421: re-reading the key file was close to necessary to keep the earlier plan (48 of 49 runs that kept direction re-read it) but not sufficient. Runs that stated the plan before reading kept it in 65 of 76 cases, against 38 of 86 for runs that read without it.
- SEARCH EXTRACT [uncertain], lost constraints: arXiv 2606.22528 reports violations rising from 0% with the policy in context to 30% after compaction, and back to 0% when constraints are pinned word for word outside the summary. arXiv 2608.11242 reports 31.8% compliance on compacted context alone and 99.7% when the constraint is appended after it. Neither is a coding-task success measure.
- SEARCH EXTRACT [uncertain], arXiv 2610.20116: a compaction that keeps user and assistant prose word for word, cuts each tool call to one line and lists files honoured commitments 6-21 points more often than a comparison compactor (pi-vcc) with similar fact recall. It recalled 97.8% of planted facts against 75.3% for the default summary on one model. It used about 2.7 times more uncached prompt tokens than that comparator on probe turns.
- SEARCH EXTRACT [uncertain], arXiv 2611.39334 (the closest match to a running note): the note is updated in the background by the same small model, kept under 500 words, and delivered with kept messages and re-attached files. Detail correctness was 86 against 85 for Claude Code compaction. Cost per question with Haiku was $0.0045 against $0.0054 for compaction and $0.0035 for a pointer to the record alone. One extract also gives 76% 'stayed on task' for the note against 87% for compaction.
- SEARCH EXTRACT [uncertain], same paper: the post-compaction context held 6% of exact answers and 40% of gist answers, and agents using it alone scored 22-35%. With a searchable record and a one-line instruction to search it, they scored 81-94%, and 77-94% with plain transcript files and grep. Without the instruction, agents often did not search.
- SEARCH EXTRACT [uncertain], arXiv 2611.18642: much of the loss across chains of notes comes from writing each note from the previous note only. For the two strongest models, letting the writer see the original record recovered 44-83% of the gap at the same note length. Changing the writer's instructions did not help. Other models lost more than the strongest two.
- SEARCH EXTRACT [uncertain], arXiv 2610.31778: none of five strategies beat the default self-summary. The first summary already dropped about one third of task rules on ProgramBench, with more lost at each compaction. A drop of up to 20 points for some models is attributed in one extract to having Claude Haiku 4.5 write the summary, and in another more broadly to methods that discard more content. The authors suggest agents recover by re-reading files but did not isolate that cause. The paper's code README opened but has no figures.
- OPENED (hand-over study on question answering over papers, not coding): summaries written for the current question scored 0.082 F1 lower on other questions. Selecting and copying source sentences showed almost no such gap (-0.007), though it retained under 20% of full-paper value.
- OPENED (vendor docs): Claude Code says /clear costs nothing, whereas compaction is itself a large request that reads the cached prefix while warm. After compaction, v2.1.345 or later passes the paths of up to five recently modified files so they can be read again. An Anthropic engineering post says compaction is not sufficient for long runs and adds a progress file, a JSON feature list and git history, but reports no measurement. A vendor session-memory cookbook keeps a note updated in the background (13,343 to about 3,227 tokens) with no accuracy measurement, and it uses a Sonnet model, not a cheap one.

**Recommendations**
- Give the running note the verdict 'not yet proven'. Say that no published comparison of a code-plus-cheap-model note with a strong-model end summary on task success was found, and that some arXiv pages could not be opened.
- Split the note in two. Code owns the exact items: the user's requirements and constraints copied word for word, files with ranges and hashes, the last check command and its result, changes made, and evidence ids. The cheap model writes only a short part: plan, next step, open questions, and decisions with reasons. No model should paraphrase a constraint.
- Have the cheap model update the narrative from the raw record, not by re-summarising the previous note alone. Count every such call in the cheap model's bill.
- State the current plan and next step explicitly in the note. A list of file paths is not enough.
- Keep the raw record on disk, searchable, and put one line in the restart text telling the strong model to look there. Treat cheaper compaction through this route as unproven for coding tasks.
- In the replay, derive 'text to find again' from the logs instead of assuming it. After each recorded compaction or restart, count tokens of re-reads of unchanged path, range and hash, plus repeated searches and commands. Compare with the re-read rate before the boundary and report the excess. Also report the cache rebuild cost separately. Show the restart saving with zero, observed and doubled re-reading, labelling these as model assumptions.
- State in the spec that a replay of recorded logs cannot show that task success or constraint keeping is unchanged after a restart. Do not add a third piece of Phase 1 work; list a restart-quality test by name only.
- If later work tests the note, use yes/no checks: each planted constraint still obeyed, task correctly finished, and re-read tokens. Use repeats, because small compaction benches report large run-to-run variance.
- Do not rely on one provider's compaction, memory or file re-attachment behaviour. The note should be a plain text file that any model can be given at the start of a conversation.
- Do not cite the search-extract figures as measured results in the report. Mark each 'search extract only'. Several source URLs contain personal account names, so cite by title or arXiv id where criterion 27 requires it.

*As of: 2026-12-25*

**Sources**
- [Context engineering: memory, compaction and tool clearing (Claude cookbook)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools) (official-docs) -- "RESULT: high-level 3/3 preserved, obscure 0/3 preserved"
- [The Complexity Trap: repository README (opened in full; paper itself not opened)](https://raw.githubusercontent.com/JetBrains-Research/the-complexity-trap/main/README.md) (repo) -- "consistently and significantly reduce cost by around 50%"
- [Handoff Debt: repository README (opened; paper itself not opened)](https://raw.githubusercontent.com/anjilab/agent-handoff-debt/main/README.md) (repo) -- "Solved-rate effects are smaller and model-dependent, but efficiency gains are consistent."
- [Handoff information reuse: repository README](https://raw.githubusercontent.com/FabioZheng/handoff-information-reuse/main/README.md) (repo) -- "Sentence selection (copying source sentences): Gap −0.007 (CI −0.019 to +0.006), retention below 20%"
- [Claude Code docs: Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "Claude gets the paths of up to five of the most recently modified files, so it can read them again"
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, `/clear` costs nothing"
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "While the cache is warm, that request reads your prefix from the cache."
- [Session memory compaction (Claude cookbook)](https://platform.claude.com/cookbook/misc-session-memory-compaction) (official-docs) -- "By updating memory in the background after each turn, the summary is already ready when compaction is needed"
- [Effective harnesses for long-running agents (Anthropic engineering)](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) (article) -- "However, compaction isn't sufficient."
- [Effective context engineering for AI agents (Anthropic engineering)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (article) -- "overly aggressive compaction can result in the loss of subtle but critical context"


### Restart by price rule against token limit, and keep-alive against restart
*What evidence exists for or against restarting a conversation when carrying it costs more than restarting, rather than at a token limit, and when does keeping the prompt cache alive with pings beat restarting or letting it lapse (including the Frames and caching-strategy papers named in EVIDENCE.md)?*

I found no opened source that measures a price-triggered restart against a token-limit trigger on cost and result quality together, so the rule is supported by price arithmetic but not yet proven, and the replay and paid test must decide it. Keep-alive beats lapsing only for pauses that outlast the cache lifetime and end before the pings add up to the rewrite cost; Anthropic's docs report it can beat the 1-hour cache when long pauses are rare and lose when they are long or frequent. The factor 40 holds only for 1-hour writes on Opus and Sonnet 5.5/5.6, and the brief's formula also leaves out the cost of carrying the new conversation, so it restarts too early when the note plus re-found text is large. EVIDENCE.md could not be read in this web-only research, and arxiv.org was refused by the proxy, so all paper figures below come from search extracts only.

**Key findings**
- OPENED (Anthropic pricing page, 2026-12-25), USD per MTok as base input / 5m write / 1h write / cache read / output. Opus 5.6: 4 / 5 / 8 / 0.20 / 20. Sonnet 5.6: 2 / 2.50 / 4 / 0.10 / 10. Haiku 5.5 up to 100k prompt tokens: 0.10 / 0.125 / 0.20 / 0.01 / 0.50. Haiku 5.5 over 100k: 0.50 / 0.625 / 1 / 0.05 / 2.50. Fable 5.2: 8 / 10 / 16 / 0.20 / 40.
- DERIVED from those prices (my arithmetic), write price over read price w/r: Opus and Sonnet 5.6 = 40 (1h) or 25 (5m); Haiku 5.5 = 20 (1h) or 12.5 (5m); Fable 5.2 = 80 (1h) or 50 (5m); 0.1x-read models such as Opus 5 = 20 (1h) or 12.5 (5m).
- OPENED (Claude Code docs): the main conversation gets a 1h TTL by default only on a subscription within plan usage. With an API key, cloud provider or usage credits it gets 5m, and subagents get 5m by default. The recorded usage fields ephemeral_1h_input_tokens and ephemeral_5m_input_tokens show which was billed.
- DERIVED restart rule. With C = current conversation, S = note plus text to find again, N = remaining requests: carrying costs N*C*r and restarting costs S*w + (N-1)*S*r, so restarting is cheaper when N > (w/r - 1)*S/(C - S), and never when S >= C. The brief's N > (w/r)*S/C is close when S is small. At w/r = 40 it gives 8 against 9.75 at S/C = 0.2, and 20 against 39 at S/C = 0.5. Neither form includes the output cost of writing the note, the cheap model's bill, or extra requests spent finding text again.
- DERIVED keep-alive against lapse: each ping costs about C*r and a lapse adds about C*(w - r), so pinging pays only below w/r - 1 pings. At 5m writes and a 4-minute interval this is about 24 pings (about 96 min) at 0.05x reads, 11.5 (about 46 min) at 0.1x, and 49 (about 196 min) at 0.025x. A ping on a pause that would have ended inside the TTL is pure waste.
- DERIVED keep-alive against restart: with k pings, restarting is cheaper when N > ((w/r - 1)*S - k*C)/(C - S). Once k > (w/r - 1)*S/C, restarting is cheaper however few requests remain (N at least 1). Example: w/r = 25 and S/C = 0.2 gives 5 pings, about 20 minutes. Once the cache has already lapsed and S < C, restart is cheaper on price alone.
- OPENED (Anthropic prompt-caching page): the 5m lifetime is refreshed free on each use and is counted from the start of the request, not the end of the response. max_tokens: 0 pre-warms or refreshes the cache with zero output tokens billed, but is rejected with streaming, enabled extended thinking, structured outputs, forced tool choice, or Batches.
- OPENED (Anthropic cost-optimisation page, measurements on 5.5 and earlier models): the 1h cache pays once about 1 turn in 30 on Sonnet 5.5 and Opus 5.5 follows a pause of 5 to 60 minutes. With 5-10% of turns paused, keep-alive cost 8-18% less than the 1h setting on Opus 5.5 and 16% to 8% less on Sonnet 5.5. With a pause before every turn it cost more: on Opus 5.5 4-6% more at 6 min and 56-58% more at 45 min. When turns are seconds apart, 5m cost about 15-19% less than 1h.
- OPENED (same page): for Haiku 5.5, Anthropic advises compacting before the prompt passes 100,000 tokens, where prices rise 5x. In one test, session cost was $0.729 with no compaction, $0.272 at the default 150,000 trigger, $0.082 at 90,000 and $0.075 at 50,000. This is evidence for a price-based trigger at a price step, not for a remaining-requests rule.
- OPENED (same page): in Anthropic's measurements on an earlier model, clearing stale tool results added 73% to cost on a short run and changed nothing on a long run. Cache-breaking changes cost less on the first request after a compaction than mid-session.
- OPENED (Claude Code docs): /clear costs nothing by itself. Compaction is a separate request that reads the warm cache; after the TTL it reprocesses the history as uncached input. Claude Code can also compact an idle conversation on the 1h TTL (idleCompaction setting), which the replay must not mistake for a user action.
- SEARCH EXTRACT ONLY, against restarting early [uncertain]: HarnessTax (arXiv 2612.05657) lowered Claude Code's compaction trigger from about 167K to 100.8K and 64.8K on 15 tasks; 13 cost more, none gained success, and about a third of 64.8K runs were ended by the repeated-compaction guard. https://arxiv.org/html/2612.05657v1
- SEARCH EXTRACT ONLY, against rewriting history [uncertain]: 'Context Has a Price' (arXiv 2611.22238) reports that removing old observations saves 19-36% with no cache discount but raises cost 38-116% with tenth-price cache reads. This is masking, not restart. https://arxiv.org/abs/2611.22238 . 'Token Reduction Is Not Cost Reduction' (arXiv 2607.12161) reports 38% less tool output with 6.8% higher paired cost. https://arxiv.org/abs/2607.12161
- SEARCH EXTRACT ONLY, for price or decision-based timing [uncertain]: the ContextPilot repository reports, in simulation, that a 92% trigger costs about 28% more than compacting near the optimum, while compacting very early (15k) raised cost 32-143%. Self-Compacting Language Model Agents (arXiv 2606.23525, not coding-specific) reports 30-70% lower cost than no compaction. CliffCompaction (arXiv 2609.26779) reports cache reads are about 78% of the uncompacted bill; it uses a fixed threshold.
- SEARCH EXTRACT ONLY, Frames (arXiv 2612.25352) [uncertain]: 206,753 calls in one production workspace; 89.9% of prompt tokens read from cache; writes 9.3% of tokens but 54-68% of input spend; idle expiry 15% of write spend against 59% for warm prefixes not read. Keep-alive pings cost 6.5 times the rewrites they prevented, and 970 of 1,107 long tool waits ended between 240 and 300 seconds. https://arxiv.org/abs/2612.25352v2
- SEARCH EXTRACT ONLY, 'Keeping the Cache Warm Pays' (arXiv 2607.19214, July 2026) [uncertain]: reports keep-alive pays up to about 46 min on Anthropic's 5m tier at 0.1x reads, with about a 4-minute interval, and cuts post-pause request cost by up to 12.5x. It disagrees with Frames in verdict; the likely reason is a different mix of pause lengths, which is my inference. https://arxiv.org/abs/2607.19214
- SEARCH EXTRACT ONLY, Don't Break the Cache (arXiv 2601.06007), likely the caching-strategy paper meant by EVIDENCE.md [uncertain]: 41-80% cost reduction from prompt caching on a web-research benchmark, not coding; excluding changing tool results from the cache was more consistent than caching everything. No restart or keep-alive result was seen. https://arxiv.org/abs/2601.06007
- SEARCH EXTRACT ONLY [uncertain]: OpenAI's newest models keep a cached prefix at least 30 minutes, renewed on reads, with 1.25x writes on GPT-5.6 and later. Google charges explicit-cache storage per token-hour. A flat w/r rule and Anthropic-style ping intervals therefore do not carry over unchanged. OpenAI and Google documentation hosts were refused.
- FAILED CALLS, not 'no papers found': the proxy refused arxiv.org, alphaxiv.org, huggingface.co, arxivsignals.io, ai.google.dev, developers.openai.com, openai.com, docs.cloud.google.com, learn.microsoft.com, openrouter.ai, aider.chat, langwatch.ai, blog.mempko.com, requesty.ai, claude.dev, codex.danielvaughan.com and stacktoheap.com. github.com returned HTTP 403. A Stack Overflow / forum search found no relevant answer.

**Recommendations**
- Verdict for restart by price rule: 'not yet proven'. The Phase 1 replay decides the money side and the paid test decides 'no worse'. Do not claim a published system has shown it.
- State the required formula as the brief has it (40 = 1h write over read on Opus and Sonnet 5.6) and put the fuller form N > (w/r - 1)*S/(C - S) beside it. Report both in the replay so the difference is visible.
- Compute w and r per recorded request from model, TTL bucket and price tier, never as a constant 40. Cover Haiku 5.5's step above 100,000 tokens, and for storage-priced providers add storage price x tokens x time.
- N is unknown when the decision is made. Have the replay report the hindsight figure (actual remaining requests) separately from a figure using only past data (a fixed estimate chosen before any run). Label the hindsight figure an upper bound.
- Price restarts with stated cost lines for note output, text found again (re-written by the strong model), the cheap model's calls and any extra requests. Show sensitivity to S and to extra requests, since recorded logs cannot show how behaviour would change.
- Treat keep-alive as a separate option in the pause part, priced from the recorded pause-length distribution. Compare lapse, ping every 4 minutes with a ping cap, 1h TTL, and restart. Count each ping's read cost, including wasted pings on short pauses.
- Do not add an always-on keep-alive to the Phase 1 design. Leave it 'not yet proven' unless the replay shows a net saving on the recorded pauses.
- For other providers, define the rule by four inputs from a price and behaviour table: write price, read price, storage price per time, and lifetime with whether use renews it. If a provider offers no pre-warm request, price keep-alive as unavailable or as a measured minimal request.
- Add a result check beside the money figure for restarts (same acceptance tests pass, plus count of re-reads and extra requests), because the extracts suggest earlier compaction can raise cost and add turns.
- In the research document, mark the Anthropic and Claude Code pages as opened (long pages only in part) and every paper here as 'search extract only', with arxiv.org recorded as a refused host. Check against EVIDENCE.md which caching-strategy paper it actually names.

*As of: 2026-12-25*

**Sources**
- [Pricing - Claude API docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Prompt caching - Claude API docs (first 100,000 characters read)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "By default, the cache has a 5-minute lifetime. The cache is refreshed for no additional cost each time the cached content is used."
- [Optimizing for cost and intelligence - Claude API docs (nearly all read, as fetch-tool extraction)](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "use it once about 1 turn in 20 follows a pause between 5 minutes and an hour, and few gaps exceed an hour. The break-even is about 1 turn in 30 on Sonnet 5.5 and Opus 5.5."
- [Compaction at a token threshold - Claude API docs (first 100,000 characters read)](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold) (official-docs) -- "The default is {"type": "input_tokens", "value": 150000}."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "After a break longer than the cache lifetime, there is no cache left to read, so the summarization request reprocesses that history as uncached input."
- [Manage costs effectively - Claude Code docs](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, /clear costs nothing"


### What makes a Claude-class leader hand reading over: Delegent and relatives
*Why did Delegent measure only 31 percent with a Claude leader, what do its source at commit aff89e46 and close relatives on GitHub do to make the leader delegate instead of reading again, what do the papers for and against handing over report, and which documented Claude Code settings fix the model of helpers?*

Delegent's 31 percent is the cut in frontier-model cost with a Claude Opus 5.5 leader on DeepSWE only (50 tasks), against 66 percent for GPT-6.1-Sol; its README says savings are largest for a leader that would otherwise do much of the legwork itself. Search extracts add that Opus plans early, hands over few turns and uses helpers to check its work [uncertain]. Delegent steers the leader with an instruction file and model routing, and the sources I opened show no block on re-reading; detour, haiku-shunt and haiku-reader instead deny large reads with a hook. For this build, fixing the helper model needs more than a `model:` line in an agent definition, because a per-call model overrides it and forks keep the leader's model.

**Key findings**
- [Q3, opened: README at aff89e46] DeepSWE, 50 tasks, averaged over two small models. Claude Opus 5.5: 34 solved alone, 38 with helpers, 31% frontier cost reduction. GPT-6.1-Sol: 29 and 29.5 solved, 66% reduction. Quote 31% for a Claude leader.
- 31% is a frontier-cost figure from a setup whose small model is self-hosted (Qwen3.8-27B-FP8 or MiniCPM5-2B on vLLM). Inference, not a measurement: with a paid cheap model such as Haiku, the helper bill comes out of that saving, so the net saving would be lower unless behaviour differs.
- [uncertain: search extract only, agihunt.info/en/papers/2611.33098; fetch refused] Opus 5.5 takes about 18 turns of its own with its first edit at turn 7, hands over 21 turns and ends at 69% of baseline cost. Sol alone runs 84 turns, hands over 94 and ends at 34%.
- [uncertain: search extract only, arxiv.org/pdf/2611.33098] Opus uses subagents mainly to learn about code before its first edit and to check its own work, while Sol uses them to replace legwork. I found no measurement of how often either leader re-reads what a helper already read.
- [uncertain: search extract only] A '31%' also appears on the paper's search sets as relative cost (BrowseComp-Plus $0.211 to $0.066 per task, a 69% saving), apparently not with Claude. Do not confuse it with the Claude saving.
- [Opened: src/delegent/instructions/delegent.md] For Claude Code's Agent tool the leader is told to delegate investigation, reproduction and verification, make the code changes itself, run helpers in the foreground, keep no task list, and ask for reports of at most 150 words with paths, line numbers and exact errors. It also says reports can be wrong and to check a fact before the fix depends on it, which permits re-reading.
- [Opened: delegate.py] Only the search-task Delegate tool adds code-made evidence anchors. It parses up to 8 evidence lines, finds the best word-overlap line in the cited document, shows it truncated to 260 characters or reports it as not located, and caps the block at 1,800 characters. The leader's copy of a report is cut at 6,000 characters. This is fuzzy matching, not copying by path, range and hash.
- [Opened: install.py, relay.py] The installer writes CLAUDE_CODE_SUBAGENT_MODEL and ANTHROPIC_DEFAULT_HAIKU_MODEL, a SessionStart hook for the relay, and the instruction into CLAUDE.md. It writes no read-blocking hook. In attached mode the relay forwards frontier requests unchanged and routes to the small model by model name. The build's no-relay rule excludes that part.
- [Opened: REPRODUCING.md] The paper's runs used Claude Code 2.1.232 in print mode, max 100 turns, with the Claude leader at xhigh effort. Claude Code docs say that before v2.1.251 CLAUDE_CODE_SUBAGENT_MODEL overrode both the per-call model and the definition's model.
- [uncertain: inference from docs and install.py, not tested] On current Claude Code, Delegent's installer setting alone no longer forces every helper onto the small model. Built-in Explore and Plan are unaffected by that variable alone, per-call and definition models outrank it, and forks keep the parent model.
- Relative 1, detour (opened README): a hook denies whole reads of source files over 350 lines. Targeted reads of one file are also denied once they total 350 lines in a session, added because a blocked agent paged through instead of delegating. Author-reported over 100 sessions with Opus leading Haiku: 36-42% lower Claude cost on multi-large-file comprehension, about 5% on single-file questions, none on lookups, 1.5-1.9x slower; a block without delegation saved nothing on comprehension. Delegate cost is reported separately, so 36-42% is not a total-cost figure.
- Relative 2, nbrosse/haiku-shunt (opened): denies full reads over 350 lines and 8,000 bytes, allows small windows, and lets a path through after a deny cap. In its 6-run-per-arm test median cost was about 10% lower ($0.406 vs $0.451, p about 0.065, not significant), and the plugin runs never delegated to Haiku. In a smoke run the parent re-read two windows the helper pointed to; 8 s and 2 turns became 29 s and 5 turns. The worker costs about 14,600 tokens before reading anything.
- haiku-shunt's bulk-reader definition (model claude-haiku-4-5, maxTurns 6, Read/Grep/Glob) requires path:line anchors with the verbatim key line, plus 'NOT COVERED' and 'VERIFY BEFORE EDIT' sections.
- Relative 3, haiku-reader 0.1.1 (lukas-hinterleitner/claude-code, opened): denies one-shot reads of 350 or more lines and sends them to a Haiku bulk-reader; targeted reads, small files and the helper's own reads are unaffected. Relative 4, Spotify shunt (opened plugin README): Read and Bash hooks block large dumps, piped commands pass, publisher reports about 90% fewer tokens on bulk reads. That is tokens, not money per solved task.
- [Docs] Helper model order: (1) per-call model Claude passes, (2) definition's `model`, (3) CLAUDE_CODE_SUBAGENT_MODEL, (4) the parent's model. CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 (v2.1.257+) with the model variable forces one model; definition and per-call models are then ignored. FORCE alone puts helpers on the main model, except Explore.
- [Docs] Forks and skills with `model: inherit` keep the parent's model even when forcing is on. A fork shares the parent's system prompt, tools, history and prompt cache. Fork mode is on by default from v2.1.302 (interactive from v2.1.232); CLAUDE_CODE_FORK_SUBAGENT=0 or a deny rule `Agent(fork)` stops it.
- [Docs] Built-in Explore runs on the `opus` alias model on subscription, Console or gateway connections and on the parent's model on Bedrock, Google Cloud or Foundry. It can be replaced by an agent named Explore with `model: haiku`, denied with `Agent(Explore)`, or removed with CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1 (v2.1.198+). The `haiku` alias resolves to Haiku 4.5 on Bedrock, Google Cloud and Foundry. An `availableModels` list can make Claude Code substitute another model.
- [Docs] A non-fork helper has its own cache and does not read the parent's on its first request. Helper requests default to a 5-minute TTL; `subagentPromptCacheTtl` changes it (v2.1.242+).
- [Docs] PreToolUse hooks also fire inside subagents, and the input carries `agent_id` and `agent_type`. A read-blocking hook can therefore apply to the leader only by testing for `agent_id`.
- [Anthropic docs] Opus 5 delegates more readily than earlier models and verifies its own work unprompted. Anthropic advises removing 'use a subagent to verify' instructions and not delegating work that takes a handful of tool calls. The Opus 5.5 page says Opus 5 prompts should perform well unchanged and that the Opus 5 patterns remain a reasonable starting point. Delegent's instruction delegates verification.
- Papers for handing over, all [uncertain: search extract only]. Delegent (arxiv.org/pdf/2611.33098): 67% coding and 59% search frontier-cost cut with no performance loss. arxiv.org/abs/2612.02273: median execution cost down 13.0-13.6% and 44.8-82.6% for two orchestrators, no significant performance change, delegates 0.5-2.4% of spend. Partial Routing (arxiv.org/abs/2611.33402): at one setting, ViBench score 70.2 to 78.5 at 19% lower cost, with much longer run time.
- Papers against or conditional, all [uncertain: search extract only]. HarnessTax (arxiv.org/pdf/2612.05657): Codex subagents on Terminal-Bench 2.0 cost 3.0x with no detectable success gain. arxiv.org/pdf/2611.33893: parallel subagents add about 1-5 points at up to 3.8x cost. TurnCost (arxiv.org/pdf/2610.15093): delegation raised cost in half of evaluated settings; the cheap price must be compared with the strong model's cached-read price. arxiv.org/pdf/2610.17471: a strong lead with cheap planners recovers 47.5% of the all-strong reward gain for 13.9% of the added cost, so it is a gain at extra cost, not a saving.
- Failed calls, which are not 'no results': the proxy refused arxiv.org (abs, html and pdf of 2611.33098), paperswithcode.co, readsearch.ai, huggingface.co, agihunt.info, scienceunderway.com and zerohour.day. github.com returned HTTP 403 for castorini/delegent, jperdior/detour and an anthropics/claude-code issue. raw.githubusercontent.com worked. I could not open Delegent's issue tracker, and two searches for it returned nothing on the project. All repository content was read as text; nothing was installed or run.

**Recommendations**
- Treat 31% as the closest published reference for a Claude leader with instruction-only delegation, on one benchmark and frontier cost only. Do not treat it as evidence that 50% or 75% net is reachable, and never quote 67% for a Claude leader.
- For the paid arm with cheap helpers, set CLAUDE_CODE_SUBAGENT_MODEL to the pinned full ID (claude-haiku-5-5) and CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1, keep the agent definition for the prompt and tools, and set CLAUDE_CODE_FORK_SUBAGENT=0. For the own-model arm, leave the model variables unset and confirm no definition or built-in picks another model.
- Make the pass condition check the model on every usage record: any helper request on another model voids the run. Record the Claude Code version, and require 2.1.257 or later.
- State the other-provider equivalent beside each Claude Code setting: a per-role model setting that the leader cannot override, checked from usage records. Delegent's instruction file says that on Codex the `model` argument of spawn_agent is left unset so helpers get the configured small model.
- Count leader re-reads in Phase 1 as a measured number: bytes the leader reads that a helper had already read or cited, split into edit windows and other re-reads. I found no published figure for this.
- Keep the leader-only read block as a named later option, not part of Phase 1's fixed three arms. If used later, apply it only when `agent_id` is absent, budget cumulative windows per file, cover shell dumps, and cap denials. The measured evidence is author-run and mixed.
- Have code copy exact lines by path, range and hash, as the build already decides, and tell the leader those lines are file bytes it need not re-read while the hash holds. Whether that stops re-reading is not yet proven; the Phase 1 count should decide it.
- Delegate only work large enough to repay a helper's fixed start (haiku-shunt measured about 14,600 tokens), and count the helper's cache writes at the 5-minute rate.
- Do not add a 'use a helper to verify' rule without testing it: Anthropic advises against it for Opus 5, and it may be where a Claude leader's helper spend goes [uncertain].
- Before the research document is finalised, reopen arXiv 2611.33098 from a network that allows it and replace the search-extract marks on the Opus behaviour figures.

*As of: 2026-12-25; Delegent at commit aff89e46; Claude Code docs as served on that date*

**Sources**
- [castorini/delegent README at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/README.md) (repo) -- "Delegent saves the most for a frontier model that would otherwise do much of the legwork itself."
- [Delegent instruction file at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/src/delegent/instructions/delegent.md) (repo) -- "check a fact yourself before your fix depends on it"
- [Delegent delegate.py at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/src/delegent/delegate.py) (repo) -- "Evidence anchors (automatic lookup in the cited documents; verbatim passages)"
- [Delegent install.py at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/src/delegent/install.py) (repo) -- "CLAUDE_CODE_SUBAGENT_MODEL"
- [Delegent relay.py at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/src/delegent/relay.py) (repo) -- "every other request goes to the Anthropic API exactly as the agent sent it"
- [Delegent REPRODUCING.md at aff89e46](https://raw.githubusercontent.com/castorini/delegent/aff89e46/REPRODUCING.md) (repo) -- "Version 2.1.232"
- [jperdior/detour README](https://raw.githubusercontent.com/jperdior/detour/main/README.md) (repo) -- "blocks whole-file reads above a line threshold and tells the agent to ask a question instead"
- [nbrosse/haiku-shunt README](https://raw.githubusercontent.com/nbrosse/haiku-shunt/main/README.md) (repo) -- "it is what we tell the model to do after a deny, and it is what editing requires"
- [haiku-shunt bulk-reader agent definition](https://raw.githubusercontent.com/nbrosse/haiku-shunt/main/agents/bulk-reader.md) (repo) -- "VERIFY BEFORE EDIT"
- [lukas-hinterleitner/claude-code README (haiku-reader)](https://raw.githubusercontent.com/lukas-hinterleitner/claude-code/main/README.md) (repo) -- "bulk-reader"
- [Spotify portal-ai-plugins, shunt README](https://raw.githubusercontent.com/spotify/portal-ai-plugins/HEAD/plugins/shunt/README.md) (repo) -- "check-file-size"
- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Because of that reuse, a fork costs less than a fresh subagent for tasks that need the same context."
- [Claude Code docs: Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Before v2.1.251, this variable overrode both the per-invocation model and the definition's `model` field"
- [Claude Code docs: Model configuration (first 100,000 characters)](https://code.claude.com/docs/en/model-config) (official-docs) -- "Claude Code runs the subagent or teammate on a fallback model rather than failing the request."
- [Claude Code docs: Prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Its first request doesn't read the parent's cache, because the two prefixes differ"
- [Claude Code docs: Hooks (first 100,000 characters)](https://code.claude.com/docs/en/hooks) (official-docs) -- "the input carries the `agent_id` and `agent_type` common input fields that identify the subagent"
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "For simple subagent tasks, specify `model: haiku` in your subagent configuration."
- [Claude Platform docs: Prompting Claude Opus 5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5) (official-docs) -- "do not use subagents to verify or double-check your own work"
- [Claude Platform docs: Prompting Claude Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5) (official-docs) -- "Existing Claude Opus 5 prompts should perform well without changes"
- [Claude blog: How and when to use subagents in Claude Code (2026-04-07)](https://claude.com/blog/subagents-in-claude-code) (article) -- "Gathering context requires reading dozens of files."


### Cutting command output, edits by line reference or hash, and a small fixed start
*What is measured about cutting test and command output by code, about edit formats that point to line ranges or content hashes instead of repeating old text, and about small fixed starts such as shell-only harnesses, in cost and in task success, including failures where the cut line was the clue?*

None of the three parts has a measured, independent end-to-end saving that the build can bank on. Cutting command output shrinks tokens, but independent tests range from cheaper to dearer and filters have hidden real errors, while hash or line-range edits rest mostly on tool authors' own payload and success figures. A small fixed start has the clearest token effect (16,581 vs 829 fixed tokens, Claude Code vs mini-SWE-agent, search extract only [uncertain]), with success reported equivalent within five points on two models [uncertain]. For this build, verdict 'not yet proven' for output cutting, leave anchored edits out of step one unless the replay shows a large enough ceiling, and keep the small start but hold it equal across test arms.

**Key findings**
- FAILED CALLS, not 'no papers found': the proxy refused connections to arxiv.org (abs, html and pdf), huggingface.co, blog.jetbrains.com, quesma.com, blog.can.ac, stencil.so, aaroncql.com, preprints.org, venturebeat.com, aistack.imec-int.com and agentfield.ai, among others. github.com and api.github.com issue pages returned HTTP 403. Findings from these are from search extracts only and marked [uncertain].
- CUTTING, built-in limits (opened docs): Claude Code reads back at most 30,000 characters of Bash output by default (BASH_MAX_OUTPUT_LENGTH, maximum 150,000; ignored if bashOutputMaxChars is set). The Messages API does not truncate tool results. mini-swe-agent's mini.yaml returns outputs under 10,000 characters whole, and otherwise the first 5,000 plus last 5,000 with the elided count and a warning. A recorded baseline has therefore usually been capped already.
- CUTTING, documented recipes can lose the clue: Claude Code's cost page offers a PreToolUse hook that rewrites npm test, pytest and go test to 'cmd 2>&1 | tail -n 100'. My inference, not a doc statement: without pipefail the pipeline returns tail's exit status, so a failing run can look successful, and failures before the last 100 lines are lost. The API bash-tool page's example truncation keeps only the first 100 lines, which drops errors at the end.
- CUTTING, real failures where the cut hid the clue (RTK CHANGELOG, opened in part): 1.4.0 (2026-12-16) a vitest test-file load error was hidden; 1.3.0 (2026-11-30) make output truncation now keeps the end 'where the error is', and git diff errors were hidden; 1.1.0 (2026-10-25) pytest E lines and setup errors fixed; 0.50.0 (2026-09-24) stdout-only filters silently swallowed stderr; 0.48.0 (2026-09-04) diff reported byte-different files as identical.
- CUTTING, more such reports [uncertain] (search extract only, issue pages returned 403): failed go build shown as 'Success' (https://github.com/rtk-ai/rtk/issues/1599); pytest collection error shown as 'No tests collected' (https://github.com/rtk-ai/rtk/issues/2317); Playwright errors and stack traces discarded (https://github.com/rtk-ai/rtk/issues/1125). I found no study measuring how often a cut line was the clue across agent runs [uncertain].
- CUTTING, cost, academic [uncertain] (search extract only, https://arxiv.org/abs/2607.12161, authors at a vendor): the largest compression setup cut tool-output tokens 38.4% but raised billed cost 6.8%; token and cost reduction correlated weakly (r = 0.15); aggressive compression lowered task completion on a SWE-bench-derived Go subset; a small follow-up saw patch application fall from 27/40 to 15/40 because edit anchors were corrupted.
- CUTTING, cost, RTK tests [uncertain] (all search extract only, results disagree): JetBrains, 80 paired tasks, median cost +7.6% and turns +13.8% at low effort, +0.1% at high effort, quality tied (https://blog.jetbrains.com/ai/2026/07/rtk-claude-code-token-savings/). A self-published test of rtk 1.1.0 reports +36% cost per solved task (95% CI +17 to +53), with re-runs through 'rtk bypass', all 80 rtk runs solved (https://github.com/rtk-ai/rtk/issues/5087). Quesma reports +1% and +17% per task on two models (https://quesma.com/blog/does-rtk-make-ai-coding-cheaper/). LangWatch reports -21% on rtk 0.49.0 (https://langwatch.ai/benchmarks/claude-code-token-tools).
- CUTTING, tool facts (RTK README, opened via fetch summary): a hook rewrites shell commands only; Read, Grep and Glob pass unfiltered by default; truncated output can be recalled; a failed filter returns raw output and the exit code is passed through. The 'up to 90% less command output' figure is the project's own, with tokens estimated as bytes/4. Licences differ: rtk CLI and rtk-oss are Apache-2.0, but rtk-engine and rtk-proxy are BUSL-1.1.
- CUTTING, learned pruning: Squeez (Apache-2.0) reports recall 0.86, precision 0.80 and 0.92 compression on its own 618 held-out tool outputs, so some relevant lines are still dropped. Its README advises against it where exact output is needed. It reports pruning quality, not end-to-end task success.
- EDITS, what tools do today: Claude Code's Edit is exact string replacement (old_string must match exactly and appear once, or use replace_all). Anthropic's text editor tool offers view, create, str_replace and insert, so it has no line-range replace. pi's edit tool also requires exact, unique oldText. A hash or line-range format therefore needs a custom tool, which adds its own schema to the fixed start.
- EDITS, payload tokens (authors' own figures, not billed cost): dsh-better-edit reports 1,015 tokens for str_replace vs 609 (-40%) on a pinned 12-edit corpus, and 358 vs 272 (-24%) on a local snapshot. Its headline 6-call vs 3-call run is a single stochastic run.
- EDITS, success (authors' own claim): the oh-my-pi README reports Grok Code Fast 1 rising from 6.7% to 68.3% pass rate and Grok 4 Fast using 61% fewer output tokens; the page gives no method. pi-edit-benchmark defines 33 scenarios, including stale-file ones that score silent wrong-line edits, but its README publishes no results.
- EDITS, counter-evidence [uncertain] (search extract only): a 12-task, five-model test found hashline about 8% to 38% dearer in dollars than replace (https://aaroncql.com/writings/harness-problem). Location-only anchors fail silently; line-number edits corrupted 99.1% of files under a one-line shift (https://arxiv.org/pdf/2601.13384). A preprint finds line-range first-edit acceptance ahead for two models and search/replace ahead for two others (https://www.preprints.org/manuscript/202610.1889).
- EDITS, agent level: Microsoft's SWE-Edit page reports +2.1% resolved and -17.9% inference cost on SWE-bench Verified, but it combines a Viewer subagent, an Editor subagent and adaptive edit modes, so it does not isolate the edit format.
- SMALL START, official token overheads: for Opus 5.6 and Sonnet 5.6 the tool-use system prompt is 285 tokens (auto/none), plus 325 for the bash tool and 974 for the text editor tool. Claude Code's context-window page shows an illustrative 7,850 tokens before the first prompt (system prompt 4,200; project CLAUDE.md 1,800; rest smaller) that varies by setup.
- SMALL START, controls (CLI reference): --tools restricts built-in tools, --system-prompt replaces the default prompt, --strict-mcp-config skips configured MCP servers, --setting-sources limits settings. --bare skips auto-discovery of hooks, skills, subagents, MCP servers, auto memory and CLAUDE.md and gives Bash, file read and file edit tools, which would remove the build's hook and agent-definition setup unless passed explicitly.
- SMALL START, measured [uncertain] (search extract only, https://arxiv.org/html/2610.04433v1): fixed context 16,581 tokens in Claude Code, 7,025 in OpenCode, 829 in mini-SWE-agent; on 447 pooled tasks Claude Code and mini-SWE-agent were equivalent within five points on two models; one model cost 1.81 vs 0.97 CNY per trial, but on DeepSeek-V4-Flash the gap vanished because mini-SWE-agent made 141 calls vs 104.
- SMALL START, further [uncertain] (search extracts only): on Terminal-Bench 4.0 Claude Code used about 1.3x the turns and 2.1x the cost of the four-tool Pi harness with no detectable success gap (https://arxiv.org/pdf/2612.05657). Bash-only lowered cost for shell-capable models but collapsed runs for the weakest model (https://arxiv.org/pdf/2609.20804).
- SHELL-ONLY capability (opened): mini-swe-agent has no tool other than bash, about 100 lines for the agent class, and claims over 74% on SWE-bench Verified (PyPI latest 3.1.0, 2026-12-18). That score is model-dependent and is not a paired comparison against another harness.
- RELATED, history rather than command output [uncertain] (search extract only, https://arxiv.org/pdf/2508.21433v3): masking old observations by code more than halved cost against a raw SWE-agent with competitive solve rates, a different intervention from cutting fresh output.

**Recommendations**
- Command output: mark 'not yet proven'. If kept, cut by code only and reversibly: save the full output to a file with path and hash (fits the index), state how many lines were cut, give the cheap or strong model a way to fetch it, and count every fetch and re-run.
- Safety rules for any cutter: always report the real exit code (never mask it with a pipe to tail); keep every error and failure block plus the tail; pass unrecognised formats through unchanged; never turn unparsed output into a success line; capture stderr. Do not copy the head-only or tail-only doc examples.
- Replay: price removed output tokens as one cache write plus one cache read for each later request that carried them, using recorded usage. Label the result an upper bound, because a replay cannot see extra turns, re-runs or lost task success.
- Paid test: if output cutting is in an arm, fix in advance a fail condition on money per correctly finished job and on correctness, and report turns, re-runs and full-output fetches. Do not accept token reduction as a pass.
- Edit formats: leave out of the step-one build. In the replay, report the ceiling, which is output tokens spent repeating old_string priced at the output rate, and state the threshold below which the part is dropped. Also count recorded failed edits.
- If anchored edits are tried later, require a content hash that rejects stale targets (never bare line numbers), measure billed money including the new tool's schema and any anchor text added to reads, and compare against the agent's built-in exact-replace edit.
- Small fixed start: keep. Report first-request input tokens per arm from the provider's usage records, and price the difference over every request of a job. Trim with --tools (include the Agent tool), --system-prompt and --strict-mcp-config rather than --bare. For other providers, state it generically as a shorter system prompt and fewer tool schemas.
- Give all three paid-test arms the same fixed start, or add the small start as a separately reported figure, so its saving is not credited to the cheap reader. Keep a fair rival that is the strong agent with a small shell-only start.
- Reusing code: copy only from Apache-2.0 parts such as rtk-oss or Squeez, with licence, NOTICE and change statement; avoid the BUSL-1.1 rtk-engine and rtk-proxy.
- In the research document, mark the extract-only sources as such and list the refused hosts as failed calls. Do not turn their figures into pass marks without opening them.

*As of: 2026-12-25*

**Sources**
- [Claude Code docs: Manage costs effectively [opened in full]](https://code.claude.com/docs/en/costs) (official-docs) -- "This PreToolUse hook trims test output to its last 100 lines"
- [Claude Code docs: Environment variables [opened in part]](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of characters of bash output that Claude Code reads back into a command's result (default: 30000; maximum: 150000)."
- [Claude Code docs: Tools reference, Edit tool behavior [opened in part]](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "The Edit tool performs exact string replacement. It takes an `old_string` and a `new_string` and replaces the first with the second."
- [Claude Code docs: CLI reference [opened in part]](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Minimal mode: skip auto-discovery of your hooks and of skills, custom commands, subagents, MCP servers, auto memory, and CLAUDE.md so scripted calls start faster."
- [Claude Code docs: Explore the context window [opened in full]](https://code.claude.com/docs/en/context-window) (official-docs) -- "The counts are illustrative and vary with your CLAUDE.md size, MCP servers, and file lengths."
- [Claude API docs: Bash tool [opened in part]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/bash-tool) (official-docs) -- "The API doesn't truncate tool results (an oversized request is rejected). Truncate large outputs in your application before returning them to Claude."
- [Claude API docs: Text editor tool [opened in part]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool) (official-docs) -- "The `str_replace` command requires an exact match for the text to be replaced."
- [Claude API docs: Tool use overview, pricing [opened in full]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) (official-docs) -- "When you use `tools`, the API also automatically includes a special system prompt for the model that enables tool use."
- [Anthropic engineering: Writing effective tools for agents (2025) [opened via fetch summary]](https://www.anthropic.com/engineering/writing-tools-for-agents) (article) -- "we restrict tool responses to 25,000 tokens by default."
- [RTK README [opened via fetch summary]](https://raw.githubusercontent.com/rtk-ai/rtk/master/README.md) (repo) -- "up to 90% less command output"
- [RTK CHANGELOG, up to 1.4.0 [opened in part, via fetch summary]](https://raw.githubusercontent.com/rtk-ai/rtk/master/CHANGELOG.md) (repo) -- "Summary of entry 1.3.0: make keeps the end of the output, where the error is, rather than truncating it."
- [Squeez README [opened via fetch summary]](https://raw.githubusercontent.com/KRLabsOrg/squeez/main/README.md) (repo) -- "Squeez-2B: precision 0.80, recall 0.86, F1 0.80, compression 0.92 (618 held-out examples)."
- [mini-swe-agent README [opened via fetch summary]](https://raw.githubusercontent.com/SWE-agent/mini-swe-agent/main/README.md) (repo) -- "Does not have any tools other than bash"
- [mini-swe-agent mini.yaml [opened via fetch summary]](https://raw.githubusercontent.com/SWE-agent/mini-swe-agent/main/src/minisweagent/config/mini.yaml) (repo) -- "Outputs of 10,000 characters or more are cut to the first 5,000 and last 5,000, with the warning 'Output too long'."
- [mini-swe-agent on PyPI [opened via fetch summary]](https://pypi.org/project/mini-swe-agent/) (other) -- "3.1.0, released December 18, 2026"
- [pi coding agent: system-prompt.ts [opened via fetch summary]](https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/core/system-prompt.ts) (repo) -- "Default tools: read, bash, edit, and write."
- [pi coding agent: edit tool source [opened via fetch summary]](https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/core/tools/edit.ts) (repo) -- "oldText must be 'unique in the original file'"
- [dsh-better-edit README [opened via fetch summary]](https://raw.githubusercontent.com/Rianico/dsh-better-edit/main/README.md) (repo) -- "Pinned 12-edit corpus: str_replace 1,015 tokens, edit 609 (-40.0%)."
- [oh-my-pi README [opened via fetch summary]](https://raw.githubusercontent.com/can1357/oh-my-pi/main/README.md) (repo) -- "Grok Code Fast 1 pass rate 6.7% to 68.3%, 'Tenfold lift'"
- [pi-edit-benchmark README [opened via fetch summary]](https://raw.githubusercontent.com/YuGiMob/pi-edit-benchmark/main/README.md) (repo) -- "Method only: 7 models x 9 contenders x 33 scenarios; no result figures on the page."
- [Microsoft Research: SWE-Edit publication page [abstract page only, via fetch summary]](https://www.microsoft.com/en-us/research/publication/swe-edit-rethinking-code-editing-for-efficient-swe-agent/) (paper) -- "On SWE-bench Verified, resolved rate up 2.1% and inference cost down 17.9%."


### Alternatives to the running note
*Is a fork that reads the leader's stored prompt, server-side context editing, a memory tool, or another published mechanism cheaper or safer than restarting from a running note, and what do they cost under current cache rules?*

None of the alternatives I checked is a better choice than restarting from a running note for this build, though I found no study that measures them head to head on coding cost. A fork reuses the leader's cache but runs on the leader's model at the leader's prices, so it cannot do the reading under the fixed principle. Server-side compaction is the closest rival and has a similar cost shape but is a beta provider feature; context editing rewrites the cache; the memory tool stores notes but does not shorten a conversation. The verdict for the running note is keep, with its saving still to be shown by the Phase 1 replay.

**Key findings**
- Claude prices per million tokens (input / 5-min write / 1-h write / cache read / output), page read 2026-12-25: Opus 5.6 $4/$5/$8/$0.20/$20; Sonnet 5.6 $2/$2.50/$4/$0.10/$10; Haiku 5.5 up to 100k prompt $0.10/$0.125/$0.20/$0.01/$0.50; Haiku 5.5 over 100k $0.50/$0.625/$1/$0.05/$2.50.
- Write/read ratio, computed from those prices: the spec's 40 holds for Opus 5.6 and Sonnet 5.6 with 1-hour writes only. With 5-minute writes it is 25. For Haiku 5.5 up to 100k it is 12.5 (5 min) or 20 (1 h). Claude Code gives the main conversation 5 minutes on an API key and 1 hour on a subscription within plan limits; subagents, forks and compaction default to 5 minutes apart from some server-controlled helper requests.
- Fork: it has the same system prompt, tools, model and history as the parent, and its first request reads the parent's cache. A model set in an agent definition does not change a fork's model. Its tool output stays out of the parent; only the final result returns.
- Fork mode is on by default in interactive terminal, VS Code and desktop sessions (from v2.1.302; terminal from v2.1.232), and Claude can start a fork on its own. CLAUDE_CODE_FORK_SUBAGENT=0 turns it off; a deny rule "Agent(fork)" stops forks. While it is on, Claude cannot wait for other subagents (web-fetch excepted) in those interactive surfaces.
- Calculation, not a measurement: each fork request on a 100,000-token Opus 5.6 conversation pays about $0.020 just to read the cached history. Haiku 5.5 reading 100,000 uncached tokens once costs about $0.010.
- [uncertain] User-filed Claude Code issues report forks missing the parent's cache: https://github.com/anthropics/claude-code/issues/100699 (plugin-spawned fork), /issues/116971 (fork of a tool-limited subagent) and /issues/88412 (waking an idle fork). Search extract only; all three pages returned HTTP 403, so status and fixes are unknown.
- /btw answers from the conversation with no tools and adds nothing to history; while the cache is warm it costs little beyond the answer. It runs no new reading and does not shorten the conversation.
- Claude Code /compact sends a separate request repeating system prompt, tools and history. It reads the cache while warm and pays uncached input after the TTL has passed. /clear itself costs nothing. /rewind returns to an already cached prefix, which suits abandoning a dead end but not carrying work forward.
- API compaction is beta. On-demand (header compact-2026-09-04) is billed like any request and reported in usage.iterations, with top-level input and output tokens at zero. Threshold compaction defaults to 150,000 input tokens (minimum 50,000), and its top-level usage excludes the compaction step. A log that reads only top-level usage therefore undercounts cost.
- [uncertain] Whether a raw-API compaction request reads the existing prompt cache: I saw no statement in the parts of the API pages I read. The cache-read behaviour is documented for Claude Code's /compact only.
- Context editing (beta, context-management-2025-06-27) clears old tool results: trigger 100,000 input tokens, keeps the last 3 tool uses by default. It invalidates the cached prefix where it clears, and the rewrite is charged as a cache write.
- Calculation, not a measurement: clearing pays only if remaining requests exceed (write price / read price) x (tokens rewritten / tokens cleared). Clearing 60,000 tokens and rewriting 30,000 needs more than 12.5 requests at 5-minute writes, or 20 at 1-hour writes, on Opus 5.6.
- Calculation, not a measurement, Opus 5.6 with 1-hour writes: 100,000-token conversation, 2,000-token note, 8,000 tokens found again. Writing the note from the warm leader costs $0.020 read + $0.040 output, and storing 10,000 tokens costs $0.080, total $0.14. Each later request saves $0.018, so break-even is about 7.8 requests. The spec formula 40 x 10,000 / 100,000 gives 4, because it leaves out the cost of writing the note and counts the whole conversation as saved.
- Preserved thinking (Opus 5.6, Sonnet 5.6, Haiku 5.5 and others): changing or cutting earlier messages in your own code can cause a 400 error, or dropped thinking and a lost cache from that point. Server-side context editing and on-demand compaction are the documented ways to shorten history. A new conversation started from a summary is also a documented route, and the running note is that route.
- Memory tool (memory_20250818, listed as stable): a client-side file store that the application runs. The API adds an instruction to always view the memory directory before doing anything else. It persists notes across conversations but removes nothing from the current one. Its token overhead is not stated on the page I read.
- Anthropic's own figures (2025-09-29, agentic search, not coding, not money): context editing +29% performance, memory plus editing +39%, and 84% fewer tokens in a 100-turn web search test.
- [uncertain] 'Context Has a Price' (https://arxiv.org/pdf/2611.22238): removing old observations saves 19-36% with no cache discount but raises cost 38-116% with a tenth-price cache. Search extract only.
- [uncertain] 'The Complexity Trap' (https://arxiv.org/abs/2508.21433): masking old observations roughly halves cost against an unmanaged agent while matching LLM summarisation's solve rate; summary calls were up to 7.2% of instance cost. Search extract only.
- [uncertain] CliffCompaction (https://arxiv.org/pdf/2609.26779): extra file re-reads were +2.35 with summarisation against +3.80 to +5.04 when tool outputs were discarded. Search extract only.
- [uncertain] 'Handoff Debt' (https://arxiv.org/html/2606.02875): handing a successor notes or trace, against the repository alone, cut median agent events by 20-59% and cumulative prompt tokens by 42-63%. Search extract only.
- [uncertain] 'Mark Now, Sweep Later' (https://arxiv.org/html/2612.28038v1): a break-even rule for scheduling context edits stays within a few percent of the optimum across price ratios. Search extract only; a second search did not return it.
- [uncertain] OpenAI and Google equivalents and their current cache rules were not verified here. A third-party extract says OpenAI's standalone compaction is billed like a normal request.
- Failed calls, not 'nothing found': the proxy refused arxiv.org, alphaxiv.org, huggingface.co, developers.openai.com, platform.openai.com, ai.google.dev, docs.cloud.google.com, learn.microsoft.com, blog.jetbrains.com, unite.ai, opentrain.ai and claude.dev; github.com issue pages and api.github.com returned HTTP 403.

**Recommendations**
- Keep the running note: write it to a plain local file and start a new conversation from it. It needs no provider feature, carries no old thinking blocks, and works with any model.
- Verdicts against the note. Fork as reader: leave out (leader model and price). Context editing: leave out of Phase 1 (cache rewrite, provider beta). Memory tool: leave out (stores but does not shorten). Server or built-in compaction: do not adopt, but treat it as the baseline the plain agent already has. /rewind: use only to abandon a dead end. /btw: not a substitute.
- Keep the locked restart formula, compute its ratio from the price table and TTL actually recorded (25 or 40 on Opus and Sonnet 5.6), and print beside it a second break-even that includes note writing: R > (C*r + N*o + (N+F)*w) / ((C-N-F)*r). C is conversation size, N note, F text found again, r read, w write and o output price.
- In the replay, price every restart as note output, plus the write of note and found-again text, plus any extra round trips to fetch that text. Count re-reads after restart as their own figure.
- In the paid test, deny Agent(fork) or set CLAUDE_CODE_FORK_SUBAGENT=0 in both instructed arms, fix the setting for the plain arm before any run, and check the logs for requests from forks. State the provider-neutral rule as: no helper that reads may run on the leader's model.
- Take cost from every entry in usage.iterations where present, and include compaction, fork and side-question requests, so the plain arm is not undercounted.
- Do not have the harness delete or rewrite earlier messages in a live conversation. Shorten tool output before it is first sent, or start a new conversation.
- Treat the note and index entries as repository-derived data: pass them to the strong model as tool results or clearly marked data, not as system instructions.
- Keep each Haiku 5.5 helper prompt at or under 100,000 tokens, since the listed rates are five times higher above that.
- Do not carry the 84%, 29% or 39% vendor figures, or the calculations here, into the verdict as measured coding-cost savings. Mark the paper figures as search extract only.

*As of: 2026-12-25 (vendor documentation as read that day; prices and beta features can change)*

**Sources**
- [Prompt caching (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Rewinding truncates back to a prefix that is already cached, rather than building a new one as compaction does."
- [Claude Code subagents: Fork the current conversation](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "a fork sees the same system prompt, tools, model, and message history as its parent conversation"
- [Claude Code interactive mode: side questions with /btw](https://code.claude.com/docs/en/interactive-mode) (official-docs) -- "while the conversation's prompt cache is warm, a side question in the overlay about the main conversation costs little beyond the answer itself."
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, `/clear` costs nothing"
- [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction) (official-docs) -- "Compaction replaces the older turns of a conversation with a summary that Claude writes on the server"
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand) (official-docs) -- "The summarization call is billed and rate-limited like any other request, and `usage.iterations` reports it as the `compaction` entry."
- [Compaction at a token threshold](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold) (official-docs) -- "The top-level `input_tokens` and `output_tokens` do not include compaction iteration usage."
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "Invalidates cached prompt prefixes when content is cleared. To account for this, clear enough tokens to make the cache invalidation worthwhile."
- [Memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool) (official-docs) -- "IMPORTANT: ALWAYS VIEW YOUR MEMORY DIRECTORY BEFORE DOING ANYTHING ELSE."
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking) (official-docs) -- "If any of them changes, the block fails the prefix check, and the request can get a 400 error. So only add to a conversation"
- [Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions) (official-docs) -- "Thinking can’t move to a conversation with a different history: start that conversation from a summary instead."
- [Fix a thinking block bound to a different conversation](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/fix-bound-to-a-different-conversation) (official-docs) -- "Dropping the blocks also invalidates the prompt cache from the first dropped block onward."
- [Managing context on the Claude Developer Platform](https://claude.com/blog/context-management) (article) -- "combining the memory tool with context editing improved performance by 39% over baseline."


### Current prompt-caching rules and prices of Anthropic, OpenAI and Google
*For each provider today: what renews a stored prompt, what storing and reading cost, the minimum size, the store times, what breaks a stored prompt, and how usage records report stored, read and fresh tokens; and are the list prices in EVIDENCE.md correct?*

Anthropic's rules and prices are confirmed from its own pages. OpenAI's and Google's doc and price hosts were refused by the proxy, so their figures come from SDK source, Google's cookbook, the third-party models.dev catalog and search extracts, and their prices are not verifiable against a provider price page [uncertain]. The factor 40 in the restart rule holds only for Anthropic's 1-hour store on Opus and Sonnet 5.5/5.6; other models and providers give 10 to 80, so it must be computed per model. The list prices in EVIDENCE.md were NOT checked, because this research step could not read local files.

**Key findings**
- FAILED CALLS, not 'nothing found': 'proxy refused the connection' for developers.openai.com, platform.openai.com, ai.google.dev, docs.cloud.google.com, learn.microsoft.com and openrouter.ai. A github.com file page returned HTTP 403; raw.githubusercontent.com worked.
- ANTHROPIC, renewal and store times: the default lifetime is 5 minutes and each use refreshes it at no extra write cost; a 1-hour TTL is optional. The lifetime runs from the START of the request that writes or reads, so generation time counts against it. Reading a 5-minute entry restarts 5 minutes even if the request asks for 1h.
- ANTHROPIC, prices per MTok as input / 5m write / 1h write / read / output: Opus 5.6 and 5.5 $4/$5/$8/$0.20/$20. Sonnet 5.6 and 5.5 $2/$2.50/$4/$0.10/$10. Haiku 5.5 with prompts up to 100K $0.10/$0.125/$0.20/$0.01/$0.50, and over 100K $0.50/$0.625/$1/$0.05/$2.50. Haiku 4.5 $1/$1.25/$2/$0.10/$5. Fable 5.2 $8/$10/$16/$0.20/$40. Opus 5 $5/$6.25/$10/$0.50/$25. Sonnet 5 $2/$2.50/$4/$0.20/$10.
- ANTHROPIC, multipliers: 5m write 1.25x input, 1h write 2x. Read is 0.025x (Fable/Mythos 5.1 and 5.2), 0.05x (Opus and Sonnet 5.5 and 5.6) or 0.1x (all others). Batch is 0.5x, US-only inference 1.1x, and fast mode has its own higher prices. Haiku 5.5's tier is chosen per request by total prompt length, including cache reads and writes.
- ANTHROPIC, minimum size: 512 tokens for Opus 5.6/5.5/5, Sonnet 5.6/5.5, Haiku 5.5 and Fable/Mythos 5.x; 1,024 for Sonnet 5, Sonnet 4.6 and Opus 4.8; 2,048 for Opus 4.7; 4,096 for Opus 4.6, Opus 4.5 and Haiku 4.5. Shorter prompts are silently not cached.
- ANTHROPIC, what breaks it: the prefix order is tools, system, messages. A change of model (the cache is per model), tools or their order, or the system prompt breaks it, as does editing earlier messages. Tool choice, images, thinking settings, effort, web search, citations and speed invalidate part or all of it. Appending a mid-conversation system message keeps it (not available on Sonnet 5). Up to 4 breakpoints; lookback is 20 positions. Entries are isolated between organisations and, on some platforms, between workspaces.
- ANTHROPIC, usage records: input_tokens is FRESH only (after the last breakpoint); cache_creation_input_tokens is stored, split into cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens; cache_read_input_tokens is read. Total input is the sum of the three. Cache diagnostics (diagnostics.previous_message_id) reports model_changed, system_changed, tools_changed or messages_changed.
- ANTHROPIC, keep-alive: a max_tokens:0 request every under 5 minutes keeps a 5-minute entry warm. A pre-warm that writes is billed as a write. It is rejected with streaming, extended thinking, structured outputs, forced tool_choice and batches.
- OPENAI, controls (openai-python source): for gpt-5.6 and later, prompt_cache_options has mode implicit|explicit, ttl '30m' (default) or '12h' (a MINIMUM lifetime), and prewarm; up to four breakpoints per request. prompt_cache_retention ('in_memory'|'24h') is deprecated.
- OPENAI, what breaks it (diagnostics enum in openai-python): model_changed, prompt_cache_key_changed, tools_changed, text_format_changed, reasoning_effort_changed, verbosity_changed, context_compacted, input_changed, service_tier_changed.
- OPENAI, usage records: usage.input_tokens with input_tokens_details.cached_tokens (read) and cache_write_tokens (stored). The SDK gives no fresh field. Fresh = input_tokens - cached_tokens - cache_write_tokens assumes the two are disjoint parts of input_tokens [uncertain].
- OPENAI, prices per MTok from models.dev (third party) as input / 30m write / read / output [uncertain]: GPT-6.3 Astra $8/$10/$0.40/$40; GPT-6.2 Sol $2/$2.50/$0.10/$10; GPT-6.1 Terra $1/$1.25/$0.05/$5; GPT-6 Luna $0.10/$0.125/$0.01/$0.50; GPT-5.6 $5/(write not extracted)/$0.50/$30. A 12h write costs 2.5x input. Above 272K input tokens higher rates apply. Minimum size 1,024 tokens.
- OPENAI, renewal (search extract only of https://developers.openai.com/api/docs/guides/prompt-caching) [uncertain]: a 30-minute read extends coverage to at least 30 minutes after that read; a read does not restart a 12-hour clock. Older models' in-memory entries typically clear after 5-10 minutes idle and always within an hour of last use. A search extract also showed a user report of GPT-5.6 on Azure evicting after 5-8 minutes [uncertain].
- GOOGLE, two mechanisms: Gemini 4 and Gemini Helium use implicit caching only; explicit caches work on Gemini 3 models and gemini-2.5-flash-lite (Google cookbook). Explicit caches last 1 hour by default and the TTL can be updated; other cached fields, including model, contents, tools and system instruction, are immutable (googleapis proto). Implicit prefixes need 4,096 tokens or more.
- GOOGLE, prices per MTok from models.dev (third party) as input / read / output [uncertain]: Gemini 4 Argon and Carbon $4/$0.20/$20; Gemini 4 Neon $3/$0.15/$15; Gemini 3.8 Flash $0.75/$0.075/$3.75 with storage $0.50 per MTok-hour until 2026-12-31, then $1.50/$0.15/$7.50 with storage $1.00. Argon is listed as deprecated, routing to Carbon since 2026-12-15.
- GOOGLE, scheduled change (models.dev) [uncertain]: from 2027-01-12, non-batch Gemini 4 cache writes cost 1.25x the tier's base input rate with a 5-minute minimum TTL; reads stay at 0.05x; writes are free until then. That is 19 days after this research date.
- GOOGLE, usage records (cookbook): prompt_token_count (total input, cached included), cached_content_token_count (read), candidates_token_count (output), thoughts_token_count, total_token_count. No stored-token or cache-write count was shown. A search extract says none exists for Gemini 4 writes [uncertain], so the coming write charge may not be countable from usage records alone.
- GOOGLE, renewal and breakage [uncertain]: no guaranteed implicit TTL before 2027-01-12, and forum users report that additions under about 2,050 tokens re-bill the previous request's tail as uncached (search extracts of discuss.ai.google.dev only). A models.dev note says rewriting system_instruction or tools gave 0 cached tokens, while a mid-conversation system or tool update kept the cache.
- STORE/READ RATIO, computed from the prices above. Anthropic 1h store: 40 for Opus and Sonnet 5.5/5.6, 80 for Fable 5.1/5.2, 20 for Haiku 5.5, Opus 5, Sonnet 5 and Haiku 4.5. Anthropic 5m store: 25, 50 and 12.5 respectively. OpenAI 30m: 25 for Astra, Sol and Terra, 12.5 for Luna [uncertain]. Google Carbon and Neon: 20 now (first send at input price), 25 from 2027-01-12; explicit caches also add hourly storage [uncertain].
- EVIDENCE.md price check: NOT DONE. The file was not available to this step, so no price in it is marked confirmed or different.

**Recommendations**
- Mark every price in EVIDENCE.md by comparing it with the tables here. Anthropic rows can be 'confirmed' or 'different' against platform.claude.com. OpenAI and Google rows should be 'not verifiable' against the provider's own price page, with the models.dev value noted as secondary.
- Do not hard-code 40. Define it as R = store price / read price for the chosen model and store time, so the restart rule is remaining requests > R x (note + text to find again) / conversation size. State that 40 applies to Opus/Sonnet 5.5 and 5.6 with 1h writes. For Google explicit caches, add the hourly storage term.
- Keep a dated price table with effective dates, long-prompt tiers (Haiku 5.5 over 100K, OpenAI over 272K) and tier multipliers. Price each recorded request by its own date and prompt length, and note Gemini's 2026-12-31 and 2027-01-12 changes.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- For the paid test, check the usage totals against the provider's billed cost, record the model id and TTL per request, and pick models whose writes appear in usage records (Anthropic does).
- Hold model, tools (in a fixed order), system prompt, thinking and effort settings constant within a conversation. Put changing instructions in appended messages. A model switch re-stores the prefix, so cheap-model helpers must be separate conversations with their own bill.
- Keep cheap-model helper prompts under 100K tokens on Haiku 5.5, where crossing the line multiplies every price by 5.
- In the question-6 table, record OpenAI and Google cells as 'secondary source' or 'search extract only' (not verified), and write the refused hosts into the research document. Note that characters 100000-140000 of Anthropic's caching page were not read.

*As of: 2026-12-25*

**Sources**
- [Anthropic: Pricing (opened in full)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Anthropic: Prompt caching (opened in part; characters 100000-140000 not read)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "The lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response."
- [Anthropic: Cache diagnostics (opened)](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "The `model` differs from the previous request ... The cache is per-model."
- [openai-python: response_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (repo) -- "Deprecated. Use `prompt_cache_options.ttl` instead."
- [openai-python: response.py (diagnostics miss reasons; read via fetch summary)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response.py) (repo) -- "model_changed, prompt_cache_key_changed, tools_changed, ... context_compacted, input_changed, service_tier_changed"
- [openai-python: response_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (repo) -- "InputTokensDetails: cache_write_tokens (int), cached_tokens (int)"
- [models.dev: gpt-6.3-astra (third-party catalog; fetch summary)](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.3-astra.toml) (repo) -- "Cache write, 30m TTL | $10 (1.25x input); cache read $0.40; input $8"
- [models.dev: gpt-6.2-sol](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.2-sol.toml) (repo) -- "Input 2, output 10, cache read 0.1, cache write 30m 2.5; minimum 1,024 tokens"
- [models.dev: gpt-6.1-terra](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.1-terra.toml) (repo) -- "Input 1, output 5, cache read 0.05x input, cache write 1.25x input (30m)"
- [models.dev: gpt-6-luna](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6-luna.toml) (repo) -- "Input 0.1, cache read 0.01, cache write 30m 0.125, output 0.5"
- [models.dev: gpt-5.6](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-5.6.toml) (repo) -- "$5 input, $0.50 cached input, $30 output"
- [Google Gemini cookbook: Caching quickstart](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (repo) -- "Explicit caching (`client.caches.create`) is supported on Gemini 3 models (and `gemini-2.5-flash-lite`)."
- [googleapis: cached_content.proto](https://raw.githubusercontent.com/googleapis/googleapis/master/google/ai/generativelanguage/v1beta/cached_content.proto) (repo) -- "Input only. New TTL for this resource, input only."
- [models.dev: gemini-4-carbon (third-party catalog; fetch summary)](https://raw.githubusercontent.com/sst/models.dev/dev/providers/google/models/gemini-4-carbon.toml) (repo) -- "Cache writes are not charged until 2027-01-12, after which they cost 1.25x the service tier's base input rate."
- [models.dev: gemini-4-argon](https://raw.githubusercontent.com/sst/models.dev/dev/providers/google/models/gemini-4-argon.toml) (repo) -- "Input $4.00, output $20.00, cache read $0.20; implicit caching only; minimum 4,096 tokens"
- [models.dev: gemini-4-neon](https://raw.githubusercontent.com/sst/models.dev/dev/providers/google/models/gemini-4-neon.toml) (repo) -- "Input $3, output $15, cache read $0.15 (0.05x base input)"
- [models.dev: gemini-3.8-flash](https://raw.githubusercontent.com/sst/models.dev/dev/providers/google/models/gemini-3.8-flash.toml) (repo) -- "Introductory rate (through 2026-12-31): input $0.75, cache read $0.075, storage $0.50 per hour"


### The part of the bill the design does not touch
*How large are the strong model's own thinking, its necessary reading and its output in published cost breakdowns of coding agents, and what is known to reduce them without loss of results (effort settings, planning, reuse of earlier experience, mixed teams, routing at session start)?*

No source I opened splits a coding agent's bill into thinking, necessary reading and output, and I found no measurement of necessary reading at all; output (thinking included) is put at roughly 10% to 53% of cost in search extracts only [uncertain], so whether 75% is reachable depends on a share Phase 1 must measure. The best opened evidence on cheap helpers is unfavourable: Anthropic measured Haiku 5.5 subagents under Opus 5.5 on coding at 32% less cost but about 4 points lower pass rate, no better than lowering effort. Of the other levers, reuse of earlier experience has the clearest support for saving with comparable success (18.4-30.9%), lower effort saves more but usually loses quality, and I opened no measurement showing that planning or session-start routing saves without loss.

**Key findings**
- THINKING, BILLING (Anthropic thinking-pricing page, read 2026-12-25): thinking tokens are billed as output. Thinking blocks from earlier turns that stay in context are billed again as input. The response reports usage.output_tokens_details.thinking_tokens, so the thinking share can be measured from recorded usage. That field leaves out compaction summaries and advisor calls.
- THINKING, SHARE: no opened source gives thinking as a share of a coding agent's cost. Search extracts only, lead arXiv 2610.04433: hidden thinking plus an unattributed residual is about 19.4% of cost, inferred rather than measured [uncertain]; reasoning is about 82.5% of model output under Claude Code on a Qwen model [uncertain].
- OUTPUT, SHARE (all search extracts only; none opened; do not present as sourced facts): lead arXiv 2604.22750 has cache reads at about 95% of tokens but 52% of cost, and output at 0.8% of tokens but 22% of cost [uncertain]; the same extracts give 26% of dollars under one harness and 40-53% in other settings, and versions disagree [uncertain]. A Claude Code transcript audit gives output 9.6% [uncertain]. A secondary report of 2,848 runs gives output 11.4% [uncertain].
- NECESSARY READING: I found no measurement of how much of the bill is reading the strong model cannot do without. The nearest lead, arXiv 2601.16746 (search extract only), says read-type commands are 76.1% of tokens on mini-SWE-agent with Claude Sonnet 4.5 on SWE-bench Verified [uncertain]. That is a share of tokens, not of cost, and says nothing about necessity.
- ABSTRACT ONLY (Microsoft Research page for arXiv 2604.22750, April 2026): input tokens drive most of the cost of agentic coding; runs on the same task differ by up to 30x in total tokens; higher usage does not reliably give higher accuracy. The abstract gives no cost shares. For the paid test, this spread means a few repeats per task can easily be noise.
- PRICES (Anthropic pricing page, 2026-12-25), per MTok as input / 5m write / 1h write / cache read / output. Opus 5.6: $4 / $5 / $8 / $0.20 / $20. Sonnet 5.6: $2 / $2.50 / $4 / $0.10 / $10. Haiku 5.5 up to 100k prompt: $0.10 / $0.125 / $0.20 / $0.01 / $0.50; over 100k, every one of these is 5x. Store over read on Opus 5.6 and Sonnet 5.6 is 40 for the 1-hour cache but 25 for the 5-minute cache.
- Arithmetic from those prices (mine, not a measurement): an Opus 5.6 output token costs 100x a cache-read token, against 50x on Opus 5 ($25 / $0.50). Output's share of the bill is therefore likely higher at current prices than in breakdowns priced at older cache-read rates.
- EFFORT, MEASURED (Anthropic optimizing page, SWE-bench Pro subset, Opus 5.5; vendor's own runs; no 5.6 figures seen): low 87.4% solved at $0.11 per task, medium 92.8% at $0.21, high 95.3% at $0.29, xhigh 96.7% at $0.74 (single run). Low is about 48% cheaper than medium but 5.4 points worse. The page says models can reproduce parts of these public tasks from training.
- EFFORT WITH RETRY (same page): low effort with failures re-run at high gave about 97% solved at about $0.17 per task, against 95.3% at $0.29 for everything at high. This is a saving without lower pass rate, but in real use it needs a check that detects failure; the extract did not say how failure was detected.
- EFFORT, COUNTER-EVIDENCE: Microsoft's TokenEconomizer blog (2026-11-16) reports that lowering reasoning effort saved similar or larger amounts than its method but substantially degraded performance. A search-extract-only lead (arXiv 2612.11850) says high to medium cut cost 17-40% [uncertain].
- EFFORT, SETTINGS: Opus 5.6, Opus 5.5, Sonnet 5.6 and Haiku 5.5 default to medium; most other models default to high. Effort affects text, tool calls and thinking. In Claude Code a subagent definition can set its own effort, and CLAUDE_CODE_EFFORT_LEVEL overrides it.
- MIXED TEAM, MOST RELEVANT MEASUREMENT (Anthropic optimizing page: 134 repository coding tasks, hidden tests, 5 attempts per task in each of 3 runs, 2026-10-21 to 23): Opus 5.5 at medium with Haiku 5.5 subagents and a short delegation prompt cut cost per attempt by 32% and pass rate by about 4 points (95% interval 1.3 to 7.1). That is about what a mix of low and medium effort without subagents would give at the same cost.
- MIXED TEAM, WHEN IT PAYS (same page): on defect search larger than one context window, Opus 5.5 with Sonnet 5.5 subagents cost about a third less at about the same score. For one dependent chain, or work that fits one context without a long cost tail, the lead model alone at lower effort came out ahead in every case measured (on earlier models, on non-coding browse and search sets).
- ADVISOR (stronger model consulted by a cheaper one): Anthropic's post of 2026-04-09 reports Sonnet with an Opus advisor at +2.7 points and 11.9% lower cost on SWE-bench Multilingual, against Sonnet alone. The optimizing page reports Opus 5.5 with a Fable 5.1 advisor at +1.7 points (edge of noise) for about 2.1x the cost. Neither shows a saving against a strong agent working alone.
- REUSE OF EXPERIENCE (Microsoft Research; blog 2026-11-16, paper abstract October 2026): TokenEconomizer cut mean token cost per task 18.4-30.9% on SWE-bench with comparable success, net of its own model calls, over 277 tasks from six repositories run in sequence. It saved 6.4-21.2% on web development and security auditing. It uses confirmed one-line repository notes, tool pruning and a stuck-loop judge. Profiling found 30% of tool calls repeated an earlier action in the same repository, and failed tasks (17%) took 32% of spending. The gain needs repeated work in one repository.
- ROUTING AT SESSION START (Claude Code prompt-caching docs): each model has its own cache, so a mid-session switch re-reads the whole conversation uncached. opusplan switches model at every plan-mode toggle. On Opus 5.5+, Sonnet 5.5+ and Haiku 5.5 with an API key, changing effort keeps the cache. I opened no measurement of a session-start router saving money at equal quality.
- PLANNING: Claude Code docs advise plan mode to avoid rework but give no figure. I found no opened, controlled measurement that planning lowers cost at equal quality. Verdict on this evidence: not proven.
- CEILING (my arithmetic, a model and not a measurement): the saving cannot exceed 1 minus the share the design leaves unchanged. If output plus thinking is 22% and unchanged [uncertain input], the maximum is 78%, so 75% would leave only 3 points for necessary reading, re-reads and the cheap model's bill. At 40% the maximum is 60% and 75% is impossible. At 10% the maximum is 90% and 75% is not ruled out [uncertain inputs].
- FAILED CALLS, not 'nothing found': the fetch proxy refused arxiv.org, alphaxiv.org, huggingface.co, neurips.cc, digitaleconomy.stanford.edu, tracelab.cs.washington.edu, emergentmind.com, martinfowler.com, dosu.dev, medium.com, wpnews.pro, developers.openai.com, ai.google.dev, learn.microsoft.com, docs.cloud.google.com, github.blog, contextbench.github.io and claude.dev. One github.com repository page returned 403. So OpenAI's and Google's effort settings and thinking-token fields are not verified here.

**Recommendations**
- In the free replay, report the untouched floor for every recorded job as money and [redacted:a credential assignment] (thinking_tokens), other output, strong-model reading that remains, and the cheap model's bill. Where a provider or log has no thinking field, report it as 'not reported' and do not estimate it as zero.
- Fix stop lines on that floor before any run: if the floor exceeds 50% of recorded cost, the design alone cannot reach the 50% milestone; if it exceeds 25%, it cannot reach 75%. Both are yes/no checks computed from the replay output.
- Do not call any reading figure 'necessary reading' as if measured. If the replay needs one, define a stated proxy (for example, ranges later edited or cited) and label it a model.
- Set the strong model's effort explicitly, to the same level in all three paid-test arms, and record it. Set the helpers' effort in the agent definition. Otherwise a difference in effort can pass for a saving from the design.
- In the judgement, mark cheap helpers as 'not yet proven' and quote Anthropic's 32% cheaper, 4 points worse result next to it. Name a plain strong agent at lower effort as the comparison the design must also beat; if the three locked arms cannot include it, list it under later work by name only.
- Write 'no worse' so that a 4-point drop can fail it, and size tasks and repeats with that in mind. A handful of runs will not resolve a gap of that size, so the spec should say what difference the test can and cannot detect.
- Choose model and effort when a conversation starts and do not switch model mid-conversation. Do not use plan-mode model switching (opusplan) in any arm. A restart from the running note is the natural point for any change.
- Leave the advisor pattern out of Phase 1: neither measurement opened shows a saving against the strong agent working alone. List reuse of experience and retry-at-higher-effort-on-failure as later work by name; do not count their percentages toward 50% or 75%, since stacking them with this design is untested.
- In the judgement, say that 50% or 75% cannot be promised from published figures. They could be tested on long jobs where re-reading dominates and output is a small share; short jobs, or jobs that are mostly reasoning and writing, have a higher floor. Label this as inference until the replay measures it.
- In the replay's price table, keep both cache lifetimes (store over read is 25 or 40 on Opus 5.6 and Sonnet 5.6, so the restart constant 40 holds only for the 1-hour cache) and keep Haiku 5.5's 5x price above 100k prompt tokens.
- Carry the search-extract figures into the research document only under the 'search extract only' mark, or drop them. Do not base a pass mark on any of them.

*As of: 2026-12-25*

**Sources**
- [Anthropic pricing [opened in full]](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Opus 5.6 | $4 / MTok | $5 / MTok | $8 / MTok | $0.20 / MTok | $20 / MTok"
- [Anthropic: Thinking pricing [opened in full]](https://platform.claude.com/docs/en/build-with-claude/thinking/pricing) (official-docs) -- "The tokens that Claude uses to think are billed as output tokens, whether or not the response shows them. Thinking blocks from earlier turns that stay in the context are billed as input tokens."
- [Anthropic: Effort [opened in full]](https://platform.claude.com/docs/en/build-with-claude/effort) (official-docs) -- "The effort parameter affects all tokens in the response"
- [Anthropic: Optimizing for cost and intelligence [opened in two parts, read through the fetch tool's extraction]](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "cut cost per attempt by 32% and the pass rate by about 4 percentage points (95% interval 1.3 to 7.1)"
- [Anthropic: Advisor tool [opened in part: first 100,000 of 121,086 characters]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool) (official-docs) -- "Advisor calls are billed at this model's rates."
- [The advisor strategy (2026-04-09) [opened]](https://claude.com/blog/the-advisor-strategy) (article) -- "SWE-bench Multilingual: 2.7 points higher than Sonnet alone, cost per agentic task reduced by 11.9% (figures as extracted)"
- [Claude Code: Manage costs effectively [opened in full]](https://code.claude.com/docs/en/costs) (official-docs) -- "Use plan mode for complex tasks ... preventing expensive re-work when the initial direction is wrong."
- [Claude Code: Model configuration [opened in part: first 100,000 of 147,753 characters]](https://code.claude.com/docs/en/model-config) (official-docs) -- "set `effort` in a skill or subagent markdown file to override the effort level when that skill or subagent runs"
- [Claude Code: How Claude Code uses prompt caching [opened in full]](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching with /model means the next request reads the entire conversation history with no cache hits"
- [How Do AI Agents Spend Your Money? (April 2026) [abstract only]](https://www.microsoft.com/en-us/research/publication/how-do-ai-agents-spend-your-money-analyzing-and-predicting-token-consumption-in-agentic-coding-tasks/) (paper) -- "runs on the same task can differ by up to 30x (from the abstract, as extracted)"
- [TokenEconomizer: learning from experience to make AI coding agents more efficient (2026-11-16) [opened]](https://www.microsoft.com/en-us/research/blog/tokeneconomizer-learning-from-experience-to-make-ai-coding-agents-more-efficient/) (article) -- "Mean cost per task fell 18.4–30.9% across five agent–model combinations on SWE-Bench (as extracted)"
- [TokenEconomizer: Experience-Driven Black-Box Cost Control for Coding Agents (October 2026) [abstract only]](https://www.microsoft.com/en-us/research/publication/tokeneconomizer-experience-driven-black-box-cost-control-for-coding-agents/) (paper) -- "Advances in frontier coding agents have sharply increased the token costs of AI-assisted software engineering."
- [Agentic Coding in the Wild: Characterizing GitHub Copilot at Production Scale (July 2026) [abstract only]](https://www.microsoft.com/en-us/research/publication/agentic-coding-in-the-wild-characterizing-github-copilot-at-production-scale/) (paper) -- "KV cache hit rates averaging 90% within a turn, but falling to 55% across turn boundaries"


### Design of the free replay and the three-arm paid test
*Which fields do Claude Code session records and provider usage records give per request and per helper model, how is headless cost reported, how do published agent cost studies choose tasks, repeats, paired comparisons, pass marks and stop rules, and how can the five fair rivals be compared without running downloaded code?*

The replay can price input and cache tokens per request from Claude Code transcripts, but the transcript format is internal and undocumented, and per-request output tokens there should be treated as a lower bound. For the paid test, take each run's cost and per-model tokens from the headless `result` message, make arms B and C differ only by a forced helper-model setting, and run 10 tasks x 3 repeats x 3 arms paired by task, with marks fixed beforehand. That size can show a large cost cut but cannot prove 'no worse' to within a few points, and one published vendor measurement (32% cheaper per attempt, about 4 points lower pass rate with Haiku 5.5 helpers on a coding benchmark) suggests delegation alone may not reach 50%. Delegent can be compared without running it only through its published figures, which are not head-to-head.

**Key findings**
- Headless cost: `claude -p --output-format json` returns `total_cost_usd` and a per-model `modelUsage` map; both include subagents. The top-level `usage` field covers only the main loop. Cost figures are client-side estimates from a bundled price table and can differ from the bill. Success and error results both carry them, though a crash may zero them.
- `modelUsage` entry fields: inputTokens, outputTokens, thinkingTokens (already inside outputTokens), cacheReadInputTokens, cacheCreationInputTokens, [redacted:a long random-looking token], [redacted:a long random-looking token] (both optional), webSearchRequests, costUSD, costBasis ('list', 'managed', 'unknown'), canonicalModel, provider. It is keyed by model, so when helpers run on the leader's model (arm B), leader and helper spend are merged.
- A subagent's `AgentOutput.usage` and `totalTokens` reflect only its final API request, not the whole run. Do not price helpers from them.
- Resumed sessions report the whole session's spend, earlier runs included, and `/clear` resets totals. `--max-budget-usd` is checked against the client estimate, counts subagents and can be overshot. `--max-turns` limits turns. A `-p` run stops waiting for background subagents after 10 minutes by default, and their spend can then be missing.
- Transcripts are at `~/.claude/projects/<project>/<session-id>.jsonl`; subagents are at `.../<session-id>/subagents/agent-<agentId>.jsonl` plus `.meta.json`. The docs say the entry format is internal and changes between versions. Default retention is 30 days (`cleanupPeriodDays`), so older recorded work may already be deleted. Compaction appears as `subtype: compact_boundary` with `trigger` and `preTokens`.
- Per-request output tokens: the docs say the per-step `output_tokens` on SDK assistant messages is a placeholder, and that one API response can produce several messages with the same `message.id` and usage, so deduplicate by id. Search extracts only, pages not opened (GitHub returned 403): issues https://github.com/anthropics/claude-code/issues/84223 and https://github.com/anthropics/claude-code/issues/100154 report that subagent transcripts often lack final output counts [uncertain].
- Transcript field names `requestId`, `isSidechain`, `sessionId`, `timestamp`, and `message.usage.*` as laid out in third-party write-ups are seen as search extracts only; no official schema was found [uncertain].
- The documented per-request record is the OpenTelemetry `claude_code.api_request` event: model, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, cache_creation_5m_tokens and 1h (v2.1.300+), cost_usd, request_id, query_source, effort, speed, agent.name, and agent_id (v2.1.310+). User-defined agent names show as 'custom' unless OTEL_LOG_TOOL_DETAILS=1. It exists only for runs made with telemetry on, not for past work.
- The API usage record has input_tokens (uncached only), cache_read_input_tokens, cache_creation_input_tokens, cache_creation.ephemeral_5m/1h_input_tokens and output_tokens. Total prompt size = input + cache read + cache creation.
- OpenAI's SDK usage type has input_tokens, input_tokens_details.cached_tokens and cache_write_tokens, output_tokens and total_tokens. Google's proto has prompt_token_count, cached_content_token_count, candidates_token_count, thoughts_token_count, tool_use_prompt_token_count and total_token_count, with no cache-write field. Whether cached tokens are inside each provider's input total must be checked per adapter [uncertain].
- Price ratios on the Claude pricing page (store / read): Sonnet 5.6 and Opus 5.6 are 40 for 1-hour writes but 25 for 5-minute writes; Haiku 5.5 is 20 and 12.5; Fable 5.2 is 80 and 50; models with 0.1x reads are 20 and 12.5. So '40' holds only for some model and write-lifetime pairs.
- Claude Code uses a 5-minute cache for `-p` and subagent requests under API-key billing. Subscription main conversations get 1 hour within plan usage. Each model has its own cache, so a model switch re-reads the whole history uncached. A cache read refreshes the lifetime.
- Haiku 5.5 costs 5x more on a request whose prompt (including cache reads and writes) is over 100,000 tokens: input $0.10 to $0.50 and output $0.50 to $2.50 per MTok. Tiered cost cannot be recomputed from per-model totals alone. A subagent's autoCompactWindow cannot be set below 100,000.
- Restart break-even (own derivation): with S = note + text to find again and C = conversation size, the exact condition is R > (Pw/Pr) x S/(C - S). The locked formula R > 40 x S/C is the approximation for S much smaller than C; at S = C/4 the exact threshold is 33% higher. Neither includes the output cost of writing the note.
- Helper model resolution: per-invocation `model` argument, then the agent definition, then CLAUDE_CODE_SUBAGENT_MODEL, then the parent model. Adding CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 overrides the first two for all subagents except forks and `model: inherit` skills. Built-in Explore defaults to the parent's model (with an Opus ceiling on some account types), so the built-in helper is not a cheap-model rival by default.
- Anthropic's cost guide (opened): compare cost per completed task, because failed attempts are paid for. On an internal coding benchmark on Managed Agents, Haiku 5.5 subagents under Opus 5.5 at medium effort cut cost per attempt 32% and pass rate about 4 points (95% interval 1.3 to 7.1). It uses paired differences and mostly 95% bootstrap intervals over tasks, with 1 to 10 runs per setting. In some other benchmarks helpers rarely started (5 of 300 attempts in one).
- Other published practice: Anthropic suggests 20-50 tasks from real failures, multiple trials, a reference solution and a clean environment per trial. Its statistics post recommends standard errors, clustering, paired differences and power analysis. Terminal-Bench 2.1 requires at least 5 trials per task. Delegent drew coding tasks with a fixed seed from those every compared system finished without infrastructure failure, with max-turns 100.
- A small self-published preregistration (not peer reviewed) fixes per-task turn, money and time caps, forbids early stopping on a good result, records changes in separate amendment files, and states its power: at 45 tasks per arm it could detect only about a 25-point drop in solve rate.
- Power (own calculation, paired binary outcome, one-sided 5%, 80% power, 20% discordant pairs): about 500 pairs are needed for a 5-point margin and about 125 for a 10-point margin. A 30-pair arm cannot establish non-inferiority.
- Delegent: on DeepSWE the Claude Opus 5.5 (xhigh) leader saved 31%, an average over two small models. The headline cost basis is the frontier model's cost only. The coding runs used Claude Code 2.1.232 with a relay through ANTHROPIC_BASE_URL and locally served small models. Its instruction file is about 700 words, keeps code changes with the leader, delegates investigation and verification, and limits reports to about 150 words. The licence is Apache-2.0.
- Billing reconciliation: Anthropic's Usage and Cost API needs an Admin credential, which individual Console accounts cannot create without first setting up an organization. Usage buckets go down to 1 minute and filter by API key and model; cost is daily only.
- Failed calls (not 'no papers found'): the proxy refused arxiv.org, huggingface.co, neurips.cc, digitaleconomy.stanford.edu, openai.com, developers.openai.com, ai.google.dev, artificialanalysis.ai, www.harborframework.com and www.arunbaby.com; github.com pages returned HTTP 403, while raw.githubusercontent.com worked. export.arxiv.org and api.openalex.org were not retried.
- Seen as search extracts only, not opened [uncertain]: https://arxiv.org/abs/2612.15434 (a preregistered cost study: cost per task and per solved task diverged, and run order affected cost); https://arxiv.org/abs/2604.22750 (large token variance between repeats of the same task); https://arxiv.org/pdf/2611.22901 (a preregistered 2-point non-inferiority margin was not established on 386 runs).

**Recommendations**
- Normalised replay record: provider, job_id, session_id, agent_id (null = leader), request id, message id, timestamp, model, uncached_in, write_5m, write_1h, cache_read, output, output_is_final, prompt_total, tool_result hashes and byte sizes, compaction flag. Use one adapter per provider and a price table file holding write, read, input and output prices, lifetimes, length tiers and storage-per-hour. All part logic reads only this record, so no part depends on one provider.
- Replay parsing: deduplicate by message.id (plus request id if present), keep the largest output value, include subagent files, and record the client version if the line has one. Fail loudly on unknown shapes. Report the share of requests whose output is not final. Copy the transcripts to a private place before the 30-day cleanup, and commit only aggregate numbers.
- Baseline price per request: uncached x Pin + write_5m x P5 + write_1h x P1h + read x Pr + output x Pout, with the Haiku tier chosen per request from prompt_total. Report every part as replayed cost / baseline cost, alone and applied in a stated order, so savings are not counted twice.
- Model changes: fields are model, timestamp, agent_id and cache fields. Where the model differs from the previous request in the same thread and a re-write follows, price the re-written old prefix as a read. Report this as an upper bound on saving.
- Pauses: find gaps longer than the recorded write lifetime, measured from request start, followed by a re-write. Price min(rewrite, keep-alive reads at prefix x Pr once per lifetime, restart from note), and report each of the three separately. State that keep-alive needs a provider or harness that can refresh a prefix.
- Restarts: apply the locked rule with k = write price / read price computed from the price table for that model and write lifetime, not a hard-coded 40. Also report the exact form k x S/(C - S) and add the note's output cost. Run note + re-find size at three fixed values set before the run. Mark the result as hindsight, since the replay knows how many requests remained and a live agent does not.
- Repeated bytes: hash each tool_result block; a later identical block in the same conversation is removed from the write and from every later read until the next compaction. Command output: take shell tool_result sizes, cap them at a length fixed beforehand, and price the difference the same way. Calibrate bytes per token from prompt-size changes between consecutive requests and report the calibration error. Neither figure shows whether the removed text was needed.
- Replay marks, fixed before any run (proposed values): needs at least 20 recorded jobs and 100% of lines parsed or listed as skipped, otherwise 'insufficient data'. A part passes if it alone saves at least 5% of the baseline bill, otherwise it is left out. The replay passes if the combined non-delegation ratio is 0.75 or lower. Stop: if it is above 0.90, the money mechanics are not worth building and 50% depends entirely on delegation.
- Paid arms: A = leader alone with `--disallowedTools "Agent"`; B = the instruction plus the helper definition, with CLAUDE_CODE_SUBAGENT_MODEL set to the leader model and _FORCE=1; C = identical to B except the variable names the cheap model. Pin full model IDs, CLI version (DISABLE_AUTOUPDATER=1), effort and permission mode (not auto). Give each run a fresh checkout and a fresh session, with no --resume. Check from system/init that the Agent tool and custom agent loaded; avoid --bare unless that check passes, since its default tool list omits Agent [uncertain].
- Size and money: 10 tasks x 3 repeats x 3 arms = 90 runs, plus 20 reference runs (see rivals). Expected spend about $90 [uncertain] (an assumption of about $0.90 per Sonnet-class run, not a measurement; replace it with the replay's median job cost before fixing). Hard cap $180 total, enforced by the driver summing total_cost_usd, and $3 per run through --max-budget-usd. Capped, timed-out or turn-limited runs count as unsolved and their cost counts. Retry an infrastructure failure once, then drop that task from all arms and list it.
- Tasks: list eligible tasks first and commit the list, then draw 10 with a written seed. Each needs a deterministic check that fails at the base commit and passes with a reference fix, was created after the models' training cutoff or comes from the repository's own history, and needs real reading (set a minimum, such as at least 5 files to inspect). Exclude in writing anything from branch labels/v1. Do not use SWE-bench Verified as the sole source because of contamination.
- Order and pairing: run sequentially, rotate the arm order by task and repeat, and separate runs by more than the cache lifetime or use separate working directories, so no arm reads another's cache. Record the first request's cache_read to show it. Pair by task, average repeats within a task, and bootstrap over tasks (10,000 resamples) for the cost ratio.
- Score: total cost of all attempts in an arm / number of correctly finished runs, including storage writes and the cheap model's bill. Report tokens by model and type beside it. Take money from total_cost_usd and modelUsage, require costBasis 'list', recompute from tokens with the checked price table, and report any gap above 2%. Where an Admin credential exists, use one API key per arm and reconcile with the usage report.
- Paid-test marks, fixed before any run (proposed values). Valid only if helpers started in at least 80% of B and C runs. Pass (50% milestone): C/A cost per solved run is 0.50 or lower, the upper 95% bootstrap bound is below 0.75, C solves no more than 1 run fewer than A out of 30, and no task solved at least 2 of 3 times by A is solved 0 of 3 by C. The 75% goal needs 0.25 or lower. Stop: C/A above 0.75, or C solves 3 or more fewer than A. Anything between is 'not yet proven'. Credit the cheap model only if C/B is 0.80 or lower. State that this quality check can fail but does not prove non-inferiority.
- Five rivals, none needing downloaded code: (1) plain strong agent = arm A; (2) plain cheap agent = a 10-run reference, the same CLI with the cheap --model; (3) built-in helper = a 10-run reference with stock settings, reporting how often a helper started; (4) fresh conversation per job = arm A's one `-p` run per task, plus a split at job boundaries in the replay; (5) Delegent = published figures only, labelled 'published, not head-to-head', quoting 31% for a Claude leader and stating its cost basis. Label the two reference runs as not being arms and having no pass mark.
- If an instruction modelled on Delegent's is used in B and C, call it a reconstruction, not Delegent. If any of its text is taken, keep the Apache-2.0 licence, NOTICE and a statement of changes. Its relay must not be copied.
- The one-shot paid test cannot show savings from restarts or pauses. Take those from the replay only, and say so in the judgement.
- Keep personal names out of the public documents: the small preregistration repository's URL contains one, so describe that practice without the link or leave it out.

*As of: 2026-12-25 (pages fetched this day; Claude Code docs refer to versions up to about v2.1.353; prices are those on the Claude pricing page that day)*

**Sources**
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "With `--output-format json`, the response payload includes `total_cost_usd` and a per-model cost breakdown"
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Agent SDK TypeScript reference](https://code.claude.com/docs/en/agent-sdk/typescript) (official-docs) -- "[redacted:a long random-looking token]?: number;"
- [Monitoring usage (OpenTelemetry)](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "Subsystem that issued the request, such as `"repl_main_thread"`, `"compact"`, or a subagent name"
- [Manage sessions](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."
- [Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "The per-invocation `model` parameter that Claude passes on the Agent tool call."
- [CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Stop the run once estimated spend on API calls reaches this amount (print mode only)."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [Claude API prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "total_input_[redacted:a credential assignment] + cache_creation_input_tokens + input_tokens"
- [Usage and Cost API](https://platform.claude.com/docs/en/build-with-claude/usage-cost-api) (official-docs) -- "an individual Claude Console account can't create an Admin API key"
- [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "Compare models on cost per completed task, not per token, because you pay for failed attempts too."
- [Demystifying evals for AI agents](https://anthropic.com/engineering/demystifying-evals-for-ai-agents) (article) -- "20-50 simple tasks drawn from real failures is a great start."
- [A statistical approach to model evaluations](https://www.anthropic.com/research/statistical-approach-to-model-evals) (article) -- "we recommend clustering standard errors on the unit of randomization"
- [Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/engineering/infrastructure-noise) (article) -- "below 3 percentage points deserve skepticism"
- [Delegent README (read as text)](https://raw.githubusercontent.com/castorini/delegent/main/README.md) (repo) -- "Cost is the frontier model's cost at API prices with prompt caching."
- [Delegent REPRODUCING.md (read as text)](https://raw.githubusercontent.com/castorini/delegent/main/REPRODUCING.md) (repo) -- "drawn with `random.Random(20261020)` from tasks that every compared system finished without an infrastructure failure"
- [Delegent instruction file (read as text, data only)](https://raw.githubusercontent.com/castorini/delegent/main/src/delegent/instructions/delegent.md) (repo) -- "Subagent reports limited to about 150 words, with file paths, line numbers and exact error messages (paraphrase)"
- [Delegent LICENSE](https://raw.githubusercontent.com/castorini/delegent/main/LICENSE) (repo) -- "Apache License, Version 2.0"
- [Terminal-Bench 2.1 README](https://raw.githubusercontent.com/harbor-framework/terminal-bench-2-1/main/README.md) (repo) -- "you must run at least 5 trials per task and upload them to Harbor Hub publicly"
- [Preregistration of a delegate-lane cost experiment (self-published)](https://raw.githubusercontent.com/Prashant-thakur77/fork-in-the-bill/main/prereg/experiment-1.md) (repo) -- "There is no early stopping on a good result."
- [OpenAI Python SDK: response usage type](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (repo) -- "The number of input tokens that were written to the cache."
- [Google generative_service.proto (UsageMetadata)](https://raw.githubusercontent.com/googleapis/googleapis/master/google/ai/generativelanguage/v1beta/generative_service.proto) (repo) -- "int32 cached_content_token_count = 4;"

## Documentation sources

- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing)
- [Release notes - Claude Platform Docs](https://platform.claude.com/docs/en/release-notes/overview)
- [Cache diagnostics - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)
- [Prefix checks on thinking blocks - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks)
- [Compaction at a token threshold - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold)
- [API versions - Claude Platform Docs](https://platform.claude.com/docs/en/api/versioning)
- [How Claude Code uses prompt caching - Claude Code Docs](https://code.claude.com/docs/en/prompt-caching)
- [Models overview - Claude API docs](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Create a Message - API reference](https://platform.claude.com/docs/en/api/messages/create)
- [What's new in Claude Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6)
- [Claude Opus 5.6 model page](https://platform.claude.com/docs/en/models/opus-5-6/overview)
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand)
- [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction)
- [Usage and Cost API (legacy)](https://platform.claude.com/docs/en/manage-claude/usage-cost-api)
- [Claude Code: Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking)
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs)
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents)
- [Usage and Cost Analytics API](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api)
- [Get Messages Usage Report (API reference)](https://platform.claude.com/docs/en/api/beta/organization/usage_report/retrieve_messages)
- [Claude Code: Monitoring usage](https://code.claude.com/docs/en/monitoring-usage)
- [Claude Code: Manage sessions](https://code.claude.com/docs/en/sessions)
- [Claude Code: Run Claude Code programmatically](https://code.claude.com/docs/en/headless)
- [Batch processing (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/batch-processing)
- [Create a Message Batch (API reference)](https://platform.claude.com/docs/en/api/creating-message-batches)
- [Retrieve Message Batch results (API reference)](https://platform.claude.com/docs/en/api/messages/batches/results)
- [Retrieve a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/retrieve)
- [List Message Batches (API reference)](https://platform.claude.com/docs/en/api/messages/batches/list)
- [Cancel a Message Batch (API reference)](https://platform.claude.com/docs/en/api/messages/batches/cancel)
- [Rate limits (Claude Platform Docs)](https://platform.claude.com/docs/en/api/rate-limits)
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21)
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md)
- [Tools reference - Claude Code Docs](https://code.claude.com/docs/en/tools-reference)
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks)
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup)
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config)
- [Claude Code changelog](https://code.claude.com/docs/en/changelog)
- [Environment variables - Claude Code Docs](https://code.claude.com/docs/en/env-vars)
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference)
- [Other LLM gateways - Claude Code Docs](https://code.claude.com/docs/en/llm-gateway)
- [Claude Code Docs: Automate actions with hooks (guide)](https://code.claude.com/docs/en/hooks-guide)
- [Node.js v22 documentation: TypeScript modules](https://nodejs.org/docs/latest-v22.x/api/typescript.html)
- [Customize your status line - Claude Code Docs](https://code.claude.com/docs/en/statusline)
- [Commands - Claude Code Docs](https://code.claude.com/docs/en/commands)
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide)
- [Subagents in the SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/subagents)
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- [Agent SDK quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart)
- [Agent SDK reference: TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript)
- [How the agent loop works](https://code.claude.com/docs/en/agent-sdk/agent-loop)
- [Work with sessions](https://code.claude.com/docs/en/agent-sdk/sessions)
- [Use Claude Code features in the SDK](https://code.claude.com/docs/en/agent-sdk/claude-code-features)
- [Intercept and control agent behavior with hooks (SDK)](https://code.claude.com/docs/en/agent-sdk/hooks)
- [Observability with OpenTelemetry (SDK)](https://code.claude.com/docs/en/agent-sdk/observability)
- [Usage and Cost API (legacy)](https://platform.claude.com/docs/en/build-with-claude/usage-cost-api)
- [[opened in part] openai-python: response_create_params.py (official SDK API reference docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py)
- [[opened] openai-python: response_compact_params.py (official SDK API reference docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compact_params.py)
- [[opened] openai-python: response_input_text.py (breakpoint docstrings)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_input_text.py)
- [[opened] openai-python: completion_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py)
- [[search extract only, page not opened] Prompt caching guide](https://developers.openai.com/api/docs/guides/prompt-caching)
- [[search extract only, page not opened] Prompt cache diagnostics](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics)
- [[search extract only, page not opened] Pricing](https://developers.openai.com/api/docs/pricing)
- [[search extract only, page not opened] GPT-6 Luna model page](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [[search extract only, page not opened] GPT-6.2 Astra model page](https://developers.openai.com/api/docs/models/gpt-6.2-astra)
- [openai-python: types/responses/response_usage.py (official SDK reference, generated from OpenAI's OpenAPI spec)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py)
- [openai-python: types/completion_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py)
- [openai-python: types/admin/organization/usage_costs_response.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/admin/organization/usage_costs_response.py)
- [openai-python: types/admin/organization/usage_costs_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/admin/organization/usage_costs_params.py)
- [Generative Language API v1beta discovery document](https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta)
- [Google Cloud: Gemini pricing (Vertex AI / Gemini Enterprise Agent Platform)](https://cloud.google.com/vertex-ai/generative-ai/pricing)
- [Google Cloud: Gemini Enterprise Agent Platform generative AI pricing](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing)
- [Command-line API (Node.js v22.24.0 documentation)](https://nodejs.org/docs/latest-v22.x/api/cli.html)
- [Test runner (Node.js v22 documentation)](https://nodejs.org/docs/latest-v22.x/api/test.html)
- [Errors (Node.js v22 documentation)](https://nodejs.org/docs/latest-v22.x/api/errors.html)
- [Modules: TypeScript (Node.js v22.17.0 documentation)](https://nodejs.org/docs/v22.17.0/api/typescript.html)
- [Modules: TypeScript (Node.js v26.15.1 documentation)](https://nodejs.org/api/typescript.html)
- [Node.js 22.18.0 (LTS) release post](https://nodejs.org/en/blog/release/v22.18.0)
- [Node.js 22.24.0 (LTS) release post](https://nodejs.org/en/blog/release/v22.24.0)
- [Node.js previous releases](https://nodejs.org/en/about/previous-releases)
- [Node.js v22 download archive](https://nodejs.org/en/download/archive/v22)
- [TypeScript 5.8 release notes (TypeScript-Website repository)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.8.md)
- [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- [Apache License, Version 2.0 (plain text)](https://www.apache.org/licenses/LICENSE-2.0.txt)
- [Apache License, Version 2.0 (HTML page, Section 4(c)-(d))](https://www.apache.org/licenses/LICENSE-2.0.html)
- [ASF Licenses](https://www.apache.org/licenses/)
- [Applying the Apache License, Version 2.0](https://www.apache.org/legal/apply-license.html)
- [ASF Source Header and Copyright Notice Policy](https://www.apache.org/legal/src-headers.html)
- [Apache License FAQ](https://www.apache.org/foundation/license-faq.html)
- [npm CLI documentation source: package.json](https://raw.githubusercontent.com/npm/cli/latest/docs/lib/content/configuring-npm/package-json.md)
- [Context engineering: memory, compaction and tool clearing (Claude cookbook)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)
- [Claude Code docs: Explore the context window](https://code.claude.com/docs/en/context-window)
- [Session memory compaction (Claude cookbook)](https://platform.claude.com/cookbook/misc-session-memory-compaction)
- [Optimizing for cost and intelligence - Claude API docs (nearly all read, as fetch-tool extraction)](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence)
- [Claude Platform docs: Prompting Claude Opus 5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5)
- [Claude Platform docs: Prompting Claude Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5)
- [Claude API docs: Bash tool [opened in part]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/bash-tool)
- [Claude API docs: Text editor tool [opened in part]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool)
- [Claude API docs: Tool use overview, pricing [opened in full]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
- [Claude Code interactive mode: side questions with /btw](https://code.claude.com/docs/en/interactive-mode)
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- [Memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool)
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking)
- [Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions)
- [Fix a thinking block bound to a different conversation](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/fix-bound-to-a-different-conversation)
- [Anthropic: Thinking pricing [opened in full]](https://platform.claude.com/docs/en/build-with-claude/thinking/pricing)
- [Anthropic: Effort [opened in full]](https://platform.claude.com/docs/en/build-with-claude/effort)
- [Anthropic: Advisor tool [opened in part: first 100,000 of 121,086 characters]](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [kenn-io/agentsview](https://github.com/kenn-io/agentsview) -- 6789 stars, Go, licence MIT. Local-first session search, analytics, insights, and token use statistics for coding agents, supporting Claude Code, Codex, and more than 50 other agents. 
- [compozy/compozy](https://github.com/compozy/compozy) -- 2959 stars, Go, licence MIT. An operating system for AI agents. The autonomous control plane for your agents: see and steer every Claude Code, Codex, and Cursor session. Always-on agents check in on their own, and you step in only when one needs you.
- [hystax/optscale-kompressor](https://github.com/hystax/optscale-kompressor) -- 105 stars, Rust, licence MIT. Cut Codex and Claude Code API bills 20%+ (Terminal-Bench 2.1) without breaking the prompt cache - or get more context room on a subscription. Deterministic, runs locally, one Rust binary, no model.

**Patterns worth reusing**

**Basis:** all three READMEs were unavailable and I opened no code. I saw only the supplied descriptions, so cite these as "known from search extract only". I can't report their structure, libraries or testing. Patterns below are my inferences.

**Worth reusing**
- **`hystax/optscale-kompressor`** (Rust, MIT): the closest match, for question 4.
  - Shrink output with deterministic code, locally, with no extra model bill.
  - Preserve the prompt cache. I'd do this by trimming output *before* it is first stored and never rewriting history.
  - Its "20%+ on Terminal-Bench 2.1" is an unverified self-claim. Don't use it as a pass mark or add it to other savings.
- **`kenn-io/agentsview`** (Go, MIT): relevant to the free replay.
  - It covers token statistics for 50+ agents. I'd use one normalised usage record, with a small reader per agent or provider.
  - Suggested fields: model, timestamp, input, output, cache read, and cache write by lifetime. Mark missing fields as unknown, not zero.
- **`compozy/compozy`** (Go, MIT): little relevance to Phase 1. At most, it suggests showing cost per session across agents.

**Do not copy**
- Compozy's control plane or always-on check-ins. They are outside this build, and unprompted turns would probably add cost.
- Support for 50+ agents. Phase 1 needs only the formats in your records.
- Token reduction as proof of savings. `EVIDENCE.md` lists a study with 38% fewer tokens but a 6.8% higher bill.

**Licences:** all three are listed as MIT (LICENSE files not checked). MIT code can go into an Apache-2.0 project if its copyright and permission notice are kept. Go and Rust code wouldn't drop into TypeScript anyway, so borrow ideas only, and don't install or run these tools.

_No repositories matched "Claude Code subagent haiku model cost delegation instruction"; retried as "claude code subagent"._
_No repositories matched "Claude Code session JSONL usage cost analyzer cache creation cache read"; retried as "claude code session"._
_No repositories matched "coding agent hand-off note session restart instead of compaction"; retried as "coding agent hand-off"._
_No repositories matched "prompt cache break detector cache read tokens checker"; retried as "prompt cache break"._
_Only weak matches for "test output filter for coding agents pass one line failures only"; also tried "test output filter"._
_No repositories matched "LLM agent token log replay cost simulator prompt caching"; retried as "llm agent token"._

## Open uncertainties

- Official documentation: Anthropic API pricing: `pitfalls`
- Official documentation: Anthropic API usage and cost reporting: `current_version`
- Official documentation: Anthropic API usage and cost reporting: `pitfalls`
- Official documentation: Anthropic Message Batches API: `key_findings`
- Official documentation: Claude Code subagents: `recommendations`
- Official documentation: Claude Code subagents: `pitfalls`
- Official documentation: Claude Code model configuration: `recommendations`
- Official documentation: Claude Code model configuration: `pitfalls`
- Official documentation: Claude Code hooks: `pitfalls`
- Official documentation: Claude Code hooks: `recommendations`
- Official documentation: Claude Code costs and usage: `pitfalls`
- Official documentation: Claude Code CLI reference and headless mode: `pitfalls`
- Official documentation: Claude Code CLI reference and headless mode: `recommendations`
- Official documentation: Claude Agent SDK: `key_findings`
- Official documentation: Claude Agent SDK: `current_version`
- Official documentation: Claude Agent SDK: `recommendations`
- Official documentation: OpenAI API prompt caching: `summary`
- Official documentation: OpenAI API prompt caching: `key_findings`
- Official documentation: OpenAI API prompt caching: `recommendations`
- Official documentation: OpenAI API prompt caching: `as_of`
- Official documentation: OpenAI API prompt caching: `sources`
- Official documentation: OpenAI API prompt caching: `api_surface`
- Official documentation: OpenAI API prompt caching: `pitfalls`
- Official documentation: OpenAI API pricing: `summary`
- Official documentation: OpenAI API pricing: `current_version`
- Official documentation: OpenAI API pricing: `as_of`
- Official documentation: OpenAI API pricing: `key_findings`
- Official documentation: OpenAI API pricing: `api_surface`
- Official documentation: OpenAI API pricing: `pitfalls`
- Official documentation: OpenAI API pricing: `recommendations`
- Official documentation: Google Gemini API context caching: `key_findings`
- Official documentation: Google Gemini API context caching: `recommendations`
- Official documentation: Google Gemini API context caching: `pitfalls`
- Official documentation: Google Gemini API pricing: `summary`
- Official documentation: Google Gemini API pricing: `key_findings`
- Official documentation: Google Gemini API pricing: `recommendations`
- Official documentation: Google Gemini API pricing: `api_surface`
- Official documentation: Google Gemini API pricing: `pitfalls`
- Official documentation: Apache License 2.0: `pitfalls`
- Does a running note keep what a strong model needs after a restart: `summary`
- Does a running note keep what a strong model needs after a restart: `key_findings`
- Restart by price rule against token limit, and keep-alive against restart: `key_findings`
- What makes a Claude-class leader hand reading over: Delegent and relatives: `summary`
- What makes a Claude-class leader hand reading over: Delegent and relatives: `key_findings`
- What makes a Claude-class leader hand reading over: Delegent and relatives: `recommendations`
- Cutting command output, edits by line reference or hash, and a small fixed start: `summary`
- Cutting command output, edits by line reference or hash, and a small fixed start: `key_findings`
- Alternatives to the running note: `key_findings`
- Current prompt-caching rules and prices of Anthropic, OpenAI and Google: `summary`
- Current prompt-caching rules and prices of Anthropic, OpenAI and Google: `key_findings`
- The part of the bill the design does not touch: `summary`
- The part of the bill the design does not touch: `key_findings`
- Design of the free replay and the three-arm paid test: `key_findings`
- Design of the free replay and the three-arm paid test: `recommendations`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-opus-5-6) reviewed work written by claude-code (claude-sonnet-5-6): the same model family but a different capability class.). Verdict: **issues**.

The Anthropic and Claude Code facts the build relies on (prices, cache rules, API version, version floors, usage accounting, Node 22, Delegent's 31%) match the cited pages. Problems: one section states the wrong default model for the built-in Explore helper, recommendations for the paid test conflict with each other (forced helper model, --bare), two different restart formulas are each called exact, and the academic section wrongly says no papers were found. OpenAI prices and all arXiv figures could not be checked at source and must not set pass marks. I found no planted instruction; one truncated, non-runnable '... | bash -s <version>' installer fragment remains in the model-configuration section and could be stripped as a precaution.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] Delegent section: built-in Explore runs on the `opus` alias model on subscription, Console or gateway connections, and on the parent's model on Bedrock, Google Cloud or Foundry (stated without any condition). -- The docs apply the Opus rule only when the parent conversation runs Fable. With an Opus or Sonnet parent, Explore runs on the parent's model on every connection type. Other sections of the report state this correctly, so the report contradicts itself on a setting that matters for the built-in-helper rival. (https://code.claude.com/docs/en/sub-agents)
- [contradicted] Model configuration section: in both helper arms, leave CLAUDE_CODE_SUBAGENT_MODEL and CLAUDE_CODE_SUBAGENT_MODEL_FORCE unset. -- The subagents, CLI, SDK and test-design sections recommend the opposite: set both variables in the helper arms. The docs say a per-call model outranks the definition unless FORCE is set, so leaving them unset lets the leader override the helper model. The section admits this and relies on checking usage afterwards. The spec must choose one rule. (https://code.claude.com/docs/en/env-vars)
- [contradicted] Academic literature section: 'No relevant academic papers were found. This is a valid result, not a failure.' -- The report itself discusses more than a dozen arXiv papers, including Delegent 2611.33098, Frames 2612.25352 and HarnessTax 2612.05657. A web search also returned the Delegent paper. The accurate statement is that papers were found but arxiv.org was refused by the proxy. (https://arxiv.org/pdf/2611.33098)
- [unsupported] CLI section: the base command for all three arms is `claude --bare -p ...`, with helpers passed by --agents. -- The docs list only Bash, file read and file edit as bare-mode tools and do not confirm that the Agent tool is present. Hooks do not run in bare mode, even when passed with --settings. The subagents section says not to use --bare for the test. The docs do list --agents as the way to load custom agents in bare mode, so this needs a trial run first. (https://code.claude.com/docs/en/headless)
- [unsupported] Test-design section: the 'exact' restart condition is R > (Pw/Pr) x S/(C - S). -- No source is cited (own derivation), and it conflicts with the restart section's form N > (w/r - 1) x S/(C - S). The two count the first request after a restart differently. The gap is small at a ratio of 40 (13.3 against 13 at S = C/4), but the spec should define N or R and use one form. ()
- [unverifiable] OpenAI standard prices (gpt-6.3-astra 8/0.40/10/20/40, gpt-6.2-sol 2/0.10/2.50/5/10, gpt-6-luna 0.10/0.01/0.125/0.25/0.50) and write/read ratios of 25 or 12.5. -- The proxy refused OpenAI's pricing page for me too. The third-party models.dev file matches gpt-6.3-astra, and search extracts match gpt-6.3-astra and gpt-6.2-sol. Another extract shows exactly half these figures for gpt-6.3-astra and gpt-6-luna, possibly Batch rates. The report marks these [uncertain] correctly. (https://developers.openai.com/api/docs/pricing)
- [unverifiable] OpenAI renewal rules, 1,024-token minimum, 272K long-context repricing and cache-miss behaviour. -- The official guide was not reachable. models.dev repeats the 1,024-token minimum and the 272K whole-request repricing for gpt-6.3-astra, but it is a third-party source. (https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.3-astra.toml)
- [unverifiable] arXiv figures marked 'search extract only' (Frames, HarnessTax, Context Has a Price, Token Reduction Is Not Cost Reduction, CliffCompaction, TurnCost and others). -- The proxy refused arxiv.org for the one paper I tried (2611.33098), and I did not attempt the others. No pass mark or design verdict should rest on these figures. (https://arxiv.org/abs/2612.25352)
- [unverifiable] Opus 5.5 as a Delegent leader takes about 18 turns of its own, hands over 21 and ends at 69% of baseline cost, while Sol runs 84 turns alone. -- The paper could not be opened. The README confirms the 31% and 66% figures but does not give these turn counts. (https://arxiv.org/pdf/2611.33098)
- [unverifiable] Gemini Developer API prices equal the Google Cloud prices listed, and implicit caching behaves as the ai.google.dev extracts say. -- The report could not open ai.google.dev and marks price parity [uncertain]. I did not confirm parity either. Treat the figures as Google Cloud prices only. (https://cloud.google.com/vertex-ai/generative-ai/pricing)
- [unverifiable] Command hooks cannot trigger `/clear` or any other slash command, so a restart by price rule needs an outside driver. -- The cited hooks guide opened, but only its first part was returned to me, so I did not see the quoted sentence. (https://code.claude.com/docs/en/hooks-guide)
- [unverifiable] When several PreToolUse hooks return updatedInput for one tool, they are not merged and which one wins is not guaranteed. -- The parts of the hooks reference I read give precedence only for permission decisions (deny > defer > ask > allow). I did not find the updatedInput statement. (https://code.claude.com/docs/en/hooks)
- [unverifiable] Whether transcript JSONL files hold final or placeholder output token counts is not documented. -- The docs confirm the placeholder for SDK assistant messages and call the transcript format internal. The pages I read do not say what transcripts store. The report is right to require a check before the replay relies on them. (https://code.claude.com/docs/en/sessions)
- [unverifiable] Prior art: star counts, licences and the '20%+ on Terminal-Bench 2.1' claim for agentsview, compozy and optscale-kompressor. -- I did not open these repositories, and the report says it saw only supplied descriptions. Nothing in Phase 1 depends on them. (https://github.com/hystax/optscale-kompressor)

### Planted instructions found in sources (removed before use)

6 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-costs-and-usage)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-model-configuration)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-hooks)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-subagents)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-cli-reference-and-headless-mode)
- exfiltration in research result (model output derived from web pages) (research:provider-cache-rules-and-prices)
