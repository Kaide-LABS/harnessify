# The joining steps of SEARCH_ANSWERS.md, done word for word on a trial merge with feat/writing-limit-3-4.   python3 join-limit.py <merged work tree>
import sys, re
d = sys.argv[1]; p = d + '/README.md'; s = open(p).read()
s = re.sub(r'<<<<<<< HEAD\n## The retrieval core\n=======\n(.*?)\n## The retrieval core \(branch[^\n]*\n>>>>>>> [^\n]*\n', r'\1\n## The retrieval core\n', s, flags=re.S); assert '<<<<' not in s; open(p, 'w').write(s)
p = d + '/src/limit/tree.ts'; s = open(p).read()
for a in (r'const within = [^\n]*\n\n', r'const programs = new Map<string, string>\(\);\n/\*\* Where git is\..*?\n}\n\n', r'/\*\* The longest one call of git may take\.[^\n]*\nexport const GIT_TIME = [^\n]*\n'): s, n = re.subn(a, '', s, flags=re.S); assert n == 1, a
s = s.replace('import { MAX_TEXT_BYTES', 'import { GIT_TIME, program, within } from "../git.ts";\nimport { MAX_TEXT_BYTES', 1).replace('/** One side of a changed file.', 'export { GIT_TIME };\n\n/** One side of a changed file.', 1)
body = s.split('/** One side of', 1)[1]
def used(m): return 'import { ' + ', '.join(x for x in m[1].split(', ') if re.search(r'(?<![.\w])' + x + r'\b', body)) + ' } from "node:' + m[2] + '"'
s = re.sub(r'import \{ ([^}]*) \} from "node:(fs|path)"', used, s); open(p, 'w').write(s); print([l for l in s.split('\n') if l.startswith(('import', 'export {'))])
p = d + '/src/limit/measure.test.ts'; s = open(p).read(); a = '/^(node:|\\.\\/)/'; assert s.count(a) == 1; open(p, 'w').write(s.replace(a, '/^(node:|\\.\\/|\\.\\.\\/git\\.ts$)/'))
