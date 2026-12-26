// An 800 MB session file, with N busy programs beside it: how long is each hook, and how far does it get? node --no-warnings docs/adapt/raw/repair/big.mjs N
import { openSync, writeSync, closeSync, readFileSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
const { Desk } = await import("../../../../src/adapt/collect/testkit.ts");
const d = new Desk(); d.ok("on","hooks"); d.ok("on","git");
const s = d.session(new Date(Date.now()+1000)).prompt("first").answer();
const line = Buffer.from(JSON.stringify({type:"user",isSidechain:false,uuid:"u",timestamp:new Date(Date.now()+1000).toISOString(),cwd:d.project,sessionId:s.id,promptId:s.turn,message:{role:"user",content:[{type:"tool_result",tool_use_id:"t",content:"x".repeat(200000)}]}})+"\n");
const many = Buffer.concat(Array(50).fill(line)); const fd=openSync(s.file,"a"); for(let i=0;i<80;i++)writeSync(fd,many); closeSync(fd);
s.prompt("last").answer();
const load = Array.from({length:Number(process.argv[2])},()=>spawn(process.execPath,["-e","for(;;);"],{stdio:"ignore"}));
const size=statSync(s.file).size; const at=(f)=>{try{return Object.values(JSON.parse(readFileSync(join(d.folder,f),"utf8")))[0]?.cursor.offset??0}catch{return 0}};
const out=[]; for(let n=0;n<40&&Math.min(at("hooks-sessions.json"),at("git-sessions.json"))<size;n++){const t=Date.now();d.hook(n%4===3?"SessionEnd":"Stop",s);out.push(`${Date.now()-t}ms ${Math.round(at("hooks-sessions.json")/1e6)}/${Math.round(at("git-sessions.json")/1e6)}MB`)}
load.forEach(p=>p.kill()); console.log(process.argv[2],"busy;",Math.round(size/1e6),"MB:",out.join(" | "),"prompts",d.events().filter(r=>r.kind==="prompt.submitted").map(r=>r.text).join());
