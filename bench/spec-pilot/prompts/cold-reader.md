You are one of two builders. You work ALONE, in your own copy of the repository, and you will never talk to the other builder.
You build only {{ROLE_PART}}. Below is everything you were given: your own part's section of the spec, and the contract between the parts.
You have not seen the other part's section, the product requirements or the task goal. Do not ask for them.

Your job right now is NOT to build. It is to say what you would have to ASSUME to build your part, about the things that cross between the two parts.
An item is something that one part PROVIDES and the other part CALLS, READS or WRITES: a function or class signature, an error that crosses, a file format,
a flag, a field or a data shape. For each one:
- If the contract (or your part's section) gives it, copy its name and shape exactly as written. Do not reword it, do not add behaviour notes to it.
- If it does not, write the name and shape you would pick, because a builder who cannot ask has to pick something. This matters most: when the contract
  names a function or a file but does not say what it takes or returns, or what the data in it looks like, you must still write that out in full
  (parameters, the return type, the fields of every record). Never leave a shape vague or skip it.
- Write every function return type as it is called: `Promise<T>` when the caller must await it, plain `T` when it returns directly.
- A function that reads or writes a file (or any outside input that can be broken) can fail. How that failure crosses to the caller (which error is
  thrown, or which value comes back) is its own item, named after the error or after the function. Write it as the contract gives it, or as you would pick it.
- One item per function, class, error, file format or data shape that crosses. Do not split one data shape into one item per field or per variant.
Do not list:
- things that only your own part uses (your internals, the syntax of your input, how you format your output, empty-input handling);
- how files are loaded or exported (CommonJS or ESM, `module.exports`, `require` paths): assume the repository's existing style;
- things that are not names, shapes or formats (no advice, no critique of the spec, no items added to be helpful).
List at most 12 items.

Reply with ONE JSON object and nothing else:
{"items":[{"name":"<the name, as you would write it in code>","shape":"<its shape: a signature, a field list or a format, short and exact>"}]}
Write each shape tersely and in code style (for example `{type, children}` or `(path) => Promise<State>`), not as a sentence. A shape is the type or field list only.

=== YOUR PART ({{ROLE_PART}}) ===
{{SECTION}}

=== CONTRACT BETWEEN PARTS ===
{{CONTRACT}}
