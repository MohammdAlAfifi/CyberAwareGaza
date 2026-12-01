import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
if(path.resolve(t.appDir)!==path.resolve('tmp/remediation-20261109b/app'))throw Error('Wrong copy');
await fs.rename(t.appDir+'/.next',t.appDir+'/.next-before-pool-fix');await fs.copyFile('src/db/index.ts',t.appDir+'/src/db/index.ts');
// Keep the same-version no-Proxy control aligned with the pool fix.
await fs.copyFile('src/db/index.ts',t.controlDir+'/src/db/index.ts');
await fs.rename(t.controlDir+'/.next',t.controlDir+'/.next-webpack-control');
console.log('Single-pool fix copied to candidate and measurement control; prior artifacts preserved.');
