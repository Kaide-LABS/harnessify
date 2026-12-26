"""The requests as the tested agent reads them, by place in the draw. Written from the commit message and the fault; names and wordings that the hidden tests need are given, the way to the solution is not."""
HEAD = "This folder is a TypeScript project that runs directly on Node 22. A test file is run with: node --no-warnings --test <file>\n\nPlease repair the following fault.\n\n"
TAIL = "\n\nWhat already works must go on working. Work until the repair is finished; nobody is there to answer questions."
R = {
('harnessify', 0): """`adapt check-skills` (src/adapt) must never show a secret from the files it looks at, neither on the screen, nor in its record, nor in an error. Secrets of known makers (GitHub, AWS, Anthropic, Stripe, npm and the others in src/adapt/text.ts) and signed tokens (eyJ...) are found by their form and masked. But when such a secret stands directly behind a letter, a digit or an underscore, it is not recognised and is printed in full. Example: a connector in .claude.json whose name is the letter n followed directly by an AWS key id (nAKIA...).

Expected: such a secret is found and masked also when other word characters stand directly before it. Ordinary text must not be taken for a secret because of this: words that merely end in "sk-", such as "task-" or "disk-" with a long name behind it, are not keys.""",
('harnessify', 1): """The answer to "what calls NAME" (src/callers.ts) says something false in languages where a call can be written without brackets, such as Ruby. When at least one certain call was found, the places where the name stands without brackets are listed as "also used without a call", although they can be calls.

Example: a.rb defines render(x), b.rb calls render(1), c.rb has `render 2`. Today the place in c.rb is said to be used without a call.

Expected: when certain calls were found and there are places without brackets that can be calls in that language, the first line of the answer says so in this form:
calls of render: 1 found, shown; without brackets in 1 other place (in Ruby these can be CALLS; ...), not shown: c.rb:2
where "..." is the same further remark that the answer already gives about such places when no certain call was found. Where the places can not be calls, the present sentence stays.

Also, the answer gets too long when a name stands everywhere: where the answer has no certain call and lists places without brackets by group (for example "without brackets in tests: ..., and 195 more" for 200 places), it should name at most 3 places in each group instead of 5, so that it says "and 197 more". Other lists keep their 5.""",
('harnessify', 2): """The code index makes several mistakes about where definitions end and what a call is (src/callers.ts, src/chunker.ts, src/lexer.ts):

1. Ruby: a method ends too early when a line with a closing brace of a hash or of a block ({ |x| ... }) stands at the indentation of the method's body. In Ruby only `end` ends a method.
2. Ruby: a method ends in the wrong place when it holds a here-document whose text begins at the left margin, in particular when the first line of the text begins with an interpolation such as #{x}. All lines of the text, the first one too, are inside the string.
3. Ruby: `@target_fn = nil` is counted as a call of target_fn, as if it were a decorator. In Ruby it is a variable of the object.
4. Java: a generic method in an interface, such as `<T> Box<T> target_fn(Class<T> x, Box<T> y);`, is counted as a call. It is a declaration, and the answer to "what calls target_fn" should list it with "looks like a declaration", as it does for other prototypes.
5. A name that is a keyword in some language and too common a word to be in the index, such as `with` (here a Rust function): the answer to "what calls with" says that no calls were found and only adds a remark. It should not say that calls are missing; its line should begin: calls of with: not known, because "with" is also a keyword""",
('harnessify', 3): """The writing limit (src/limit) counts how much code a task has added itself; code that came in with a merge is not counted. Three faults, all in how git is read (src/limit/tree.ts):

1. When merge.conflictStyle is set to diff3 or zdiff3, in the person's own git settings or in the project, own code that stands beside a merge conflict is taken for code that was brought in and is not counted. The size must be the same whatever merge.conflictStyle says.
2. When both sides of a merge had added to the same file and the file holds a zero byte late in its text (behind the first 8,000 bytes, so git treats it as text), the check stops with an error. It should go on and count as for any other file; own code added later counts as usual.
3. When the person's git writes its log in another encoding (i18n.logOutputEncoding, for example UTF-16), own commits that were already pushed are no longer recognised as the task's own. They must stay the task's.""",
('harnessify', 4): """The answer to "what calls NAME" (src/callers.ts) may say "none found ... defines NAME, and in all files of this folder the name stands nowhere else" only when that is certain. For a name with a "$" inside, such as target$fn in JavaScript, it is not certain: a "$" inside a name also ends a word (as in the string "$a$b"), so other places of the name can be missed.

Example: a folder with only a.js, which holds `function target$fn(x) { return x; }`. The question "what calls target$fn()?" is answered with "none found" and that sentence.

Expected: for a name with a "$" between other characters, that certain statement is never made; the answer is the careful one the program already gives where the only place is not known to be the definition ("no certain call"). A name that only begins or ends with "$" is not concerned.""",
('harnessify', 5): """The measuring of a change (src/limit/tree.ts) refuses a change that is too large to be held in memory, with the error "... too large to measure". But only the bytes of the text are added up. A text of very many very short lines needs far more memory than its bytes, so such a change passes the limit and the program runs for very long or out of memory.

Example: a commit that adds the same text, 2.4 million lines of one character each, under three file names. It must be refused quickly, with the same error as other changes that are too large.

Expected: the amount that is added up also takes the number of lines into account. The limit for ordinary texts stays about where it is (200,000,000), and files that are no text still do not count as text.""",
('kstack', 3): """The worktrees of the parts of a build are made at the same time on purpose. While git checks that a branch is not checked out twice, it reads the files of the other worktrees, and one that another `git worktree add` has not finished writing makes it fail with, for example:
fatal: failed to read .git/worktrees/p1-a/commondir: No error
The part is then reported as not created, although the other creation is done milliseconds later (src/verify/worktree.ts, createPartWorktree).

Expected: when `git worktree add` fails with exactly this kind of error, the same command is tried again after a short wait, up to 4 more times. The failed attempt may have made the branch already; the next try must not fail because of that. Any other failure is reported at once, as before. A race that never ends is reported after the last try, with git's own message in the reason. The creations stay concurrent.

For the tests, please offer these names in src/verify/worktree.ts: the exported constant ADD_RACE_RETRIES (the number of further tries), the exported type AddWorktree = (repoDir: string, branch: string, path: string, baseSha: string) => Promise<{ readonly exitCode: number | null; readonly stderr: string }>, and an optional `runAdd?: AddWorktree` in the second argument of createPartWorktree (beside `serialize`) that takes the place of the real `git worktree add`.""",
('kstack', 6): """The ledger of a build (build-turns.json) is written through a temporary file and a rename (src/dispatch/turn-ledger.ts). On Windows a rename onto a file that another process holds open (an indexer, an antivirus scan, a reader) is refused. The present code tries 5 times with 50 ms between; a process that holds the file a little longer makes the ledger write, and with it the build turn, fail.

Expected: a refused rename (EPERM, EBUSY, EACCES) is retried with waits that grow from short to at most half a second, for about 10 seconds in all, and only then fails with the error of the rename; the old file is then intact and no temporary file is left. It waits no longer than needed. Any other error is thrown at once. As before, there are retries on Windows only.

For the tests, please export from that file: `renameWithRetry(from, to, deps?)`, `writeDurably(path, content, deps?)` and the constant `RENAME_BUDGET_MS` (the sum of all waits before giving up, in ms). `deps` has the optional fields `rename(from, to): Promise<void>`, `sleep(ms): Promise<void>` and `retry: boolean` (whether a refused rename is retried at all; by default only on Windows). All waiting goes through `sleep`.""",
('kstack', 11): """When a run is cancelled (Stop) while KStack is making a commit, the git process can be killed in the middle of it and leaves .git/index.lock behind, which blocks git in that repository. For commits of KStack's own files (commitPaths) this is solved: inside runWithWholeCommits (src/util/exec.ts) a commit that has begun is finished although the run is cancelled meanwhile. The two other commits KStack makes itself in src/verify/git.ts, stageAllAndCommit (a turn's leftover work) and commitEmpty, are still cut off.

Expected: inside runWithWholeCommits all three are finished once begun, and git is free afterwards. Outside of it a cancel stops them, as before. In a run that is already cancelled, none of them is begun; the call is rejected and HEAD stays where it is.""",
('kstack', 12): """KStack can run for long as a server. When the folder it was started in has been deleted meanwhile, it can no longer start any tool, not even git in a project folder that exists: looking for the program (src/util/program-path.ts) fails because the current folder can not be read.

Expected: tools still start when the folder KStack was started in is gone. The protection against programs planted in a project stays as it is.""",
('kstack', 14): """The reader of model replies (extractJsonObject in src/osa/intake.ts) refuses a reply with a good JSON answer when a quoted diff or the printed output of a test run stands in a fenced block of its own beside it. Pieces such as `"version": "1.0.0",` in the diff, or a single `}` in the test output, are taken for a broken second answer.

Expected: a good answer with such a block before or behind it is read. Examples of such blocks: one tagged `diff` with the lines `-  "version": "1.0.0",` and `+  "version": "1.1.0",`; one without a tag with TAP output (`not ok 1 - x`, `  ---`, `  expected: 1`, `  }`).

The care of the reader must not get weaker: a reply where the block may hold the real answer is still refused. So a block counts as quoted output only when it is closed, really is a diff (tagged so, and every line looks like one) or really is test output, holds no opening brace `{` at all, names none of the keys of the answer (at any depth) and, for test output, holds no quoted key.""",
('kstack', 16): """A build finished its phase and committed the work, and was then stopped as D1_RUN_ERRORED, because the text `work_done` in the agent's hand-over record was longer than the 4000 characters the schema allows (parseHandoffRecord in src/domain/relay.ts). The text is only the agent's own account; its length is no reason to fail the turn.

Expected, only for a draft (`{ draft: true }`): a `work_done` that is too long is cut to at most 3800 characters (this leaves room for a note that is added later), and entries of `next_steps` and `open_questions` that are too long are cut to at most 500. The start of the text is kept, and a cut text ends with this marker, which counts towards the length: ` [OSA: truncated, the agent wrote 6000 characters]` (with the original length). A text exactly at the limit is not touched. Empty, missing or non-string values are still refused, and so is a stored record (not a draft) that is too long.

Please export the limit from that file as the constant DRAFT_WORK_DONE_MAX.""",
}
