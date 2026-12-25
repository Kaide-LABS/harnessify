# The smallest fix for findings 1 and 2, tried on a copy, never on the branch.   python3 trial-fix.py <copy of the project>
import sys
def sub(f, a, b):
    p = f'{sys.argv[1]}/src/{f}'; s = open(p).read(); assert s.count(a) == 1, (f, a, s.count(a)); open(p, 'w').write(s.replace(a, b))
sub('words.ts', '  if (unseen.length === 0) {\n    const others', '  {\n    const others')
sub('words.ts', '''.flatMap((t) => [...linesWith(t, spellings).keys()])[0];
    if (line !== undefined) places.push({ path, line });''', '''.map((t) => [...linesWith(t, spellings).keys()]).find((l) => l.length > 0);
    if (line !== undefined) for (const l of line) places.push({ path, line: l });''')
sub('callers.ts', 'the name was seen in one place only, but this was not looked at', '${c.mentions.length > 0 ? "" : "the name was seen in one place only, but "}this was not looked at')
