# Open Architecture Questions -- Phase 11

## Antigravity stream-JSON print invocation is incompatible with the specified argv shape

Phase 11's required non-TTY smoke test (PHASE_11_SPEC.md §8 AC-A5) falsified the exact §4.1 invocation. The installed `agy` binary is `1.1.27`.

All commands below received this piped NDJSON stdin:

```json
{"event":"user","message":{"content":"Reply only with OK."}}
```

1. Required §4.1 shape:

   ```text
   agy --print --input-format stream-json --output-format stream-json --disable-slash-commands --dangerously-skip-permissions --effort low --print-timeout 1000ms
   ```

   stdout: empty

   stderr:

   ```text
   Error: --print took "--input-format" as its prompt, so the intended prompt was left as an argument and ignored.
   Attach the prompt to the flag (--print='your prompt') and move --input-format elsewhere on the command line.
   ```

   exit code: `2`

2. FM-P20b fallback 1 (`--print ""`): stdout empty; stderr was the same as command 1; exit code `2`.

3. FM-P20b fallback 2 (`--print -`): stdout empty; stderr:

   ```text
   Error: --input-format stream-json reads prompts from stdin, so a prompt given on the command line would be ignored
   ```

   exit code: `2`.

4. FM-P20b fallback 3 (`--prompt`): stdout empty; stderr:

   ```text
   Error: --prompt took "--input-format" as its prompt, so the intended prompt was left as an argument and ignored.
   Attach the prompt to the flag (--prompt='your prompt') and move --input-format elsewhere on the command line.
   ```

   exit code: `2`.

PHASE_11_SPEC.md FM-P20b requires halting after these fallbacks fail. The existing `--print=` workaround is not the §4.1 contract and must not be shipped without an architecture/spec decision.
