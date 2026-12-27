# How large is Opus's fixed start in Claude Code? (measured 2026-12-27)

Claude Code 2.1.356, headless, model Opus 5.6, an almost empty git project, the prompt "Reply with the single word OK.", one run each. Tokens of the first request (written to + read from the prompt cache):

| start | tokens |
|---|---:|
| as it comes on that machine (its connected servers and personal settings included) | 23,134 |
| project settings only, no connected servers | 19,307 |
| the same, Claude Code's own instructions kept, tools limited to Read, Grep, Edit, Bash (`--tools`) | 7,785 |
| own short instructions (about 60 words), all tools | 16,555 |
| own short instructions, the 4 tools | 5,082 |
| own short instructions, 6 tools (Glob and Write too) | 5,600 |

Written cold at $8 per million tokens (one-hour cache): 19,307 = 15.4 c; 7,785 = 6.2 c; 5,082 = 4.1 c. So most of the start is tool descriptions, not instructions. Dropping unused tools alone keeps Claude Code's own guidance on tools and safety and saves about 9 c of about 40 to 50 c per small job.

## The same through ordinary settings, so also in the normal chat

A project `.claude/settings.json` with `permissions.deny` naming whole tools takes their descriptions out of the request:

| settings | tokens |
|---|---:|
| none | 19,303 |
| deny `Workflow` only | 17,240 |
| deny 13 rarely used ones (Cron*, EnterWorktree, ExitWorktree, Monitor, NotebookEdit, PushNotification, RemoteTrigger, ReportFindings, ScheduleWakeup, SendMessage, Workflow) | 14,434 |
| deny all but Read, Edit, Write, Bash, WebFetch | 7,098 |

Limits: one run each, headless only (the interactive chat was not measured and may carry more tools); whole jobs were not measured; what real work misses without these tools is not known. In that version there was no Grep or Glob tool in the list, so searching goes through Bash. Claude Code already leaves some tools out until they are searched for (ToolSearch). A long chat pays the start once at the write price and then at the much lower read price in every request.
