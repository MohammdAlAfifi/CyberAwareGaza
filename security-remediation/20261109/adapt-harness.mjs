import fs from 'node:fs/promises';
const out='security-remediation/20261109';
for(const name of ['http-tests','file-tests','supplemental']){
 let s=await fs.readFile(`security-audit/${name}.mjs`,'utf8');
 s=s.replaceAll('tmp/security-target.json','tmp/remediation-20261109b/target.json')
 .replaceAll('http://127.0.0.1:3407','http://127.0.0.1:3419')
 .replaceAll('security_audit_synthetic','remediation_synthetic').replaceAll('54917','54919')
 .replaceAll('security-audit/evidence/',out+'/')
 .replaceAll('tmp/security-content.mjs','tmp/remediation-20261109b/content.mjs')
 .replaceAll("import('../tmp/remediation-20261109b/content.mjs')","import('../../tmp/remediation-20261109b/content.mjs')")
 .replaceAll('Next.js development server','Next.js production server');
 if(name==='supplemental'){
   // Remove the remote HEAD group. No production HTTP is needed by this retest.
   s=s.slice(0,s.indexOf("await test('P01'"))+s.slice(s.indexOf('await pool.end();'));
 }
 await fs.writeFile(`${out}/${name}.mjs`,s);
}
console.log('Reviewed audit harness adapted to new guarded synthetic target; original evidence untouched.');
