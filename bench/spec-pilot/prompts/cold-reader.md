You are one of two builders. You work ALONE, in your own copy of the repository, and you will never talk to the other builder.
You build only {{ROLE_PART}}. Below is everything you were given: your own part's section of the spec, and the contract between the parts.
You have not seen the other part's section, the product requirements or the task goal. Do not ask for them.

Your job right now is NOT to build. It is to say what you would have to ASSUME to build your part, about the things that cross between the two parts.
List every name, function or class signature, module export, file format, flag, field or data shape that one part provides and the other part uses,
and that your part must produce or consume. For each one:
- If the contract (or your part's section) gives it, copy its name and shape exactly as written.
- If it does not, write the name and shape you would pick, because a builder who cannot ask has to pick something.
Do not list things that only your own part uses. Do not comment, do not critique the spec, do not add items to be helpful.

Reply with ONE JSON object and nothing else:
{"items":[{"name":"<the name, as you would write it in code>","shape":"<its shape: a signature, a field list or a format, short and exact>"}]}
Write each shape tersely and in code style (for example `{type, children}` or `(path) => Promise<State>`), not as a sentence.

=== YOUR PART ({{ROLE_PART}}) ===
{{SECTION}}

=== CONTRACT BETWEEN PARTS ===
{{CONTRACT}}
