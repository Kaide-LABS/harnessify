# A second look without a parser: which of the 7,906 places have no word before the name that defines (fun, val, class, a type ...)?   python3 -I plain-look.py raw/once /tmp/once
import sys, json, re, glob, os, collections
C = {}; n = 0; odd = []
for f in sorted(glob.glob(sys.argv[1] + '/*.jsonl')):
    p = os.path.basename(f)[:-6]
    for l in open(f):
        w, q, k = json.loads(l); n += 1; t = C.setdefault((p, q), open(f'{sys.argv[2]}/{p}/{q}', encoding='utf8', errors='replace').read().split('\n'))[k - 1]; W = re.escape(w); e = q.rsplit('.', 1)[-1]
        if re.search(rf'\b(fun|def|val|var|let|const|class|interface|object|trait|enum|struct|record|union|type|typealias|typedef|func|function|fn|mod|module|macro_rules!|protocol|actor|static|define|associatedtype|@interface|namespace|given)\b[^=;]*?[`$@&*. (<]*{W}\b', t) and not re.search(rf'\b(extends|implements|throws|friend|extension)\b[^{{]*\b{W}\b', t): continue
        if e == 'py' and re.match(rf'{W}\s*[:=]', t): continue
        if e in ('java', 'cs', 'c', 'h', 'cc', 'cpp') and re.match(rf'\s*[\w<>\[\],.?:&* ~@()"]+[\s*&]{W}\s*[\[({{;=]', t) and not re.search(rf'\b(extends|implements|throws|friend|return|new|assert)\s[^{{]*{W}', t): continue
        odd.append((p, w, f'{q}:{k}', t.strip()[:100]))
print(n, 'places,', len(odd), 'with no such word'); [print('  ', *o, sep=' | ') for o in odd]
