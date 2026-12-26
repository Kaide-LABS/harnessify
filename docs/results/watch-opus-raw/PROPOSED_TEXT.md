# Proposed instruction for Haiku's choice of lines (not tested with paid calls)

It would replace the points between the JSON form and the line about data in `ASK_PICKS`. Both examples are invented.

```
First settle what the question is about: which part of the program, and how many things it asks. Several pieces may show the same mechanism in different parts of the program; choose the part the question means. Example: for "how often is a failed invoice mail sent again?" pick the retry of the mail job, not the general retry helper of the queue.
Then find a piece for each thing asked:
- the place that decides or does it;
- the number, default or setting behind it, if the question asks how many, how long, how often or what happens by itself. Example: for "how long does a guest pass last?" pick the check that refuses an old pass and also the line GUEST_PASS_HOURS = 12;
- what happens otherwise: the refusal, the exception, the other case, if asked.
Look through all pieces to the last one; the right one often stands late.
A pick is the whole block that does it: the function, or the condition with all it contains. A single line only for a constant or a default.
Leave out: general helpers, declarations of an interface, code that only passes a value on, the same mechanism in another part. If you can not say which thing asked a pick answers, drop it. Most questions need two to four picks, never more than 8. At most 120 lines each, inside one piece. The most important first.
"anchor" is a name copied exactly from inside the picked lines. If no piece answers: {"picks": [], "none": true}
```
