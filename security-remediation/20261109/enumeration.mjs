import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
await pool.query('truncate rate_limits');
const username='enumeration_'+randomBytes(6).toString('hex'),password=randomBytes(16).toString('hex'),observations=[];
const before=(await pool.query('select count(*)::int as n from accounts')).rows[0].n;
for(let i=0;i<6;i++){
 const response=await fetch(t.baseURL+'/api/auth/signup',{method:'POST',headers:{origin:t.baseURL,'content-type':'application/json'},body:JSON.stringify({locale:'en',username,displayName:'',password,confirmPassword:password}),redirect:'manual'});
 const body=await response.json();const cookie=response.headers.getSetCookie().find(x=>x.startsWith('cag_session='))?.split(';')[0];
 let dashboardStatus,location;
 const dashboard=await fetch(t.baseURL+'/en/home',{headers:cookie?{cookie}:{},redirect:'manual'});dashboardStatus=dashboard.status;location=dashboard.headers.get('location');await dashboard.arrayBuffer();
 observations.push({attempt:i+1,status:response.status,code:body.code,ok:body.ok,sessionCookieIssued:!!cookie,apiLocation:response.headers.get('location'),dashboardStatus,dashboardLocation:location});
}
assert.deepEqual(observations.map(x=>x.status),[200,409,409,409,409,429]);assert.equal((await pool.query('select count(*)::int as n from accounts')).rows[0].n,before+1);
const result={timestamp:new Date().toISOString(),disposition:'MITIGATED, NOT ELIMINATED',observations,rateLimit:'5 signup attempts per client address per 15 minutes, backed by PostgreSQL; trusted hosting proxy must overwrite forwarded client address. Distributed clients remain a limitation.',remainingRisk:'Success sets an authenticated cookie and grants dashboard access; existing username does neither. Status/wording normalization alone cannot hide this.',workflowProposal:'Smallest structural change: assign a server-generated unpredictable unique login identifier at signup (retain display name), show it as the new login credential, and preserve immediate sign-in. Remove claimant-selected unique-username lookup from public registration. Existing username logins and historical records remain supported. Requires bilingual registration/login copy and recovery/usability decision; not implemented without workflow review.'};
await pool.end();await fs.writeFile('security-remediation/20261109/enumeration-result.json',JSON.stringify(result,null,2));console.log({disposition:result.disposition,statuses:observations.map(x=>x.status),cookies:observations.map(x=>x.sessionCookieIssued)});
