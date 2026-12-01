import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
const out=new URL('./',import.meta.url),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DIRECT_DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DIRECT_DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
// Simulate the observed Supabase application-table grants in this synthetic DB.
await pool.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; GRANT ALL ON ALL TABLES IN SCHEMA public TO anon,authenticated');
await pool.query(await fs.readFile(new URL('runtime-role.sql',out),'utf8'));
const password=randomBytes(24).toString('hex');await pool.query(`ALTER ROLE cag_runtime LOGIN PASSWORD '${password}'`);
const runtimeUrl=new URL(t.env.DATABASE_URL);runtimeUrl.username='cag_runtime';runtimeUrl.password=password;
const runtime=new Pool({connectionString:runtimeUrl.toString(),max:1});
const report={timestamp:new Date().toISOString(),policy:'Trusted server runtime, non-owning, role-scoped command policies. Participant/admin authorization remains enforced in server DAL. No direct Data API end-user privileges.',checks:[]};
const check=(name,passed,details)=>{assert(passed,name);report.checks.push({name,status:'PASS',details});};
const identity=(await runtime.query('select r.rolsuper,r.rolinherit,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolreplication from pg_roles r where rolname=current_user')).rows[0];check('No elevated role attributes',Object.values(identity).every(v=>v===false),identity);
check('Owns no tables',(await runtime.query("select count(*)::int as n from pg_class where relnamespace='public'::regnamespace and pg_get_userbyid(relowner)=current_user")).rows[0].n===0);
check('No memberships',(await runtime.query('select count(*)::int as n from pg_auth_members where member=(select oid from pg_roles where rolname=current_user)')).rows[0].n===0);
check('Permitted reads work under RLS',(await runtime.query('select count(*)::int as n from participants')).rows[0].n>0);
const denialSql=[['TRUNCATE','truncate participants'],['DDL','alter table participants add column unsafe text'],['role creation','create role unsafe'],['database creation','create database unsafe'],['RLS modification','alter table participants disable row level security'],['content modification',"update content_versions set label='unsafe'"],['audit mutation',"delete from admin_audit"],['maintenance score audit','select * from scoring_revision_audit'],['schema creation','create table public.unsafe(id int)']];
for(const [name,sql]of denialSql){try{await runtime.query(sql);throw Error('Unexpected permission: '+name);}catch(e){check('Denied '+name,e.code==='42501',e.code);}}
const before=(await pool.query('select count(*)::int as n from participants')).rows[0].n;
const c=await pool.connect();for(const role of ['anon','authenticated']){await c.query('begin');await c.query('set local role '+role);check(role+' cannot read rows under existing RLS',(await c.query('select count(*)::int as n from participants')).rows[0].n===0);await c.query('rollback');}c.release();
await pool.query(await fs.readFile(new URL('api-grants.sql',out),'utf8'));
for(const role of ['anon','authenticated']){check(role+' has no app-table ACLs',(await pool.query("select count(*)::int as n from information_schema.role_table_grants where table_schema='public' and grantee=$1",[role])).rows[0].n===0);const c=await pool.connect();await c.query('begin');await c.query('set local role '+role);try{await c.query('truncate participants');throw Error('Unexpected truncate');}catch(e){check(role+' cannot truncate after removal',e.code==='42501',e.code);}finally{await c.query('rollback');c.release();}}
check('Denied operations left participants unchanged',(await pool.query('select count(*)::int as n from participants')).rows[0].n===before);
check('RLS remains enabled',(await pool.query("select bool_and(relrowsecurity and not relforcerowsecurity) as ok from pg_class where relnamespace='public'::regnamespace and relkind='r'")).rows[0].ok===true);
t.runtimeUrl=runtimeUrl.toString();await fs.writeFile('tmp/remediation-20261109b/target.json',JSON.stringify(t));
await runtime.end();await pool.end();await fs.writeFile(new URL('runtime-role-test.json',out),JSON.stringify(report,null,2));console.log({checks:report.checks.length,status:'PASS'});
