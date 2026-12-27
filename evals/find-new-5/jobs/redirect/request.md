On our test system no mail may reach a real customer. Please add an option `redirectAllTo` to the options of a transport (given as an object to `createTransport`). It holds one address, for example `'qa@example.com'`.

- With it, every message of this transport is delivered only to that address, whatever the message says in to, cc, bcc or in an envelope of its own. The sender of the envelope stays what it would have been.
- The To and Cc lines in the message stay as they were written, so that we can see them.
- The message gets a header `X-Original-Recipients` with the addresses that would have received it, in the order of the envelope, separated by a comma and a blank. If the message brings a header of this name itself, ours replaces it.
- A message can not switch this off or change it.
- If the option is set but is not exactly one valid address, sending fails with an error with the code `ECONFIG`, and nothing goes out.
- Without the option nothing changes.

Leave README, CHANGELOG and CLAUDE.md alone, I write those myself. There is a test for the main case already; when you are done, this has to pass:

    node --import tsx --test test/mailer/redirect-all-to-test.ts test/mailer/mail-test.ts
