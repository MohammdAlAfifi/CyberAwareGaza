import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
if(path.resolve(t.appDir)!==path.resolve(root,'tmp/remediation-20261109b/app'))throw Error('Unexpected app copy path');
await fs.rename(t.appDir+'/.next',t.appDir+'/.next-candidate-before-feedback');
for(const name of ['app','src','components','proxy.ts','next.config.ts','package.json','pnpm-lock.yaml'])await fs.cp(root+'/'+name,t.appDir+'/'+name,{recursive:true});
console.log('Candidate source copied; original baseline build preserved. No .env files copied.');
