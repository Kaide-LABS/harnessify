import json,sys,glob,os
for f in sorted(glob.glob(sys.argv[1]+"/*.json")):
    n=os.path.basename(f)[:-5]
    try: r=json.load(open(f))
    except Exception as e:
        print(n,"NO JSON",e); continue
    ra=r.get("risk_assessment",{}); ac=r.get("analysis_completeness",{})
    print(f"{n}: ok={r.get('execution_successful')} complete={ac.get('status')} score={ra.get('score')} rec={ra.get('recommendation')} maxsev={ra.get('max_issue_severity')} llm_req={r.get('metadata',{}).get('llm_requested')} osv={r.get('metadata',{}).get('osv_lookup')}")
    for i in r.get("issues",[]):
        loc=i.get("location") or {}
        print("    ",i.get("severity"),i.get("rule_id") or i.get("id"),"|",str(i.get("pattern"))+" :: "+str(i.get("finding"))[:70],"|",loc.get("file") if isinstance(loc,dict) else loc, loc.get("start_line") if isinstance(loc,dict) else "")
    for e in ac.get("ledger_exceptions",[])[:5]: print("     LEDGER",e.get("reason"),e.get("path"),str(e.get("message"))[:100])
    for e in ac.get("limitations",[])[:5]: print("     LIMIT",str(e)[:160])
