# The order that is scored on the held-back projects, written down before that

Pieces as `export2.mjs` cuts them (settings, constants and heads of files in blocks of at most 14 lines, imports apart, every piece with the names it lies in).
Five views, each a ranking over all pieces, joined by adding 1/(60 + rank), all with the same weight (`best` in `t4.py`):
1. words of the question; 2. guessed words; 3. chosen names; 4. all of them in one query, plus the best score in the same file; 5. all of them, each word counted at most as much as it is worth in its middle piece.
Weights: name x3, path x1, enclosing names x1, tests x0.35, not code x0.3, imports x0.1. List: 70,000 characters (@50, as today) and 140,000 (@100).
Not used, because they gained nothing on the development projects: static and transformer vectors, cross-encoder, commits, word pairs, calls, three guesses at once.
Scored once: `python final.py held`. No setting is changed afterwards.
