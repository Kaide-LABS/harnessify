# Adapt layer: one shape for all signals

Annex 2 of `docs/RECOMMENDER_DESIGN.md`. Design only; nothing here is built. Every person, project and value in the examples is invented.

## 1. The idea

Every signal, whatever its source, is written as one **signal record**: a fixed outer envelope that Adapt understands, around a body that only the source and its readers need to understand.

- The **envelope** answers the questions that are the same for every signal: who is it about, where did it come from, who wrote the words, when, how sure, how private, what may be done with it, and what was it made from.
- The **body** is free. It can be structured fields, free text, or both.

Records are appended to a local log and never edited. Everything else in Adapt (the profile, the proposals, the measurements) is worked out from that log and can be thrown away and worked out again. That one property gives cheap correction, real deletion and painless format changes.

## 2. The envelope

```jsonc
{
  "v": 1,                          // version of this envelope
  "id": "sig_01JG2M8Q7T4X9W",      // unique, sortable by time
  "kind": "prompt.submitted",      // dotted name; an open list (section 4)
  "schema": "prompt.submitted@1",  // which body layout; the number rises when the body changes

  "at": "2026-12-24T09:14:02Z",    // when it happened
  "span": null,                    // or {"from": ..., "to": ...} for a count over a period
  "recorded_at": "2026-12-24T09:14:02Z",

  "subject": {                     // who and what it is about
    "person": "p_7f3a",            // a random local id, never a name or an e-mail address
    "project": "proj_c41d",        // a random local id; the path is kept in a separate local table
    "session": "s_2290",           // optional
    "host": "claude-code"
  },

  "source": {
    "adapter": "claude-code.hooks",   // which plug-in wrote this record
    "adapter_version": "0.1.0",
    "origin": "UserPromptSubmit",     // the adapter's own name for where it got it
    "ref": "prompt_id:9b1e"           // a pointer back to the raw thing, if it still exists; never the raw thing
  },

  "basis": "stated",               // stated | observed | inferred
  "author": "person",              // who wrote the content: person | host | agent | automation | third_party | adapt
  "confidence": 1.0,               // 0 to 1. For "observed": how reliable the measurement is. For "inferred": the guess

  "body": { },                     // structured fields, laid out as "schema" says
  "text": null,                    // optional free text, already through the local filter
  "redactions": 0,                 // how many spans the filter removed from "text"

  "sensitivity": "medium",         // low | medium | high
  "consent": {
    "grant": "g_0003",             // which opt-in this record was collected under
    "may_leave": "model_provider"  // never | model_provider | aggregate
  },
  "expires_at": "2027-03-24T00:00:00Z",  // after this the record is deleted; counts made from it may be kept

  "derived_from": [],              // ids of the records this one was computed from
  "exposure": []                   // ids of the Adapt changes that were active when this happened
}
```

Why each of the unusual fields is there:

| Field | The failure it prevents |
|---|---|
| `basis` | Mixing what the person said with what a model guessed. The profile keeps the three apart all the way through. |
| `author` | Text from a web page, a colleague or the agent being read as the person's view. It is set by the adapter from **where** the text came from, never by reading the text. Only `person` records can be evidence about the person. |
| `consent.may_leave` | A later feature sending out something that was collected under a narrower promise. The promise travels with the record. |
| `derived_from` | Deletion that leaves copies behind. Remove a record and everything listing it is recomputed or removed. |
| `exposure` | The system proving itself right. Behaviour that happened while a change was active is marked, so it cannot count as independent evidence for that change. |
| `source.ref` | Copying raw material into Adapt's store. The record holds a pointer; the transcript stays where the host put it. |
| `expires_at` | Keeping things for ever by default. |

Rules that plain code enforces on every record before it is stored:

1. `text` has passed the local filter (secrets, e-mail addresses, phone numbers, tokens, paths outside the project, hidden characters). If more than half was removed, the text is dropped and only the body is kept.
2. `author` is not `person` unless the adapter's manifest says that this origin is typed by the person.
3. An `inferred` record lists at least one record in `derived_from`, and none of those is itself `inferred`.
4. `sensitivity` is at least the minimum the adapter's manifest declares for that kind.
5. A record over 8 KB is refused. Adapt is not a second transcript store.

## 3. Five very different signals in this shape

### 3.1 A stated fact about identity (structured, typed into a form)

Mara, an invented data analyst, answers a set-up question.

```json
{
  "v": 1, "id": "sig_01JG2M0000A", "kind": "identity.role", "schema": "identity.role@1",
  "at": "2026-12-21T08:02:11Z", "span": null, "recorded_at": "2026-12-21T08:02:11Z",
  "subject": {"person": "p_7f3a", "host": "adapt"},
  "source": {"adapter": "adapt.setup", "adapter_version": "0.1.0", "origin": "question:role", "ref": null},
  "basis": "stated", "author": "person", "confidence": 1.0,
  "body": {"fields": ["data analysis", "coding"], "years_coding": "1-3"},
  "text": "Data analyst. I write Python scripts for reports, not a trained programmer.",
  "redactions": 0, "sensitivity": "medium",
  "consent": {"grant": "g_0001", "may_leave": "model_provider"},
  "expires_at": "2027-12-21T00:00:00Z", "derived_from": [], "exposure": []
}
```

### 3.2 Free text from a host (a prompt, with something pasted in it)

```json
{
  "v": 1, "id": "sig_01JG2M8Q7T4X9W", "kind": "prompt.submitted", "schema": "prompt.submitted@1",
  "at": "2026-12-24T09:14:02Z", "span": null, "recorded_at": "2026-12-24T09:14:02Z",
  "subject": {"person": "p_7f3a", "project": "proj_c41d", "session": "s_2290", "host": "claude-code"},
  "source": {"adapter": "claude-code.hooks", "adapter_version": "0.1.0", "origin": "UserPromptSubmit", "ref": "prompt_id:9b1e"},
  "basis": "stated", "author": "person", "confidence": 1.0,
  "body": {"chars": 212, "position_in_session": 4, "follows_agent_turn": true,
           "pasted_spans": 1, "pasted_chars": 96, "permission_mode": "default"},
  "text": "No, shorter. Just the function, no explanation and no comments. [pasted text removed: 96 characters]",
  "redactions": 0, "sensitivity": "high",
  "consent": {"grant": "g_0002", "may_leave": "model_provider"},
  "expires_at": "2027-03-24T00:00:00Z", "derived_from": [], "exposure": ["chg_0007"]
}
```

Two things to notice. The pasted part is cut out by the adapter, because someone else may have written it; if the person has opted in to keeping pasted text, it goes into a second record with `author: third_party`. And `exposure` says that change `chg_0007` was active in this session, which matters when this prompt is later counted.

### 3.3 A structured outcome from git (no text at all)

```json
{
  "v": 1, "id": "sig_01JG2N31KD2", "kind": "outcome.edit_reverted", "schema": "outcome.edit_reverted@1",
  "at": "2026-12-24T09:31:40Z", "span": null, "recorded_at": "2026-12-24T09:31:41Z",
  "subject": {"person": "p_7f3a", "project": "proj_c41d", "session": "s_2290", "host": "git"},
  "source": {"adapter": "git.local", "adapter_version": "0.1.0", "origin": "worktree-compare", "ref": "blob:5d0c..e1"},
  "basis": "observed", "author": "host", "confidence": 0.8,
  "body": {"files": 1, "lines_agent_wrote": 41, "lines_surviving": 3, "minutes_after_edit": 6, "path_bucket": "src/*.py"},
  "text": null, "redactions": 0, "sensitivity": "low",
  "consent": {"grant": "g_0002", "may_leave": "aggregate"},
  "expires_at": "2027-06-24T00:00:00Z", "derived_from": [], "exposure": ["chg_0007"]
}
```

Confidence is 0.8 and not 1.0 because the comparison cannot always tell a deliberate rewrite from a revert.

### 3.4 A non-coding signal, with text written by someone else (education)

Tomas, an invented student, gets feedback from a teacher in a learning web app. The host is the app's own server.

```json
{
  "v": 1, "id": "sig_01JG3A77PQ0", "kind": "feedback.rubric", "schema": "feedback.rubric@1",
  "at": "2026-12-18T15:02:00Z", "span": null, "recorded_at": "2026-12-18T15:02:03Z",
  "subject": {"person": "p_19be", "project": "proj_course_hist2", "host": "learnapp"},
  "source": {"adapter": "learnapp.gradebook", "adapter_version": "0.3.0", "origin": "rubric_saved", "ref": "submission:8841"},
  "basis": "observed", "author": "third_party", "confidence": 1.0,
  "body": {"criteria": [{"id": "uses_sources", "level": 2, "of": 4}, {"id": "structure", "level": 4, "of": 4}]},
  "text": null, "redactions": 0, "sensitivity": "high",
  "consent": {"grant": "g_0101", "may_leave": "never"},
  "expires_at": "2027-07-31T00:00:00Z", "derived_from": [], "exposure": []
}
```

The teacher's written comment is not stored: `author` is `third_party`, so the adapter keeps the rubric levels and drops the words. `may_leave: never` keeps a record of a student's performance on the app's own server. Nothing in the envelope had to change for a field that is not coding.

### 3.5 A guess made by the cheap model

```json
{
  "v": 1, "id": "sig_01JG2P90ZZ4", "kind": "interpretation.preference", "schema": "interpretation.preference@1",
  "at": "2026-12-24T18:00:07Z", "span": {"from": "2026-12-21T00:00:00Z", "to": "2026-12-24T18:00:00Z"},
  "recorded_at": "2026-12-24T18:00:07Z",
  "subject": {"person": "p_7f3a", "project": "proj_c41d", "host": "adapt"},
  "source": {"adapter": "adapt.interpreter", "adapter_version": "0.1.0", "origin": "prompt:prefs-v3 model:claude-haiku-5-5", "ref": null},
  "basis": "inferred", "author": "adapt", "confidence": 0.6,
  "body": {"attribute": "style.code_comments", "value": "none", "scope": "project",
           "supporting": 4, "against": 0, "sessions_seen": 9},
  "text": "Asked for no comments in generated code in 4 of 9 sessions.",
  "redactions": 0, "sensitivity": "medium",
  "consent": {"grant": "g_0002", "may_leave": "never"},
  "expires_at": "2027-03-24T00:00:00Z",
  "derived_from": ["sig_01JG2M8Q7T4X9W", "sig_01JG2K11AA1", "sig_01JG2H5TR22", "sig_01JG2D8MM03"],
  "exposure": []
}
```

Code checks this record before storing it: all four records in `derived_from` exist, all have `author: person`, none is `inferred`, and none carries an exposure to a change that sets this same attribute. If a check fails the record is thrown away. The model's word is never enough on its own.

### A sixth, in one line: absence

Absence uses the same shape with `basis: observed`, a `span`, and a body such as `{"capability": "plan_mode", "sessions": 30, "uses": 0}`. Its `derived_from` is empty, because a count of nothing has no members; it carries the query that produced it in `source.origin`.

## 4. Kinds: an open list with a small core

`kind` is a dotted name. Anyone may add one. Adapt itself only relies on a short core set, and treats everything else as extra evidence that the interpreter may read:

| Core prefix | Meaning | Who can emit it |
|---|---|---|
| `identity.*` | who the person says they are | set-up, profile edits |
| `statement.*` | something said outright to Adapt or the host | adapters with a person-typed origin |
| `prompt.*` | what was asked of the host | host adapters |
| `action.*` | something the person or agent did (tool call, command, switch) | host adapters |
| `outcome.*` | how a piece of work ended | host adapters, git, CI |
| `context.*` | state of the project or environment | scanners |
| `absence.*` | something that did not happen in a period | Adapt's own rules |
| `interpretation.*` | a guess | Adapt's interpreter only |
| `adapt.*` | proposals, answers, changes applied and undone, trial results | Adapt only |
| `note.freeform` | anything else, as text | any adapter |

`note.freeform` is the answer to "in any form". A source that has no structure at all (a pasted job description, a voice note turned to text) is stored as text with its envelope. The cheap model reads it later. It still has an author, a consent scope and an expiry.

A kind outside the core cannot, on its own, trigger a change above the lowest risk level. It can add weight to a claim that core kinds already support. This keeps the list open without letting a new, untested source steer the software.

## 5. How a new source plugs in

A source is an **adapter**: a small program plus a manifest. No change to Adapt is needed.

```jsonc
// adapter manifest (one file)
{
  "adapter": "calendar.google",
  "version": "0.1.0",
  "emits": [
    {
      "kind": "context.busy_block",
      "schema": "context.busy_block@1",
      "body_schema": { "type": "object", "properties": { "minutes": {"type": "integer"}, "kind": {"enum": ["meeting", "deadline"]} } },
      "basis": "observed",
      "author": "host",
      "person_typed": false,
      "min_sensitivity": "high",
      "default_ttl_days": 14,
      "default_may_leave": "never"
    }
  ],
  "collects": "Start, end and type of calendar entries. Never titles, attendees or notes.",
  "used_for": ["timing of proposals"],
  "needs": ["calendar read access"]
}
```

1. The adapter writes records as lines of JSON into Adapt's inbox (a folder, or standard input of `adapt ingest`). It can be written in any language. It needs no library.
2. Adapt validates each record against the envelope and the manifest's `body_schema`, forces `author`, `basis` and the sensitivity floor from the manifest, runs the local filter on `text`, and stores it. A record that claims more than its manifest allows is refused.
3. Before the first record is accepted, the person sees the manifest's `collects` and `used_for` lines and opts in to that source. That opt-in is the `grant` on its records. Removing the grant deletes them.
4. `used_for` is a required field on purpose. A source that cannot name a decision it could change is not admitted. This is where "any and every signal" meets "simple first": the door is open to any source, and each source has to say why it is coming in.

A host adapter has a second, separate half: an **applier**, which knows how to apply and undo each kind of change in that host. Reading and writing are kept apart so that a source can be read without Adapt being able to change anything there.

## 6. Reading old data after the format changes

Three rules.

1. **Records are never rewritten.** A record written as envelope `v: 1` with body `prompt.submitted@1` stays that way on disk.
2. **Readers upgrade on the way in.** For each step (`v1` to `v2`, `prompt.submitted@1` to `@2`) there is one small pure function that turns the old shape into the new one. A reader chains them. A new field that old data cannot supply gets an explicit "unknown" value, never a made-up one. These functions are kept for as long as any record of the old version can exist, which `expires_at` bounds.
3. **Unknown things are kept, not dropped.** A reader that meets a kind, a field or a version it does not know stores it untouched and ignores it. An older Adapt can therefore share a log with a newer adapter.

Because the profile and everything else derived are rebuilt from the log, a format change never needs a data migration of derived data: change the reader, replay the log, compare the new profile with the old, and show the person any claim that changed.

Additive changes (a new optional field, a new kind) need no version change. A version rises only when the meaning of an existing field changes. Changing the meaning of `basis`, `author` or `consent` is not allowed in any version: those three carry the promises made to the person.

## 7. Where it is stored

One append-only SQLite file per person, in the place where that person's data already lives:

- for a tool on the person's computer: in their home folder, readable only by them;
- for a web app: on that app's own server, beside the account.

The store has a hard size limit (a guess: 50 MB) and enforces `expires_at` daily. KStack's `src/memory/global/` already shows the needed habits in tested code: owner-only file permissions, real purging with vacuum and write-ahead-log truncation, redaction before write, refusal of instruction-like text. They should be copied, not reinvented.
