import fs from 'node:fs/promises';
const dir='tmp/remediation-20261109b/e2e';
let s=await fs.readFile(dir+'/phase3-auth.spec.ts','utf8');s=s.replace('page.getByRole("button", { name: "Sign out" })','page.getByRole("button", { name: "Logout", exact: true })');await fs.writeFile(dir+'/phase3-auth.spec.ts',s);
s=await fs.readFile(dir+'/phase7-analytics.spec.ts','utf8');s=s.replace('page.getByText("Google Form import")','page.getByText("Google Form import", { exact: true }).first()');await fs.writeFile(dir+'/phase7-analytics.spec.ts',s);
await fs.writeFile('security-remediation/20261109/browser-label-adjustments.json',JSON.stringify({timestamp:new Date().toISOString(),changes:['Use the existing admin copy label Logout rather than participant Sign out.','Scope the visible source-label assertion when multiple legitimate imported rows exist.'],originalSpecsUnchanged:true},null,2));console.log('Existing label/collection selectors aligned in isolated harness copy.');
