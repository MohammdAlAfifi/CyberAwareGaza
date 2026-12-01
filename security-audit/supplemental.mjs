import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHmac } from 'node:crypto';
import { Pool } from 'pg';
import { chromium } from '@playwright/test';
import https from 'node:https';
const t=JSON.parse(await fs.readFile('tmp/security-target.json','utf8'));assert.equal(t.baseURL,'http://127.0.0.1:3407');assert.equal(new URL(t.env.DATABASE_URL).pathname,'/security_audit_synthetic');assert.equal(new URL(t.env.DATABASE_URL).hostname,'127.0.0.1');
const pool=new Pool({connectionString:t.env.DATABASE_URL,max:2});assert.equal((await pool.query('select current_database() as name')).rows[0].name,'security_audit_synthetic');
const checks=[];
async function test(id,purpose,expected,fn){const timestamp=new Date().toISOString();try{checks.push({id,purpose,expected,observed:await fn()??'Assertions satisfied',timestamp,method:'runtime',environment:'isolated local app/database unless explicitly production HEAD',status:'PASS'});}catch(e){checks.push({id,purpose,expected,observed:e.message,timestamp,method:'runtime',environment:'isolated local',status:'FAIL'});}}
async function session(username){const row=(await pool.query('select a.id as account_id,p.id as participant_id from accounts a left join participants p on p.account_id=a.id where a.normalized_username=$1',[username])).rows[0];const token=randomBytes(32).toString('base64url');const hash=createHmac('sha256',t.env.SESSION_SECRET).update(token).digest('hex');await pool.query("insert into sessions(token_hash,kind,account_id,participant_id,expires_at) values ($1,'account',$2,$3,now()+interval '1 hour')",[hash,row.account_id,row.participant_id]);return {cookie:`cag_session=${token}`,token,...row};}
const a=await session('audit_a');const admin=await session('audit_admin');
async function request(route,cookie=a.cookie,method='GET',body){const r=await fetch(t.baseURL+route,{method,redirect:'manual',headers:{origin:t.baseURL,cookie,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const text=await r.text();let json;try{json=JSON.parse(text);}catch{}return {status:r.status,text,json,headers:r.headers};}
async function snapshot(){const rows={};for(const table of ['accounts','participants','assessment_attempts','assessment_draft_answers','responses','assessment_feedback','consents','import_batches','import_rows','admin_audit','counters'])rows[table]=(await pool.query(`select md5(coalesce(string_agg(row_to_json(t)::text,',' order by row_to_json(t)::text),'')) as digest from (select * from ${table}) t`)).rows[0].digest;return rows;}
await test('Z05','Denied operations preserve every substantive research/application table','Identical hashes before/after participant imports/deletes/exports/diagnostics',async()=>{
  const batch=(await pool.query('select id from import_batches order by created_at limit 1')).rows[0].id;const before=await snapshot();const statuses=[];
  for(const [route,method]of [[`/api/admin/participants/${a.participant_id}`,'DELETE'],['/api/admin/imports/preview','POST'],['/api/admin/imports/confirm','POST'],['/api/admin/exports/assessments','GET'],[`/api/admin/imports/${batch}/diagnostics`,'GET']])statuses.push((await request(route,a.cookie,method,method==='POST'?{}:undefined)).status);
  assert(statuses.every(s=>s===401));assert.deepEqual(await snapshot(),before);return {statuses,unchangedTables:Object.keys(before),excludedOperationalTables:['sessions (legitimate last-seen updates)','rate_limits']};
});
await test('Z04','Direct admin details and diagnostics legitimate access','Admin 200; participant redirected/denied',async()=>{
  const attempt=(await pool.query('select id from assessment_attempts where participant_id=$1 and status=$2',[a.participant_id,'completed'])).rows[0].id;
  for(const route of [`/en/admin/participants/${a.participant_id}`,`/en/admin/assessments/${attempt}`,'/en/admin/scenario-analytics/S1']){assert.equal((await request(route,admin.cookie)).status,200);assert.equal((await request(route,a.cookie)).status,307);}
  const batch=(await pool.query('select id from import_batches where created_by_account_id=$1 limit 1',[admin.account_id])).rows[0].id;const r=await request(`/api/admin/imports/${batch}/diagnostics`,admin.cookie);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private.*no-store/);
});
await test('Z03','Anonymous completed results and public-code access isolate two independent sessions','Owner result/identifier 200; other anonymous result 404 and identifier 403',async()=>{
  const cookies=[];for(let i=0;i<2;i++){const r=await fetch(t.baseURL+'/api/auth/anonymous',{method:'POST',headers:{origin:t.baseURL,'content-type':'application/json'},body:JSON.stringify({locale:'en'})});assert.equal(r.status,200);cookies.push(r.headers.getSetCookie()[0].split(';')[0]);}
  const consent=await request('/api/assessment/consent',cookies[0],'POST',{decision:true,idempotencyKey:randomUUID()});const id=consent.json.attemptId;assert(id);
  for(let i=1;i<=8;i++)assert.equal((await request('/api/assessment/progress',cookies[0],'PATCH',{attemptId:id,scenarioKey:`S${i}`,optionId:`S${i}O1`})).status,200);
  assert.equal((await request('/api/assessment/submit',cookies[0],'POST',{attemptId:id})).status,200);assert.equal((await request(`/en/results/${id}`,cookies[0])).status,200);assert.equal((await request(`/en/results/${id}`,cookies[1])).status,404);
  const code=(await pool.query('select p.public_code from participants p join assessment_attempts aa on aa.participant_id=p.id where aa.id=$1',[id])).rows[0].public_code;assert.equal((await request(`/api/participants/${code}`,cookies[0])).status,200);assert.equal((await request(`/api/participants/${code}`,cookies[1])).status,403);
});
await test('N03','Framework image SSRF, redirect query and header-injection rejection','Unallowlisted loopback URL rejected; no external redirect or injected header',async()=>{
  const image=await request('/_next/image?url=http%3A%2F%2F127.0.0.1%3A9%2Fnever&w=64&q=75');assert.equal(image.status,400);
  const redirect=await request('/en/login?next=https%3A%2F%2Fevil.example&returnTo=javascript%3Aalert(1)');assert.equal(redirect.status,200);assert.equal(redirect.headers.get('location'),null);
  const header=await request('/api/admin/exports/participants%0D%0AX-Audit%3Ainjected',admin.cookie);assert.equal(header.status,404);assert.equal(header.headers.get('x-audit'),null);return 'Image optimizer rejected unallowlisted URL; no external request target was contacted by the harness. No application OS-command or user-path filesystem sink found in source review.';
});
await test('D03','Actual migrated database enforces uniqueness, ratings, foreign keys and rollback','23505 duplicate; 23514 rating; 23503 foreign key; no persisted change',async()=>{
  const before=await snapshot();const client=await pool.connect();
  const cases=[['23505',"insert into accounts(normalized_username,username,password_hash) select normalized_username,username,password_hash from accounts where normalized_username='audit_a'"],['23514','update assessment_feedback set navigation_rating=0'],['23503',"update assessment_feedback set participant_id='00000000-0000-4000-8000-000000000099'"]];
  try{for(const [code,sql]of cases){await client.query('begin');try{await client.query(sql);assert.fail('Constraint unexpectedly accepted invalid mutation');}catch(e){assert.equal(e.code,code);}finally{await client.query('rollback');}}}finally{client.release();}assert.deepEqual(await snapshot(),before);return {sqlstates:cases.map(c=>c[0]),rollbackVerified:true};
});
await test('N01','Real browser stored/reflected/DOM XSS probes with Arabic data','No execution; stored value displayed as text; reflected SVG creates no DOM element',async()=>{
  await pool.query('update accounts set display_name=$1 where id=$2',['<img src=x onerror=window.__auditXss=1> غزة',a.account_id]);
  const browser=await chromium.launch({headless:true});const context=await browser.newContext();try{
    await context.addCookies([{name:'cag_session',value:a.token,url:t.baseURL,httpOnly:true,sameSite:'Lax'}]);const page=await context.newPage();await page.goto(t.baseURL+'/en/home');assert.equal(await page.evaluate(()=>globalThis.__auditXss),undefined);assert.equal(await page.locator('img[src="x"]').count(),0);assert((await page.locator('body').innerText()).includes('<img src=x onerror=window.__auditXss=1> غزة'));
    await context.clearCookies();await page.goto(t.baseURL+'/en/login?message='+encodeURIComponent('<svg onload=window.__auditXss=1>'));assert.equal(await page.evaluate(()=>globalThis.__auditXss),undefined);assert.equal(await page.locator('svg[onload]').count(),0);
    return {browserVersion:browser.version(),stored:'Encoded as literal text',reflectedAndDOM:'No injected SVG or execution for this query probe'};
  }finally{await browser.close();}
});
await test('P01','Production TLS handshake and one observed script-map path (HEAD only)','Trusted TLS and no source-map body exposure',async()=>{
  const observations=[];const prod=JSON.parse(await fs.readFile('security-audit/evidence/production-observations.json','utf8'));const chunk=prod.observations[0].scriptSources[0];
  for(const route of ['/en',chunk+'.map']){let tls;const result=await new Promise((resolve,reject)=>{const q=https.request('https://cyberawaregaza.vercel.app'+route,{method:'HEAD',timeout:15000},r=>{r.resume();r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,tls}));});q.on('socket',s=>s.on('secureConnect',()=>{tls={authorized:s.authorized,protocol:s.getProtocol(),validTo:s.getPeerCertificate().valid_to};}));q.on('error',reject);q.on('timeout',()=>q.destroy(new Error('timeout')));q.end();});observations.push({timestamp:new Date().toISOString(),route,...result});}
  assert.equal(observations[0].status,200);assert(observations[0].tls.authorized);assert.equal(observations[1].status,404);await fs.writeFile('security-audit/evidence/production-tls-map.json',JSON.stringify({policy:'Two public HEADs only; no sessions or bodies',observations},null,2));return observations.map(o=>({route:o.route,status:o.status,tls:o.tls}));
});
await pool.end();await fs.writeFile('security-audit/evidence/supplemental.json',JSON.stringify({command:'node security-audit/supplemental.mjs',checks},null,2));console.log(checks.map(c=>({id:c.id,status:c.status,observed:c.observed})));
