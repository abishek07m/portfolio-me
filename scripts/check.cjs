const fs=require('node:fs'),{spawnSync}=require('node:child_process');
const dirs=['api','lib','public','scripts','tests'];
for(const f of ['server.js',...dirs.flatMap(d=>fs.readdirSync(d).filter(x=>/\.(c?js)$/.test(x)).map(x=>d+'/'+x))]){
 if(f==='scripts/check.cjs')continue;
 const r=spawnSync(process.execPath,['--check',f],{stdio:'inherit'});
 if(r.status!==0)process.exit(r.status||1);
}
console.log('JavaScript syntax checks passed.');
