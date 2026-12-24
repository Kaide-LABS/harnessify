# Best precision@8k any engine could score if it FILLS the budget: all tokens within the +-10 line margin of a required range / budget.
import json,sys
D=json.load(open(sys.argv[1])); snaps=sys.argv[2]
for s in('dev','heldout'):
  G=n=0; per=[]
  for q in D['queries']:
    if q['set']!=s or q['kind']=='spec-artifact': continue
    S=set()
    for e in q['expect']:
      L=open(f"{snaps}/{q['repo']}/{e['path']}",encoding='utf8',errors='replace').read().split('\n')
      S|={(e['path'],l,(len(L[l-1])+1)/4) for l in range(max(1,e['startLine']-10),min(len(L),e['endLine']+10)+1)}
    g=min(8000,sum(x[2] for x in S)); G+=g; n+=1; per.append(g)
  per.sort(); print(s,'code-only queries',n,'relevant tokens per query median',round(per[n//2]),'mean',round(G/n),'max',round(per[-1]),'| ceiling if packs fill 8k: %.1f%%'%(100*G/n/8000),'| pack size at which a PERFECT pack plus filler is exactly 25%%: %d tokens mean'%(4*G/n))
