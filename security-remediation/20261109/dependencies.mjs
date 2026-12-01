import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
const out=new URL('./',import.meta.url),label=process.argv[2]??'before';
const started=new Date().toISOString();
const r=await new Promise(resolve=>{const c=spawn('cmd.exe',['/d','/c','pnpm audit --json'],{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';c.stdout.on('data',b=>stdout+=b);c.stderr.on('data',b=>stderr+=b);c.on('exit',code=>resolve({code,stdout,stderr}));});
await fs.writeFile(new URL(`audit-${label}.json`,out),r.stdout);
await fs.writeFile(new URL(`audit-${label}-exit.json`,out),JSON.stringify({started,exitCode:r.code,stderr:r.stderr},null,2));
const data=JSON.parse(r.stdout),advisories=Object.values(data.advisories??{});
console.log(advisories.map(a=>({id:a.github_advisory_id,module:a.module_name,patched:a.patched_versions,installed:a.findings.map(f=>f.version)})));
if(label==='before'){
 const official=[];
 for(const a of advisories){const id=a.github_advisory_id;const url=`https://api.github.com/advisories/${id}`;try{const res=await fetch(url,{headers:{accept:'application/vnd.github+json','User-Agent':'CyberAwareGaza-local-security-remediation'}});const body=await res.text();await fs.writeFile(new URL(`official-${id}.json`,out),body);official.push({id,url,status:res.status});}catch(e){official.push({id,url,error:e.message});}}
 await fs.writeFile(new URL('official-fetch.json',out),JSON.stringify(official,null,2));
 const packages={};for(const name of ['next','eslint-config-next','vitest','zod','drizzle-kit','source-map-js','vite']){const res=await fetch('https://registry.npmjs.org/'+name);const p=await res.json();packages[name]={tags:p['dist-tags'],versions:Object.keys(p.versions??{}).slice(-25)};}
 await fs.writeFile(new URL('registry-versions.json',out),JSON.stringify(packages,null,2));
}
