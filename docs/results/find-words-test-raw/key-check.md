# Key check, done before the first run

Every fourth question was answered by hand with ordinary tools before its key was read. **No key was changed**: no range has wrong lines. Differences, none a plain error:

| question | difference between the hand answer and the key |
|---|---|
| ntfy-n04 | same two places; the hand answer also held the store function that removes old entries |
| kanboard-n01 | the key also asks for the place that refuses a locked account at login; the hand answer had the locking function instead |
| kanboard-n05 | same three places; the key's ranges are narrower |
| atuin-n03 | the key also asks for the place where syncing stops on the mismatch |
| atuin-d02 | none |
| livebook-n04 | the key also asks for the start-up setting that can replace the sign-in way; the hand answer had the place that builds the address, which the key does not ask for |
| medplum-n02 | same places; the key splits them into four ranges, one of them the reading of the rules |
| medplum-d01 | none |
| fineract-n03 | the key also asks for the filter that reads the header and for the place where two equal requests collide; the hand answer had the part of the service that looks the key up |
| fineract-d02 | none |

The hand answers reached the main place of all ten. Where the key asks for more, the extra place is defensible but a matter of judgement.

## Seen before the first run
Neither version indexes Elixir source (`.ex`). All 17 required ranges of the six livebook questions lie in such files, so neither version can find them: at most 86 of the 103 places (83.5%) can be found. The questions stay in, and the marks are counted on all 40 as fixed.
