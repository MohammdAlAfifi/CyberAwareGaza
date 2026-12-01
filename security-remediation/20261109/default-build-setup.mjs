import fs from 'node:fs/promises';
import path from 'node:path';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
if(path.resolve(t.appDir)!==path.resolve('tmp/remediation-20261109b/app'))throw Error('Wrong copy');
await fs.rename(t.appDir+'/.next',t.appDir+'/.next-webpack-tested');
for(const name of ['e2e','playwright.config.ts','vitest.config.mts','drizzle.config.ts'])await fs.cp(name,t.appDir+'/'+name,{recursive:true});
console.log('Webpack test artifact preserved; default build will also type-check original e2e/config sources in the isolated copy.');
