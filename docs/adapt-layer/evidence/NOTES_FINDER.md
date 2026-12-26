# Notes: the finder, measured and read 2026-12-26

By Claude Opus 5.6, beside KStack run `089f0429`. Throwaway scripts, not kept. Addresses of pages are in the run's report.

## Measured here

| What | How | Result |
|---|---|---|
| **Weekly share from a program** | Claude Code 2.1.356, Linux, subscription: `claude -p "/usage" --output-format stream-json --verbose --safe-mode --no-session-persistence` in an empty folder | one message with `usage_report.rate_limits.limits[]`: rows `session`, `weekly_all`, `weekly_scoped` (with `scope`), `percent` as a whole number, `resets_at`, `severity`, `is_active`. 0 turns, cost 0, 6 seconds. One call, one account; the values are not written down. The run could not confirm this and cites a report that the field is empty from 2.1.341 on; here it was not |
| **`claude plugin eval` exists here** | `--help` only, no run | options as in the vendor's page; it says itself that its walls are "not a guarantee" |
| **MCP registry, 25 December (a holiday)** | `/v0.1/servers?updated_since=2026-12-25T00:00:00Z`, 67 pages of 100 | 6,683 rows; 4,823 versions published that day, of 2,790 names; the largest namespace 741 rows; 1,954 with a package, 3,280 with a remote address, 1,391 without a repository |
| **New names among them** | 50 names by lot (of 1,554 in the first part of the alphabet), all versions asked | 26 first published that day. Carried over to 2,790 names: about 1,450; the sample is small and leaves out the end of the alphabet |
| **GitHub, repositories created 18 to 24 December** | search interface, by topic; topics overlap | `claude-code` 7,336 (with 20 stars or more 77); `agent-skills` 4,700 (50); `mcp-server` 3,262 (31); `claude-skills` 1,674 |
| **Plug-in catalogues** | the two `marketplace.json` | official 316 entries, 260 with a full commit; community 2,272, 2,265 with one; the vendor calls the second deprecated |
| **Size of a skill** | `SKILL.md` in two collections of one vendor | 20 files, median 9,390 bytes; 256 files, median 8,889, nine in ten under 15,900 |
| **Scanners side by side** | audit page of the largest directory, its first entries | the most installed skill: "Safe", "0 alerts" and "Critical" from three scanners |

## Looked up in the paper itself (a search in the full text, not a reading)

- arXiv 2604.04323: 38.4 against 35.4 (strong model), 19.8 against 21.8, 19.7 against 20.5 with found skills only; skills used in 16% of the runs of the first.
- arXiv 2608.10319: -1.88 to +3.27; one of eight comparisons with p = .031; 442,096 against 597,120 tokens.
- arXiv 2606.08106: 13 to 21 changes accepted a run, 72 to 100% false by its audit; small models, one author.

All other figures from papers and terms are from the run's report, with its marks.

## Calculated

- **The rule of 38.3:** exact, by going through all sequences of at most 12 pairs: helped at 5-0 or 8-1; ended at the second loss or when no mark can be reached. Worst case for a useless thing: 1/32 + 5/512 = 21/512 = 4.1%. Compared with "net +4 of at most 8": similar chances for a clear gain (42 against 49%), but there the false share grows with the noise.
- **Runs a find:** 0.5 × 2 + 0.5 × 2 × 6.7 = 7.7; 6.7 = 0.5 × 5.9 + 0.3 × 7.1 + 0.2 × 8.1.
- **Share of false "helped here":** 0.8 × 0.026 / (0.8 × 0.026 + 0.2 × 0.423) = 20%; with calm jobs 0.8 × 0.002 / (…) = 2%.
- **Phase 9 by chance:** two people, five and five each, every "yes" with one half: 3 or more ahead in sum and behind for nobody in 12.7%.
- **The owner's day:** skim 4,000 × (250 in, 15 out); read 150 × (12,000, 500); second reader 25 × (15,000, 1,000); changed 30 × (6,000, 300), of them 10 to the second reader: 0.13 + 0.22 + 1.00 + 0.42 = 1.77 dollars.

## Not checked

`claude plugin eval` with two folders and a start hook; its walls; the meter on other systems, plans and versions; Codex; the second checker on foreign packs; hosting prices; what the vendor allows a handed-out program.
