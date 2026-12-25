import re
p='README.md'; t=open(p,newline='').read()
a,rest=t.split('<<<<<<< HEAD\n',1); main,rest=rest.split('=======\n',1); ours,rest=rest.split('>>>>>>> f4c1b46\n',1)
i=ours.index('## The retrieval core'); t=a+ours[:i]+main+rest
assert '<<<<' not in t and '>>>>' not in t; open(p,'w',newline='').write(t)
p='src/limit/tree.ts'; t=open(p,newline='').read()
def cut(s,e):
    global t
    i=t.index(s); j=t.index(e,i); t=t[:i]+t[j:]
cut('const within = ','/** The nearest folder from here upwards')
cut('const programs = new Map','/** An error with its reason as the cause')
t=t.replace('import { MAX_TEXT_BYTES','import { GIT_TIME, program, within } from "../git.ts";\nimport { MAX_TEXT_BYTES',1)
t=t.replace('/** An error with its reason as the cause','export { GIT_TIME };\n/** An error with its reason as the cause',1)
m=re.search(r'import \{([^}]*)\} from "node:path";',t); body=t[m.end():]
keep=[n.strip() for n in m[1].split(',') if re.search(r'\b'+n.strip()+r'\b(?=[.(,;)\s])',re.sub(r'//.*','',body))]
print(m[1],'->',keep)
t=t[:m.start()]+'import { '+', '.join(keep)+' } from "node:path";'+t[m.end():]
open(p,'w',newline='').write(t)
p='src/limit/measure.test.ts'; t=open(p,newline='').read(); assert t.count(r'/^(node:|\.\/)/')==1
open(p,'w',newline='').write(t.replace(r'/^(node:|\.\/)/',r'/^(node:|\.\/|\.\.\/git\.ts$)/'))
