import fs from 'node:fs/promises';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
// Identical root-redirect build prerequisite in baseline and candidate.
await fs.mkdir(t.appDir+'/app/(entry)',{recursive:true});
await fs.rename(t.appDir+'/app/page.tsx',t.appDir+'/app/(entry)/page.tsx');
await fs.copyFile('app/(entry)/layout.tsx',t.appDir+'/app/(entry)/layout.tsx');
console.log('Baseline root-redirect layout corrected; no CSP or dependency changes in baseline copy.');
