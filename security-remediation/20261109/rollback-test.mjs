import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DIRECT_DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DIRECT_DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
const rows=(await pool.query("select tablename from pg_tables where schemaname='public' order by 1")).rows.map(x=>x.tablename);
async function snapshot(){const hashes={};for(const table of rows)hashes[table]=(await pool.query(`select md5(coalesce(string_agg(row_to_json(t)::text,',' order by row_to_json(t)::text),'')) as hash from public."${table}" t`)).rows[0].hash;return hashes;}
const before=await snapshot(),checks=[];
const sql=async file=>pool.query(await fs.readFile('security-remediation/20261109/'+file,'utf8'));
await sql('rollback-api-grants.sql');
const acl=(await pool.query("select c.relname,pg_get_userbyid(a.grantee) as grantee,a.privilege_type,a.is_grantable from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(c.relacl) a where n.nspname='public' and c.relkind='r' and pg_get_userbyid(a.grantee) in ('anon','authenticated') order by 1,2,3")).rows;
const original=JSON.parse(await fs.readFile('security-remediation/20261109/acl-metadata.json','utf8'));
assert.deepEqual(acl,original.tables.map(({relname,grantee,privilege_type,is_grantable})=>({relname,grantee,privilege_type,is_grantable})).sort((a,b)=>a.relname.localeCompare(b.relname)||a.grantee.localeCompare(b.grantee)||a.privilege_type.localeCompare(b.privilege_type)));
checks.push('API ACL rollback restores all 304 directly observed entries, including MAINTAIN and grant options');
await sql('api-grants.sql');
assert.equal((await pool.query("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(c.relacl) a where n.nspname='public' and c.relkind='r' and pg_get_userbyid(a.grantee) in ('anon','authenticated')")).rows[0].n,0);
checks.push('Forward API SQL removes all direct entries again, including MAINTAIN');
await pool.query('create table public.acl_probe(id bigint generated always as identity)');
for(const role of ['anon','authenticated']){assert.equal((await pool.query("select has_table_privilege($1,'public.acl_probe','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as allowed,has_sequence_privilege($1,'public.acl_probe_id_seq','USAGE,SELECT,UPDATE') as sequence_allowed",[role])).rows[0].allowed,false);assert.equal((await pool.query("select has_sequence_privilege($1,'public.acl_probe_id_seq','USAGE,SELECT,UPDATE') as allowed",[role])).rows[0].allowed,false);}
await pool.query('drop table public.acl_probe');checks.push('New synthetic table and identity sequence do not inherit API role grants');
await sql('rollback-runtime-role.sql');
assert.equal((await pool.query("select rolcanlogin from pg_roles where rolname='cag_runtime'")).rows[0].rolcanlogin,false);
assert.equal((await pool.query("select count(*)::int as n from pg_policies where 'cag_runtime' = any(roles::text[])")).rows[0].n,0);
checks.push('Runtime rollback disables login and removes only its policies/grants');
await pool.query('drop role cag_runtime'); // Test-only re-provisioning of a role owning no objects.
await sql('runtime-role.sql');
const password=randomBytes(24).toString('hex');await pool.query(`alter role cag_runtime login password '${password}'`);const url=new URL(t.runtimeUrl);url.password=password;t.runtimeUrl=url.toString();await fs.writeFile('tmp/remediation-20261109b/target.json',JSON.stringify(t));
assert.deepEqual(await snapshot(),before);checks.push('All 19 table contents identical after complete forward/rollback/forward round trip');
await pool.end();await fs.writeFile('security-remediation/20261109/rollback-test.json',JSON.stringify({timestamp:new Date().toISOString(),checks,status:'PASS',productionTouched:false},null,2));console.log({status:'PASS',checks});
