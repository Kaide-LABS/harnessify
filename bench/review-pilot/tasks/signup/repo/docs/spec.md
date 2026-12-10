# Phase 1: sign-up validation

Module `src/validate.js` exports `validateSignup(form)`, where `form` is `{ username, email, password }`.
It returns `{ ok, errors }`; each error is `{ field, code }`.

## Acceptance criteria

1. `username` must be 3 to 20 characters long (code `length`).
2. `username` may only contain lowercase letters a-z, digits and underscore (code `charset`). When a username is both too short or long and has bad characters, report `length` only.
3. `email` must have exactly one `@`, a non-empty part before it, and a part after it that contains a `.` with text on both sides of the last dot (code `format`).
4. `password` must be at least 8 characters long (code `short`) and must not be equal to the username (code `same_as_username`). When both apply, report `short` only.
5. A field that is missing or not a string has the code `required`, and no other code for that field.
6. A valid form returns `{ ok: true, errors: [] }`.
7. One call reports the problem of every invalid field, one error per invalid field, in the order username, email, password. `ok` is false whenever `errors` is not empty.
