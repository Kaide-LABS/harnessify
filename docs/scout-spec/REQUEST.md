Write a spec that cuts the cost of a finished coding job by at least half against the same strong agent working alone, with results no worse. Honest intermediate target: 35 to 40 percent.

The owner's idea, which is the starting point:
- A cheap model (Claude Haiku 5.5, or any cheaper model of any provider) is ALWAYS the scout. It does the finding and reading.
- It writes what it finds into an index layer that works like a hash map: a key leads directly to a compact, checked entry. Entries stay and are used again by later turns, sessions and agents.
- The strong model (for example Claude Opus) picks what it needs from that layer by key. It does not carry whole files and searches along in its own conversation.
- Deterministic code does whatever it can do exactly, cheaply and fast: the existing Harnessify index (names, definitions, callers, exact line ranges, hashes) is the base, the scout fills the gap it has, above all plain-word questions about behaviour.
- It must work with any model and provider.
Two further savings belong to the same design, because the layer makes them possible:
- Short conversations: when a conversation grows large, start a fresh one that needs only a small note plus keys into the layer. Avoid storing a long conversation again after a change of model or a long pause.
- Whole easy jobs given to the cheaper model with a check, and the strong model only where it is needed.

Do not just accept this. Test each part against EVIDENCE.md and research, and say plainly where the evidence disagrees. The owner wants it to work: where a part looks weak, look hard for the version that works before giving it up.

The spec must answer:
1. THE LAYER. What is a key, and what is an entry? Compare content hashes, symbol ids, questions in a normal form, tasks. How does the strong model know which keys exist without a long list in its prompt? How is a plain-word question matched to an entry, given that a hash map finds only exact keys? What is stored: pointers with line ranges and hashes, or also the scout's words? How is an entry proved fresh when code changes, and dropped when not? Who may write, how is a wrong or planted entry caught? What is the time complexity of each operation?
2. THE SCOUT. When is it called, with what, what must it return, and in how many steps? How is its answer checked by plain code before the strong model sees it? What happens when it is wrong or finds nothing? How does the strong model come to use it INSTEAD of reading for itself? In an earlier pilot it read again.
3. CACHING. Prompt caching decides the cost. Show for each part what is stored once, stored again, and read again, and how the layer's results enter the strong model's conversation without making it store or carry more than they save. When does a call to the scout cost more than it saves? Give the break-even as a formula and as a rule that plain code can apply.
4. SHORT CONVERSATIONS. When to restart, what the note contains, what is lost, how a lost detail is found again, and how it is offered in agents that do not allow it.
5. EASY JOBS. How is a whole job judged easy, what checks it, when does it go up to the strong model, and what does a failed attempt cost?
6. THE NUMBER. One main objective: cost per correctly finished job against the plain strong agent. Work out on paper, by script, a bad, likely and good case for each part and all together, with nothing counted twice and the assumptions named. Say whether half is reachable, on which kind of work, and what must be true.
7. THE CHEAPEST PROOF. Free replays of recorded sessions first, then one small paid test per part, riskiest assumption first, each with a pass mark, a stop line, sample size, a price and a cap. Fair rivals: the plain strong agent; the plain cheap agent; the agent's own built-in helper on a cheap model; a person who simply starts a fresh conversation for each job.
8. EXACT BEHAVIOUR: commands, connection to Claude Code first, then other agents by their documented extension points, inputs, outputs, records, limits, failure cases, privacy of what is stored, secrets, and hostile repositories. What of the present search is kept, changed or removed. Small build phases, each with a measured pass mark, the first of them useful alone.

Research must cover, with sources: separate exploring agents and cheaper models as explorers; routing and escalation between models for coding; shared or lasting memory and notes for agents, and how they go stale; caches of answers and their false hits; prompt caching rules and prices of the main providers today; shortening of conversations and what it loses; what current agents already do by themselves (built-in explorers, compaction, memory), so that nothing is rebuilt; open projects with the same aim and their licences. This is a spec only.
