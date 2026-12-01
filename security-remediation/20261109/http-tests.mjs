import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHmac } from 'node:crypto';
import { Pool } from 'pg';
import { hash, verify } from '@node-rs/argon2';
const phase=process.argv[2]??'original';
const target=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
const base=target.baseURL;
const databaseUrl=new URL(target.env.DATABASE_URL);
assert.equal(base,'http://127.0.0.1:3419');
assert.equal(databaseUrl.hostname,'127.0.0.1');assert.equal(databaseUrl.port,'54919');assert.equal(databaseUrl.pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:target.env.DATABASE_URL,max:3});
const identity=(await pool.query('select current_database() as name,inet_server_port() as port')).rows[0];
assert.equal(identity.name,'remediation_synthetic');assert.equal(identity.port,54919);
const evidence=[];const requests=[];
// This database is dedicated to this harness; the identity guard above must pass first.
await pool.query('truncate accounts,participants,sessions,assessment_attempts,consents,assessment_draft_answers,responses,assessment_feedback,rate_limits,admin_audit,import_batches,import_rows,scoring_revision_audit cascade');
async function call(route,{method='GET',body,cookie,origin=base,type='application/json',raw=false}={}) {
  // Progress is a PATCH-only route, as verified in the route inventory.
  if (route === '/api/assessment/progress' && method === 'POST') method = 'PATCH';
  const started=Date.now();
  const response=await fetch(base+route,{method,headers:{...(origin?{origin}:{}),...(body!==undefined?{'content-type':type}:{}),...(cookie?{cookie}: {})},...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(90000)});
  const text=await response.text();let json;try{json=JSON.parse(text);}catch{}
  requests.push({timestamp:new Date().toISOString(),method,route,status:response.status,durationMs:Date.now()-started,location:response.headers.get('location'),cacheControl:response.headers.get('cache-control'),...(json?{responseCode:json.code??json.error,ok:json.ok}:{})});
  return {status:response.status,json,text,headers:response.headers,cookie:response.headers.getSetCookie().find(s=>s.startsWith('cag_session='))?.split(';')[0]};
}
async function test(id,purpose,expected,fn){const start=requests.length;const timestamp=new Date().toISOString();try{const observed=await fn();evidence.push({id,purpose,method:'runtime',environment:'isolated loopback Next.js production server + PostgreSQL 18.6 synthetic DB',timestamp,expected,observed:observed??'Assertions satisfied',status:'PASS',requests:requests.slice(start)});}catch(e){evidence.push({id,purpose,method:'runtime',environment:'isolated local application/database',timestamp,expected,observed:e.message,status:'FAIL',requests:requests.slice(start)});}}
const payload={locale:'en',username:'audit_a',displayName:'<img src=x onerror=alert(1)> مشارك',password:randomBytes(18).toString('hex')};payload.confirmPassword=payload.password;
let a,b,n1,n2,admin,aid,bid,pid;
const tokenHash=cookie=>createHmac('sha256',target.env.SESSION_SECRET).update(cookie.split('=')[1]).digest('hex');
const count=async table=>Number((await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n);
async function fingerprint(){return (await pool.query("select md5(coalesce(string_agg(row_to_json(t)::text,',' order by row_to_json(t)::text),'')) as value from (select * from assessment_attempts) t")).rows[0].value;}
await test('A01','Registration rejects role injection and malformed/short credentials; accepts independent English/Arabic participants','400 without account insertion; valid registration 200',async()=>{
  const before=await count('accounts');assert.equal((await call('/api/auth/signup',{method:'POST',body:{...payload,role:'admin'}})).status,400);assert.equal((await call('/api/auth/signup',{method:'POST',body:{...payload,password:'x',confirmPassword:'x'}})).status,400);assert.equal(await count('accounts'),before);
  const ar=await call('/api/auth/signup',{method:'POST',body:payload});assert.equal(ar.status,200);a=ar.cookie;
  const br=await call('/api/auth/signup',{method:'POST',body:{...payload,username:'مشارك_تجريبي',displayName:'مشارك ب'}});assert.equal(br.status,200);b=br.cookie;
  const rows=(await pool.query("select role from accounts where normalized_username=any($1::text[])",[['audit_a','مشارك_تجريبي']])).rows;assert.equal(rows.length,2);assert(rows.every(r=>r.role==='participant'));
});
await test('A02','Duplicate and two-way concurrent usernames','409 duplicate; concurrency creates exactly one account',async()=>{
  assert.equal((await call('/api/auth/signup',{method:'POST',body:{...payload,username:'AUDIT_A'}})).status,409);
  const rs=await Promise.all([1,2].map(()=>call('/api/auth/signup',{method:'POST',body:{...payload,username:'audit_race'}})));assert.deepEqual(rs.map(r=>r.status).sort(),[200,409]);assert.equal((await pool.query("select count(*)::int as n from accounts where normalized_username='audit_race'")).rows[0].n,1);
});
await test('A03','Persisted password hash uses reviewed Argon2id parameters and verifies correctly','Argon2id m=19456,t=2,p=1; no plaintext',async()=>{
  const row=(await pool.query("select password_hash from accounts where normalized_username='audit_a'")).rows[0];assert(row.password_hash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$'));assert(await verify(row.password_hash,payload.password));assert.equal(await verify(row.password_hash,'incorrect synthetic password'),false);return 'Hash scheme/parameters and verification asserted; hash never recorded';
});
await test('A04','Existing/absent account errors and participant at admin login','Identical generic 401 failures',async()=>{
  const results=[];for(const username of ['audit_a','audit_absent']){const r=await call('/api/auth/login',{method:'POST',body:{locale:'en',username,password:'incorrect-password'}});assert.equal(r.status,401);results.push(r.json);}assert.deepEqual(results[0],results[1]);assert.equal((await call('/api/auth/admin-login',{method:'POST',body:{locale:'en',username:'audit_a',password:payload.password}})).status,401);return 'Generic responses equal; statistical timing enumeration was not established';
});
await test('A05','Bounded same-account limiter and legitimate recovery','First ten failed logins 401; eleventh 429; valid login works after synthetic limiter reset',async()=>{
  await pool.query('delete from rate_limits');for(let i=0;i<11;i++){const r=await call('/api/auth/login',{method:'POST',body:{locale:'en',username:'audit_absent',password:'incorrect-password'}});assert.equal(r.status,i<10?401:429);}await pool.query('delete from rate_limits');const r=await call('/api/auth/login',{method:'POST',body:{locale:'en',username:'audit_a',password:payload.password}});assert.equal(r.status,200);return '11 sequential attempts, no stress/load test';
});
await test('A06','Login rotates and revokes the presented session','New token differs; old session revoked',async()=>{
  const old=a;const r=await call('/api/auth/login',{method:'POST',cookie:a,body:{locale:'en',username:'audit_a',password:payload.password}});assert.equal(r.status,200);assert.notEqual(r.cookie,old);assert((await pool.query('select revoked_at from sessions where token_hash=$1',[tokenHash(old)])).rows[0].revoked_at);a=r.cookie;
});
await test('A09','Cookie flags and independent anonymous sessions','HttpOnly; SameSite=Lax; Path=/; anonymous has no Expires; production Secure reviewed separately',async()=>{
  const r=await call('/api/auth/anonymous',{method:'POST',body:{locale:'en'}});assert.equal(r.status,200);n1=r.cookie;const c=r.headers.get('set-cookie');assert.match(c,/HttpOnly/i);assert.match(c,/SameSite=Lax/i);assert.match(c,/Path=\//);assert.doesNotMatch(c,/Expires=/i);const r2=await call('/api/auth/anonymous',{method:'POST',body:{locale:'ar'}});assert.equal(r2.status,200);n2=r2.cookie;assert.notEqual(n1,n2);return 'Local HTTP dev cookie flags verified. Secure on production is source/unit verification only.';
});
await test('Z01','Direct unauthenticated page/API access for every route family','Protected pages redirect; all administrative APIs deny before mutation',async()=>{
  const before=await fingerprint();const uuid=randomUUID();
  for(const route of ['/en/admin','/en/admin/participants','/en/admin/assessments','/en/admin/scenario-analytics','/en/admin/feedbacks','/en/admin/import-export','/en/admin/settings','/en/home','/en/assessment',`/en/results/${uuid}`]){const r=await call(route);assert([303,307,308].includes(r.status),route+': '+r.status);}
  for(const kind of ['participants','assessments','risk-distribution','scenario-analytics','participant-responses'])assert.equal((await call('/api/admin/exports/'+kind)).status,401);
  assert.equal((await call(`/api/participants/CAG-9999`)).status,401);
  assert.equal((await call(`/api/admin/imports/${uuid}/diagnostics`)).status,401);
  for(const route of ['/api/admin/imports/preview','/api/admin/imports/confirm'])assert.equal((await call(route,{method:'POST',body:{}})).status,401);
  assert.equal((await call(`/api/admin/participants/${uuid}`,{method:'DELETE'})).status,401);
  for(const route of ['/api/assessment/consent','/api/assessment/progress','/api/assessment/submit','/api/assessment/feedback']){const body=route.endsWith('consent')?{decision:true,idempotencyKey:uuid}:route.endsWith('progress')?{attemptId:uuid,scenarioKey:'S1',optionId:'S1O1'}:{attemptId:uuid};assert.equal((await call(route,{method:'POST',body})).status,401);}
  assert.equal(await fingerprint(),before);
});
async function consent(cookie){const r=await call('/api/assessment/consent',{method:'POST',cookie,body:{decision:true,idempotencyKey:randomUUID()}});assert.equal(r.status,200);return r.json.attemptId;}
await test('I02','Incomplete attempts and cross-user answer writes','Incomplete 400; foreign attempt write denied; no unauthorized change',async()=>{
  aid=await consent(a);bid=await consent(b);const before=await fingerprint();assert.equal((await call('/api/assessment/submit',{method:'POST',cookie:a,body:{attemptId:aid}})).status,400);assert.equal((await call('/api/assessment/progress',{method:'POST',cookie:b,body:{attemptId:aid,scenarioKey:'S1',optionId:'S1O1'}})).status,404);assert.equal(await fingerprint(),before);
});
await test('I01','Each scenario accepts only an option from that scenario','Cross-scenario identifier 400; exactly eight valid drafts',async()=>{
  assert.equal((await call('/api/assessment/progress',{method:'POST',cookie:a,body:{attemptId:aid,scenarioKey:'S1',optionId:'S2O1'}})).status,400);
  for(let i=1;i<=8;i++)assert.equal((await call('/api/assessment/progress',{method:'POST',cookie:a,body:{attemptId:aid,scenarioKey:`S${i}`,optionId:`S${i}O1`}})).status,200);
  assert.equal((await pool.query('select count(*)::int as n from assessment_draft_answers where attempt_id=$1',[aid])).rows[0].n,8);
});
await test('I03','Three-way concurrent finalization followed by replay','All 200; eight persisted responses and single completion',async()=>{
  const rs=await Promise.all([1,2,3].map(()=>call('/api/assessment/submit',{method:'POST',cookie:a,body:{attemptId:aid}})));assert(rs.every(r=>r.status===200));assert.deepEqual(rs[0].json,rs[1].json);assert.deepEqual(rs[1].json,rs[2].json);assert.equal((await pool.query('select count(*)::int as n from responses where attempt_id=$1',[aid])).rows[0].n,8);const replay=await call('/api/assessment/submit',{method:'POST',cookie:a,body:{attemptId:aid}});assert.deepEqual(replay.json,rs[0].json);
});
await test('I04','Client score/role fields cannot replace server-calculated values','Client 999/high/admin ignored; server score remains 42 and medium',async()=>{
  const r=await call('/api/assessment/submit',{method:'POST',cookie:a,body:{attemptId:aid,totalScore:999,risk:'high',role:'admin'}});assert.equal(r.status,200);const row=(await pool.query('select total_score,risk from assessment_attempts where id=$1',[aid])).rows[0];assert.equal(row.total_score,42);assert.equal(row.risk,'medium');return 'Unknown submit fields stripped by schema; score derived from stored options, not request.';
});
await test('Z02','Registered result/history/feedback ownership and identifier tampering','Owner result 200; foreign result 404; cross-user submissions cannot modify completion',async()=>{
  assert.equal((await call(`/en/results/${aid}`,{cookie:a})).status,200);assert.equal((await call(`/en/results/${aid}`,{cookie:b})).status,404);const before=await fingerprint();assert.equal((await call('/api/assessment/submit',{method:'POST',cookie:b,body:{attemptId:aid}})).status,403);const home=await call('/en/home',{cookie:b});assert.equal(home.status,200);assert(!home.text.includes(aid));const foreign=await call('/api/assessment/feedback',{method:'POST',cookie:b,body:{attemptId:aid,navigationRating:5,scenarioClarityRating:5,interactionRating:5,readabilityRating:5,satisfactionRating:5,technicalProblem:false,consent:true,language:'en'}});assert.equal(foreign.status,404);assert.equal(await fingerprint(),before);
});
await test('Z03','Two anonymous sessions cannot share assessment state','Independent attempts; foreign writes denied without changing drafts',async()=>{
  const x=await consent(n1);const y=await consent(n2);assert.notEqual(x,y);assert.equal((await call('/api/assessment/progress',{method:'POST',cookie:n2,body:{attemptId:x,scenarioKey:'S1',optionId:'S1O1'}})).status,404);assert.equal((await pool.query('select count(*)::int as n from assessment_draft_answers where attempt_id=$1',[x])).rows[0].n,0);
});
const feedback={navigationRating:5,scenarioClarityRating:4,interactionRating:3,readabilityRating:2,satisfactionRating:1,technicalProblem:false,consent:true,language:'ar',comments:'<script>alert(1)</script> ملاحظات'};
await test('F01','Feedback validates all rating bounds, consent and optional fields; skipping leaves assessment valid','Invalid ratings/consent 400; skip creates no feedback',async()=>{
  assert.equal((await pool.query('select count(*)::int as n from assessment_feedback where attempt_id=$1',[aid])).rows[0].n,0);
  for(const value of [0,6,1.5,'5'])assert.equal((await call('/api/assessment/feedback',{method:'POST',cookie:a,body:{...feedback,attemptId:aid,navigationRating:value}})).status,400);
  assert.equal((await call('/api/assessment/feedback',{method:'POST',cookie:a,body:{...feedback,attemptId:aid,consent:false}})).status,400);
  assert.equal((await call('/api/assessment/feedback',{method:'POST',cookie:a,body:{...feedback,attemptId:aid,comments:'a'.repeat(2001)}})).status,400);
});
await test('F02','Concurrent feedback and replays preserve the original response','Three parallel submissions yield one feedback record; scores unchanged',async()=>{
  const before=await fingerprint();const rs=await Promise.all([1,2,3].map(()=>call('/api/assessment/feedback',{method:'POST',cookie:a,body:{...feedback,attemptId:aid}})));assert(rs.every(r=>r.status===200));assert.equal((await pool.query('select count(*)::int as n from assessment_feedback where attempt_id=$1',[aid])).rows[0].n,1);assert.equal(await fingerprint(),before);
});
await test('N02','CSRF rejects absent, unrelated, suffix-spoofed and null origins','403 before mutation; exact configured origin succeeds elsewhere',async()=>{
  const before=await fingerprint();for(const origin of ['', 'https://evil.example',base+'.evil.example','null'])assert.equal((await call('/api/assessment/consent',{method:'POST',cookie:a,origin,body:{decision:true,idempotencyKey:randomUUID()}})).status,403);assert.equal(await fingerprint(),before);
});
await test('N04','JSON media type, malformed input and streamed byte limit','415 for text/plain; 400 malformed; 413 above 64 KiB',async()=>{
  const statuses=[];statuses.push((await call('/api/assessment/submit',{method:'POST',body:{attemptId:randomUUID()},type:'text/plain'})).status);statuses.push((await call('/api/auth/login',{method:'POST',raw:true,body:'{'})).status);statuses.push((await call('/api/auth/login',{method:'POST',body:{value:'x'.repeat(65536)}})).status);assert.deepEqual(statuses,[415,400,413]);return {statuses};
});
await test('A07','Expired session rejection using isolated timestamps','Expired token denied; fixed expiry not extended by access',async()=>{
  const before=(await pool.query('select expires_at from sessions where token_hash=$1',[tokenHash(n2)])).rows[0].expires_at;await pool.query("update sessions set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where token_hash=$1",[tokenHash(n2)]);assert.equal((await call('/api/assessment/consent',{method:'POST',cookie:n2,body:{decision:true,idempotencyKey:randomUUID()}})).status,401);const x=(await pool.query('select expires_at from sessions where token_hash=$1',[tokenHash(a)])).rows[0].expires_at;await call('/en/home',{cookie:a});const y=(await pool.query('select expires_at from sessions where token_hash=$1',[tokenHash(a)])).rows[0].expires_at;assert.equal(x.toISOString(),y.toISOString());assert(before);
});
await test('A08','Logout revokes a registered token and expires cookie','200 logout; old token rejected',async()=>{
  const r=await call('/api/auth/logout',{method:'POST',cookie:b});assert.equal(r.status,200);assert((await pool.query('select revoked_at from sessions where token_hash=$1',[tokenHash(b)])).rows[0].revoked_at);assert.equal((await call('/api/assessment/consent',{method:'POST',cookie:b,body:{decision:true,idempotencyKey:randomUUID()}})).status,401);
});
const adminPassword=randomBytes(20).toString('hex');const newPassword=randomBytes(20).toString('hex');
await test('A10','Existing administrator forced password change and older-session revocation','Bootstrap restricted; wrong/reused password denied; valid change rotates all sessions',async()=>{
  const passwordHash=await hash(adminPassword,{algorithm:2,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32});await pool.query("insert into accounts(normalized_username,username,password_hash,role,must_change_password) values ('audit_admin','audit_admin',$1,'admin',true)",[passwordHash]);
  const login=await call('/api/auth/admin-login',{method:'POST',body:{locale:'en',username:'audit_admin',password:adminPassword}});assert.equal(login.status,200);admin=login.cookie;assert.equal((await call('/api/admin/exports/participants',{cookie:admin})).status,401);assert.equal((await call('/en/admin',{cookie:admin})).status,307);
  assert.equal((await call('/api/auth/admin-password',{method:'POST',cookie:admin,body:{locale:'en',currentPassword:'wrong-password',newPassword,confirmPassword:newPassword}})).status,401);
  assert.equal((await call('/api/auth/admin-password',{method:'POST',cookie:admin,body:{locale:'en',currentPassword:adminPassword,newPassword:adminPassword,confirmPassword:adminPassword}})).status,400);
  const old=admin;const changed=await call('/api/auth/admin-password',{method:'POST',cookie:admin,body:{locale:'en',currentPassword:adminPassword,newPassword,confirmPassword:newPassword}});assert.equal(changed.status,200);admin=changed.cookie;assert.notEqual(old,admin);assert.equal((await call('/api/admin/exports/participants',{cookie:old})).status,401);assert.equal((await call('/en/admin',{cookie:admin})).status,200);
});
await test('Z04','Admin operations allowed while registered and anonymous callers denied','Admin pages 200; participant/anonymous API 401; denied deletes preserve rows',async()=>{
  for(const route of ['/en/admin/participants','/en/admin/assessments','/en/admin/scenario-analytics','/en/admin/feedbacks','/en/admin/import-export'])assert.equal((await call(route,{cookie:admin})).status,200);
  pid=(await pool.query("select p.id from participants p join accounts a on a.id=p.account_id where a.normalized_username='audit_a'")).rows[0].id;
  for(const cookie of [a,n1]){const before=await count('participants');assert.equal((await call('/api/admin/exports/participants',{cookie})).status,401);assert.equal((await call('/api/admin/imports/preview',{method:'POST',cookie,body:{}})).status,401);assert.equal((await call('/api/admin/imports/confirm',{method:'POST',cookie,body:{}})).status,401);assert.equal((await call(`/api/admin/participants/${pid}`,{method:'DELETE',cookie})).status,401);assert.equal(await count('participants'),before);}
});
await test('F03','Stored comments render escaped in admin analytics and scores/counts remain independent','HTML encoded; count=1; assessment still 42',async()=>{
  const r=await call('/en/admin/feedbacks',{cookie:admin});assert.equal(r.status,200);assert(!r.text.includes('<script>alert(1)</script>'));assert(r.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.equal(await count('assessment_feedback'),1);assert.equal((await pool.query('select total_score from assessment_attempts where id=$1',[aid])).rows[0].total_score,42);
});
await test('N01','Stored display-name XSS and SQL payloads are encoded/parameterized','Display name escaped; injected username fails validation; tables unchanged',async()=>{
  const r=await call('/en/home',{cookie:a});assert.equal(r.status,200);assert(!r.text.includes('<img src=x onerror=alert(1)>'));assert(r.text.includes('&lt;img'));const before=await count('accounts');assert.equal((await call('/api/auth/login',{method:'POST',body:{locale:'en',username:"' OR 1=1 --",password:'invalid-password'}})).status,400);assert.equal(await count('accounts'),before);
});
await test('Z05','All exports restricted and valid formats use private no-store; synthetic admin deletion works','Admin CSV/XLSX/PDF 200; no credentials; delete removes synthetic participant only',async()=>{
  for(const route of ['/api/admin/exports/participants','/api/admin/exports/assessments','/api/admin/exports/risk-distribution','/api/admin/exports/scenario-analytics','/api/admin/exports/participant-responses?format=xlsx','/api/admin/exports/participant-responses?format=pdf']){const r=await call(route,{cookie:admin});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private.*no-store/);assert(!/password_hash|token_hash|SESSION_SECRET/.test(r.text));}
  const disposable=(await pool.query("select p.id from participants p join accounts a on a.id=p.account_id where a.normalized_username='audit_race'")).rows[0].id;const before=await count('participants');assert.equal((await call(`/api/admin/participants/${disposable}`,{method:'DELETE',cookie:admin})).status,200);assert.equal(await count('participants'),before-1);
});
await pool.end();
await fs.writeFile(`security-remediation/20261109/http-${phase}.json`,JSON.stringify({phase,command:`node security-audit/http-tests.mjs ${phase}`,isolation:identity,checks:evidence},null,2));
console.log(JSON.stringify({phase,checks:evidence.length,passed:evidence.filter(e=>e.status==='PASS').length,failed:evidence.filter(e=>e.status==='FAIL').map(e=>({id:e.id,observed:e.observed})),requests:requests.length}));


