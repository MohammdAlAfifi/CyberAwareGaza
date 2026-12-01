import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
t.controlDir=t.lab+'/performance-control';await fs.mkdir(t.controlDir,{recursive:false});
// Same final source/versions and dynamic pages, but deliberately no Proxy in
// this isolated measurement control. This is not a release candidate.
for(const name of ['app','src','components','public','certs','next.config.ts','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','next-env.d.ts'])await fs.cp(root+'/'+name,t.controlDir+'/'+name,{recursive:true});
await fs.symlink(path.join(root,'node_modules'),t.controlDir+'/node_modules','junction');
await fs.writeFile('tmp/remediation-20261109b/target.json',JSON.stringify(t));console.log('Performance control source copied without Proxy; candidate source unchanged.');
