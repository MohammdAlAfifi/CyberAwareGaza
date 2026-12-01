import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { Pool } from 'pg';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DIRECT_DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DIRECT_DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
const username='browser_admin_'+randomBytes(5).toString('hex'),password=randomBytes(18).toString('hex');
await pool.query("insert into accounts(normalized_username,username,password_hash,role)values($1,$1,$2,'admin')",[username,await hash(password,{algorithm:2,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32})]);
t.testAdmin={username,password};await fs.writeFile('tmp/remediation-20261109b/target.json',JSON.stringify(t));await pool.query('truncate rate_limits');await pool.end();
// Origin-only adaptations to the existing inspected browser suites. Original
// tests remain unchanged and no persistence mocking is introduced here.
const testDir=t.lab+'/e2e';await fs.mkdir(testDir,{recursive:true});
for(const name of ['src','components'])await fs.symlink(process.cwd()+'/'+name,t.lab+'/'+name,'junction').catch(e=>{if(e.code!=='EEXIST')throw e;});
for(const file of await fs.readdir('e2e')){if(!file.endsWith('.spec.ts'))continue;let s=await fs.readFile('e2e/'+file,'utf8');s=s.replaceAll('http://127.0.0.1:3000',t.baseURL).replaceAll('http://localhost:3000',t.baseURL);await fs.writeFile(testDir+'/'+file,s);}
console.log('Browser suite copied; hard-coded origins changed only to verified loopback test origin. Fresh synthetic admin configured.');
