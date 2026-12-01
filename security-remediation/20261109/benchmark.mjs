import fs from 'node:fs/promises';
import { randomBytes,createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
const label=process.argv[2],compiler=process.argv[3]??'webpack',t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as db')).rows[0].db,'remediation_synthetic');
async function session(username){const row=(await pool.query('select a.id,p.id as participant_id from accounts a left join participants p on p.account_id=a.id where a.normalized_username=$1',[username])).rows[0];assert(row);const token=randomBytes(32).toString('base64url');await pool.query("insert into sessions(token_hash,kind,account_id,participant_id,expires_at) values($1,'account',$2,$3,now()+interval '1 hour')",[createHmac('sha256',t.env.SESSION_SECRET).update(token).digest('hex'),row.id,row.participant_id]);return 'cag_session='+token;}
const participant=await session('audit_a'),admin=await session('audit_admin');
const attempt=(await pool.query("select aa.id from assessment_attempts aa join participants p on p.id=aa.participant_id join accounts a on a.id=p.account_id where a.normalized_username='audit_a' and aa.status='completed' order by aa.id limit 1")).rows[0].id;
await pool.query('truncate rate_limits'); // Synthetic operational fixtures only.
const routes=[['landing','/en',null],['arabic','/ar',null],['dashboard','/en/home',participant],['results','/en/results/'+attempt,participant],['analytics','/en/admin',admin],['feedback-analytics','/ar/admin/feedbacks',admin],['csv-export','/api/admin/exports/participants',admin]];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function metrics(){await pause(200);return JSON.parse(await fs.readFile(t.lab+'/metrics.json','utf8'));}
async function request(route,cookie){const start=performance.now();const r=await fetch(t.baseURL+route,{headers:cookie?{cookie}:{}});await r.arrayBuffer();assert.equal(r.status,200);return performance.now()-start;}
const results=[];
for(const [name,route,cookie]of routes){for(let i=0;i<8;i++)await request(route,cookie);const before=await metrics(),latencies=[];for(let i=0;i<30;i++)latencies.push(await request(route,cookie));const after=await metrics();latencies.sort((a,b)=>a-b);results.push({name,samples:latencies.length,p50Ms:latencies[14],p95Ms:latencies[28],queries:after.queries-before.queries,queriesPerRequest:(after.queries-before.queries)/30,activeConnections:after.activeConnections,peakConnections:after.peakConnections});}
const concurrency=[];for(let i=0;i<10;i++){const start=performance.now();await Promise.all([request('/en/home',participant),request('/en/admin',admin),request('/ar',null)]);concurrency.push(performance.now()-start);}
const counts={};for(const table of ['participants','assessment_attempts','responses','assessment_feedback','import_batches','import_rows'])counts[table]=(await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n;
await pool.end();const report={timestamp:new Date().toISOString(),label,build:'isolated production, '+compiler,method:'8 warmups + 30 sequential samples per route; same loopback cluster, dataset counts checked; 10 batches of 3 parallel reads; identical aggregate instrumentation. Local measurements only, no production latency guarantee.',dataset:counts,results,concurrency3BatchMs:concurrency};await fs.writeFile('security-remediation/20261109/performance-'+label+'.json',JSON.stringify(report,null,2));console.log(results.map(r=>({name:r.name,p50:r.p50Ms,p95:r.p95Ms,queriesPerRequest:r.queriesPerRequest,connections:r.peakConnections})));
