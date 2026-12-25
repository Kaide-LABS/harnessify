import { createInterface } from "node:readline";
const n=+process.argv[2]||20, instr=+process.argv[3]||0;
const V=["search","list","read","create","update","delete","export","comment"],O=["pages","records","notes","boards","files"];
const tools=[...Array(n)].map((_,i)=>({name:`${V[i%8]}_${O[i%5]}_${i}`,description:`${V[i%8]} ${O[i%5]} in the invented workspace. `+"Give the exact number of the item and say which fields are needed; results come in parts of fifty, oldest first. ".repeat(4),inputSchema:{type:"object",properties:Object.fromEntries(["item","fields","filter","limit","cursor"].map(k=>[k,{type:"string",description:`The ${k} to use for this call, as the service names it.`}])),required:["item"]}}));
createInterface({input:process.stdin}).on("line",l=>{let m;try{m=JSON.parse(l)}catch{return}
 if(m.id===undefined)return;let r={};
 if(m.method==="initialize")r={protocolVersion:m.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:"probe",version:"1"},...(instr?{instructions:"Use this server for the invented workspace of a ferry line. ".repeat(100).slice(0,instr)}:{})};
 else if(m.method==="tools/list")r={tools};
 else {process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,error:{code:-32601,message:"no"}})+"\n");return}
 process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,result:r})+"\n")});
