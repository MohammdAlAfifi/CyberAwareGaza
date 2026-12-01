import fs from 'node:fs/promises';
const root='tmp/remediation-20261109b/e2e';
let s=await fs.readFile(root+'/phase3-auth.spec.ts','utf8');
s=s.replaceAll('/\\/ar\\/admin\\/login$/','/\\/ar\\/login$/');
s=s.replace('function summaryValue(page: Page, label: string) {',`async function sessionHeaders(page: Page) {
  // Playwright's raw HTTP context does not send Secure cookies to HTTP
  // loopback, unlike Chromium's trustworthy-loopback navigation/fetch path.
  // Preserve production Secure cookies and explicitly pass this synthetic
  // browser session only to the same-origin HTTP assertion.
  const cookies = await page.context().cookies();
  return { Cookie: cookies.filter(c=>c.name==='cag_session').map(c=>c.name+'='+c.value).join('; ') };
}
function summaryValue(page: Page, label: string) {`);
s=s.replace('pageA.request.get(`/api/participants/${codeB}`)','pageA.request.get(`/api/participants/${codeB}`, { headers: await sessionHeaders(pageA) })')
.replace('pageA.request.get(`/api/participants/${codeA}`)','pageA.request.get(`/api/participants/${codeA}`, { headers: await sessionHeaders(pageA) })')
.replace('page.request.get("/api/participants/CAG-999999999")','page.request.get("/api/participants/CAG-999999999", { headers: await sessionHeaders(page) })')
.replace('`/api/participants/${[...createdCodes][0]}`,','`/api/participants/${[...createdCodes][0]}`, { headers: await sessionHeaders(page) },');
await fs.writeFile(root+'/phase3-auth.spec.ts',s);
s=await fs.readFile(root+'/phase7-analytics.spec.ts','utf8');s=s.replace('.filter({ hasText: label })','.filter({ has: page.getByText(label, { exact: true }) })');await fs.writeFile(root+'/phase7-analytics.spec.ts',s);
await fs.writeFile('security-remediation/20261109/browser-loopback-adjustments.json',JSON.stringify({timestamp:new Date().toISOString(),productionCookiesUnchanged:true,changes:['Pass the actual synthetic browser Secure cookie explicitly on same-origin raw HTTP assertions; do not weaken production Secure cookie flags.','Use exact metric labels to avoid matching Imported anonymous participants when asserting Anonymous participants.','Update Arabic admin denial URL to the existing unified login route.']},null,2));
console.log('Two remaining harness issues corrected; original specs and application untouched.');
