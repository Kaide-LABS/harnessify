# Notes: sources, terms and trials, 2026-12-26

By Claude Opus 5.6, for section 35.1 and 35.2 of [SPEC_FINDER.md](../SPEC_FINDER.md). Everything was read or asked on this day, without any sign-in, key or account. *Tried* means one or a few single requests. *Second hand* means a report by others, not the source itself. No legal advice.

## Source by source

| Source | Terms and limits, as read | Tried |
|---|---|---|
| **GitHub** | [Acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies): use of the interface is not "scraping"; scraped pages only for open research and archives. [Limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api): 5,000 requests an hour, search 30 a minute. Lists of who starred are restricted ([30 June 2026](https://github.blog/changelog/2026-06-30-upcoming-access-restrictions-to-public-api-endpoints-and-ui-views/)); in their place a history by day and a count ([4 September 2026](https://github.blog/changelog/2026-09-04-new-api-endpoint-provides-privacy-safe-star-history-data)). [Events](https://docs.github.com/en/rest/activity/events): at most 300, 30 days, up to 6 hours late | the count answered without a sign-in, the list with 401 |
| GitHub Trending | no interface found; a page, so the rule on scraping holds | no |
| [GH Archive](https://www.gharchive.org/) | free files by the hour; by [BigQuery](https://cloud.google.com/bigquery/pricing) 1 TiB a month free, then 6.25 dollars a TiB | 22 December 2026: 15 h 6.3 MB with 131 star events, 20 h 4.3 MB, 3 h and 9 h missing. 17 December 2024, 15 h: 141 MB |
| OSS Insight, Trendshift | the first ended on 4 December 2026 and is an archive; no interface found for the second | pages only |
| **Hacker News** | [official interface](https://github.com/HackerNews/API): "currently no rate limit"; search by [Algolia](https://hn.algolia.com/api). The website itself forbids robots, so only the interfaces | both answered |
| **Bluesky** | [Terms](https://bsky.social/about/support/tos) of 14 August 2025: no clause found on automated reading; `robots.txt` allows all. [Developer guidelines](https://docs.bsky.app/docs/support/developer-guidelines): honour deletions, no spam. [Jetstream](https://bsky.network/docs/jetstream): public, no sign-in, deletions come along | search on `api.bsky.app` answered; on `public.api.bsky.app` 403. The stream was not opened |
| **Mastodon** | [300 requests in 5 minutes](https://docs.joinmastodon.org/api/rate-limits/); each server has its own rules; mastodon.social shows topic pages, not live feeds, and bars named robots that collect for AI training | topic page answered |
| **dev.to** | `robots.txt`: search yes, AI input yes; [terms](https://dev.to/terms): "personal, non-commercial transitory viewing" | interface answered |
| **Discourse forums** | software with public feeds; each forum has its own terms. [meta.discourse.org](https://meta.discourse.org/tos): "You may not automate access to the forum" | two forums answered |
| **V2EX** | public interface; `robots.txt` open | answered |
| **YouTube** | channel feeds without a key. [Data interface](https://developers.google.com/youtube/v3/determine_quota_cost): 100 searches a day, 10,000 units. [Policies](https://developers.google.com/youtube/terms/developer-policies): refresh or delete within 30 days, no measures made from the data, no scraping | one channel feed answered |
| **Stack Exchange** | [10,000 a day](https://api.stackexchange.com/docs/throttle) with a key. The terms page answered 403; that AI use needs written consent is *second hand* | interface answered |
| **Lobsters** | topic feeds public; [`robots.txt`](https://lobste.rs/robots.txt) lets in search engines only and says "ai-input=no" | feed answered |
| **Product Hunt** | [Interface](https://api.producthunt.com/v2/docs): "must not be used for commercial purposes" without asking hello@producthunt.com; 6,250 points in 15 minutes; needs a key | no |
| **X** | [Prices](https://docs.x.com/x-api/getting-started/pricing): a post 0.005 dollars, a person 0.010, a recent count 0.005 a question; at most 3 million posts a month. [Policy](https://docs.x.com/developer-terms/policy): remove within 24 hours what was removed there; passing posts on is restricted | no |
| **Threads** | [Search by word](https://developers.facebook.com/docs/threads/keyword-search): 2,200 a day, after Meta approves the app | no |
| **Reddit** | [Data terms](https://redditinc.com/policies/data-api-terms) (revised 20 July 2026), [developer terms](https://redditinc.com/policies/developer-terms) (24 March 2026), [user agreement](https://redditinc.com/policies/user-agreement) (15 December 2026): scraping "without Reddit's prior written consent is prohibited"; business use by a separate agreement; `robots.txt` forbids all. *Second hand* ([ppc.land](https://ppc.land/reddit-to-halt-public-data-api-access-in-march-2027-as-14-000-apps-register/)): no new access since 31 October 2026, feeds ended 13 November, unregistered programs out from 12 January 2027, public access ends in March 2027. Reddit's own help pages answered 403. A price of about 12,000 dollars a month stands only in a blog that names no source; not used | `robots.txt` only |
| TikTok, LinkedIn, Instagram, Facebook | terms forbid automated collection; TikTok's research interface is for non-commercial science (from the KStack run) | no |
| Web search | [Brave](https://api-dashboard.search.brave.com/documentation/pricing): 5 dollars for 1,000, 5 dollars a month free, results may not be stored. [Exa](https://exa.ai/pricing): from 4 for 1,000, 10 free a month. [Tavily](https://docs.tavily.com/documentation/api-credits): 1,000 a month free, then 0.008 each. [Google](https://developers.google.com/custom-search/v1/overview): closed to new customers, ends 1 January 2027 | no |
| MCP registry, npm, PyPI, deps.dev | public interfaces; registry data CC0 (from the KStack run) | registry: [NOTES_FINDER.md](NOTES_FINDER.md) |

## Agent Reach

[github.com/Panniantong/Agent-Reach](https://github.com/Panniantong/Agent-Reach), version 1.6.3 of 22 December 2026, commit `af15a76`, MIT, 123,757 stars. The code and guides were **read, not installed, not run**.

- **Channels:** 14. Without a sign-in: GitHub, V2EX, YouTube (through `yt-dlp`, not the official interface), Bilibili, web pages (through Jina Reader) and web search (through Exa). Public search of Reddit and X is a web search limited to that site.
- **With the person's own sign-in:** Reddit, X, Facebook, Instagram, Xiaohongshu, a job site; LinkedIn and Xueqiu in part.
- **Sign-ins:** it copies the cookies of one site from the connected browser into its own folder, never a password. It reads only and stops at a captcha: "Do not switch accounts or backends". Its guide advises a second account.
- **The browser of its own** is first of all CloakBrowser, whose read-me says "Stealth Chromium that passes every bot detection test" and whose program has a [closed licence](https://github.com/CloakHQ/CloakBrowser/blob/main/BINARY-LICENSE.md). Chrome is used only if that can not be fetched.
- **Paid cloud:** [agent-reach.ai](https://agent-reach.ai/guide): 0.002 dollars for a web page or search, social places priced apart, more than 60 sources. Its [terms](https://agent-reach.ai/terms) name no agreement with the platforms.
- The package of the same name on PyPI is not theirs, by their own warning.

## The daily sum by set

From guessed sizes and list prices (dollars a million in / out: Haiku 5.5 0.10 / 0.50, Sonnet 5.6 2 / 10). Only the results are certain to follow from the inputs; the inputs are guesses.

| Set | Dollars a day | What is added |
|---|---|---|
| small | 0.42 + 0.20 + 0.46 + 0.22 + 1.00 = **2.30** | looking again, listening, skimming, reading, second reader |
| middle | **3.10** | 2,000 more posts, 30 web searches, counts on X for 100 names |
| full | **10.39** | 15,000 posts, 1,000 posts of X, 200 searches, twice the readings, 40 second readings; Reddit's contract is not in it |

## Not checked

Any source behind a sign-in or key; how much of the talk each place really holds; whether 3,000 posts a day name a tool; the terms of single blogs and forums; whether Meta or Product Hunt would say yes.
