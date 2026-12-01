import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.runtimeUrl).hostname,'127.0.0.1');assert.equal(new URL(t.runtimeUrl).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.runtimeUrl,max:1}),checks=[];
assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
const role=(await pool.query('select rolsuper,rolinherit,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication from pg_roles where rolname=current_user')).rows[0];assert(Object.values(role).every(v=>v===false));checks.push('No elevated attributes or inheritance');
assert.equal((await pool.query("select count(*)::int as n from pg_class where relnamespace='public'::regnamespace and pg_get_userbyid(relowner)=current_user")).rows[0].n,0);checks.push('Owns no application objects');
const denied=['truncate participants','alter table participants disable row level security','alter table participants add column unsafe text','create role unsafe','create database unsafe','create table public.unsafe(id int)',"update content_versions set label='unsafe'",'select * from admin_audit','delete from admin_audit','select * from scoring_revision_audit'];
for(const sql of denied){try{await pool.query(sql);assert.fail('Unexpected permission');}catch(e){assert.equal(e.code,'42501');checks.push({denied:sql,status:'PASS',sqlstate:e.code});}}
const acl=(await pool.query("select c.relname,has_table_privilege(current_user,c.oid,'TRUNCATE') as truncate,has_table_privilege(current_user,c.oid,'MAINTAIN') as maintain,has_table_privilege(current_user,c.oid,'REFERENCES') as references,has_table_privilege(current_user,c.oid,'TRIGGER') as trigger from pg_class c where relnamespace='public'::regnamespace and relkind='r'")).rows;assert(acl.every(r=>!r.truncate&&!r.maintain&&!r.references&&!r.trigger));checks.push('TRUNCATE/MAINTAIN/REFERENCES/TRIGGER absent on all 19 tables');
const policies=(await pool.query("select tablename,policyname,roles::text[] as roles,cmd from pg_policies where schemaname='public' order by tablename,policyname")).rows;assert(policies.every(p=>p.roles.length===1&&p.roles[0]==='cag_runtime'));checks.push('Every added policy is scoped only to trusted cag_runtime');
await pool.end();const sqlHash=createHash('sha256').update(await fs.readFile('security-remediation/20261109/runtime-role.sql')).digest('hex');const result={timestamp:new Date().toISOString(),status:'PASS',role,runtimeSqlSha256:sqlHash,checks,tablePrivileges:acl,policies};await fs.writeFile('security-remediation/20261109/final-role-verification.json',JSON.stringify(result,null,2));console.log({status:'PASS',checks:checks.length,policies:policies.length});
