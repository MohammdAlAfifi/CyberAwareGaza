import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomBytes,createHmac } from 'node:crypto';
import { Pool } from 'pg';
const label=process.argv[2],t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
const observations=[];
for(const username of ['audit_a','audit_admin']){const row=(await pool.query('select a.id,p.id as participant_id from accounts a left join participants p on p.account_id=a.id where a.normalized_username=$1',[username])).rows[0];const token=randomBytes(32).toString('base64url');await pool.query("insert into sessions(token_hash,kind,account_id,participant_id,expires_at)values($1,'account',$2,$3,now()+interval '1 hour')",[createHmac('sha256',t.env.SESSION_SECRET).update(token).digest('hex'),row.id,row.participant_id]);
 for(const route of username==='audit_a'?['/en/home','/api/participants/'+(await pool.query('select public_code from participants where id=$1',[row.participant_id])).rows[0].public_code]:['/en/admin','/api/admin/exports/participants']){const r=await fetch(t.baseURL+route,{headers:{cookie:'cag_session='+token}});await r.arrayBuffer();assert.equal(r.status,200);const connections=(await pool.query("select application_name,usename,state,count(*)::int as count from pg_stat_activity where datname=current_database() and application_name='cyberawaregaza-web' group by 1,2,3 order by 1,2,3")).rows;observations.push({route,connections,totalConnections:connections.reduce((n,x)=>n+x.count,0)});}}
await pool.end();await fs.writeFile('security-remediation/20261109/connections-'+label+'.json',JSON.stringify({timestamp:new Date().toISOString(),label,observations},null,2));console.log(observations);
