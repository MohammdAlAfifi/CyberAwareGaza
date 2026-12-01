import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID,createHmac } from 'node:crypto';
import { Pool } from 'pg';
import { chromium,expect } from '@playwright/test';
const mode=process.argv[2],t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(t.baseURL,'http://127.0.0.1:3419');assert.equal(new URL(t.env.DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
await pool.query('truncate rate_limits');
const checks=[],pageObservations=[],violations=[],errors=[];
async function test(name,fn){try{const observed=await fn();checks.push({name,status:'PASS',observed});}catch(e){checks.push({name,status:'FAIL',error:e.message});}}
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({baseURL:t.baseURL});
await context.addInitScript(()=>{globalThis.__cspViolations=[];document.addEventListener('securitypolicyviolation',e=>globalThis.__cspViolations.push({directive:e.effectiveDirective,blocked:e.blockedURI,disposition:e.disposition}));});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
let nonce;
async function visit(route){const res=await page.goto(t.baseURL+route);await page.waitForLoadState('networkidle');assert.equal(res.status(),200);const headers=res.headers(),policy=headers[mode==='report-only'?'content-security-policy-report-only':'content-security-policy'];assert(policy);const current=policy.match(/'nonce-([^']+)'/)[1];if(nonce)assert.notEqual(current,nonce);nonce=current;const scripts=await page.locator('script').evaluateAll(nodes=>nodes.map(x=>({src:!!x.src,nonce:x.nonce})));assert(scripts.filter(x=>!x.src).every(x=>x.nonce===current));const v=await page.evaluate(()=>globalThis.__cspViolations);violations.push(...v.map(x=>({route,...x})));assert.equal(v.length,0,'Unexpected CSP violations on '+route);assert(await page.locator('body').innerText());await page.evaluate(()=>document.fonts.ready);pageObservations.push({route,status:res.status(),inlineScripts:scripts.filter(x=>!x.src).length,violations:v.length,cacheControl:headers['cache-control'],nonceUnique:true});}
const username='browser_'+randomBytes(6).toString('hex'),password=randomBytes(18).toString('hex');let attemptId;
await test('English/Arabic assets, fonts, RTL and root locale redirect',async()=>{
 await visit('/en');assert.equal(await page.locator('html').getAttribute('dir'),'ltr');await visit('/ar');assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
 const r=await context.request.get('/',{maxRedirects:0});assert.equal(r.status(),307);assert.equal(r.headers().location,'/ar');return 'Both language pages and saved-locale root redirect verified';
});
await test('Real signup hydration, secure session and persistent account',async()=>{
 await visit('/en/signup');await page.getByLabel('Username',{exact:true}).fill(username);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByLabel('Confirm password',{exact:true}).fill(password);
 const r=page.waitForResponse(x=>x.url().endsWith('/api/auth/signup'));await page.getByRole('button',{name:'Create account',exact:true}).click();assert.equal((await r).status(),200);await page.waitForURL('**/en/home');
 const cookie=(await context.cookies()).find(x=>x.name==='cag_session');assert(cookie?.httpOnly&&cookie.secure&&cookie.sameSite==='Lax');
 assert.equal((await pool.query('select count(*)::int as n from accounts where normalized_username=$1',[username])).rows[0].n,1);await visit('/ar/home');return 'Browser form stored a real synthetic account; secure cookie and Arabic dashboard verified';
});
await test('Real assessment writes, result/history and feedback UI persistence',async()=>{
 const post=async(route,data,method='POST')=>{const r=await page.evaluate(async({route,data,method})=>{const r=await fetch(route,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});return {status:r.status,json:await r.json()};},{route,data,method});assert.equal(r.status,200,route);return r.json;};
 attemptId=(await post('/api/assessment/consent',{decision:true,idempotencyKey:randomUUID()})).attemptId;
 await visit('/en/assessment');await expect(page.getByRole('button',{name:'Begin Scenario 1'})).toBeVisible();await page.getByRole('button',{name:'Begin Scenario 1'}).click();await expect(page.getByRole('radio').first()).toBeVisible();
 for(let i=1;i<=8;i++)await post('/api/assessment/progress',{attemptId,scenarioKey:'S'+i,optionId:'S'+i+'O1'},'PATCH');
 await post('/api/assessment/submit',{attemptId});await visit('/ar/assessment/completed/'+attemptId);
 for(const name of ['navigationRating','scenarioClarityRating','interactionRating','readabilityRating','satisfactionRating']){await page.locator(`label[for="feedback-${name}-5"]`).click();await expect(page.locator(`input[name="${name}"][value="5"]`)).toBeChecked();}
 await page.locator('label[for="feedback-tech-no"]').click();await page.locator('input[name="consent"]').check();await page.locator('textarea[name="comments"]').fill('اختبار أمان اصطناعي');
 const response=page.waitForResponse(x=>x.url().endsWith('/api/assessment/feedback'));await page.locator('form button[type="submit"]').click();assert.equal((await response).status(),200);
 assert.equal((await pool.query('select count(*)::int as n from assessment_feedback where attempt_id=$1',[attemptId])).rows[0].n,1);await visit('/ar/results/'+attemptId);await visit('/en/home');return '8 real draft writes, completion, Arabic feedback UI storage, results and history';
});
await test('Admin views, charts and browser downloads',async()=>{
 const admin=(await pool.query("select id from accounts where normalized_username='audit_admin'")).rows[0];assert(admin);const token=randomBytes(32).toString('base64url');await pool.query("insert into sessions(token_hash,kind,account_id,expires_at) values($1,'account',$2,now()+interval '1 hour')",[createHmac('sha256',t.env.SESSION_SECRET).update(token).digest('hex'),admin.id]);
 await context.clearCookies();await context.addCookies([{name:'cag_session',value:token,url:t.baseURL,httpOnly:true,secure:true,sameSite:'Lax'}]);
 for(const route of ['/en/admin','/ar/admin/participants','/en/admin/assessments','/ar/admin/scenario-analytics','/en/admin/feedbacks','/ar/admin/import-export','/en/admin/settings'])await visit(route);
 for(const suffix of ['/api/admin/exports/participants','/api/admin/exports/participant-responses?format=xlsx','/api/admin/exports/participant-responses?format=pdf']){const pending=page.waitForEvent('download');await page.evaluate(href=>{const a=document.createElement('a');a.href=href;document.body.append(a);a.click();a.remove();},suffix);const download=await pending;assert.equal(await download.failure(),null);}
 return '7 admin views, style attributes/charts, CSV/XLSX/PDF browser downloads';
});
await test('Fresh nonce overrides forged request header and blocks untrusted script in enforcement',async()=>{
 const probe=await browser.newContext({extraHTTPHeaders:{'x-nonce':'attacker', 'content-security-policy':"script-src 'unsafe-inline'"}});const p=await probe.newPage();
 await p.addInitScript(()=>{globalThis.__probe=0;globalThis.__probeEvents=[];document.addEventListener('securitypolicyviolation',e=>globalThis.__probeEvents.push(e.disposition));});
 // Inject into a synthetic intercepted HTML response so the browser parser,
 // rather than the DevTools execution context, performs the CSP decision.
 await p.route('**/en/login',async route=>{const r=await route.fetch();const html=await r.text();await route.fulfill({response:r,body:html.replace('</head>','<script>globalThis.__probe=1</script></head>')});});
 await p.goto(t.baseURL+'/en/login');const real=await p.locator('script').first().evaluate(x=>x.nonce);assert(real&&real!=='attacker');await p.waitForTimeout(500);
 const result=await p.evaluate(()=>({executed:globalThis.__probe,events:globalThis.__probeEvents}));assert.equal(result.executed,mode==='report-only'?1:0);if(mode!=='report-only')assert(result.events.includes('enforce'));await probe.close();return {...result,reportOnlyEventLimitation:mode==='report-only'&&result.events.length===0?'Chromium did not deliver an event for the synthetic script probe; report-only execution verified. Enforcement blocking tested separately.':undefined};
});
await browser.close();await pool.end();
const report={timestamp:new Date().toISOString(),mode,environment:'Isolated Next production build, real synthetic database, no mocked persistence',browser:browser.version(),checks,pageObservations,unexpectedViolations:violations,pageErrors:errors};
await fs.writeFile('security-remediation/20261109/browser-'+mode+'.json',JSON.stringify(report,null,2));console.log({mode,passed:checks.filter(x=>x.status==='PASS').length,failed:checks.filter(x=>x.status==='FAIL'),unexpectedViolations:violations.length,pageErrors:errors});if(checks.some(x=>x.status==='FAIL')||errors.length||violations.length)process.exitCode=1;
