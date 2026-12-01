import fs from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { parseEnv, promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Pool } from 'pg';

const out = new URL('./', import.meta.url);
const hash = b => createHash('sha256').update(b).digest('hex');
const local = parseEnv(readFileSync('.env.local', 'utf8'));
const exec = promisify(execFile);
const initial = { timestamp: new Date().toISOString(), baseline: 'f28cc1dcb3af60ca356deaf76367479b9c0e5f4b', head: (await exec('git',['rev-parse','HEAD'])).stdout.trim(), status: (await exec('git',['status','--short'])).stdout, preserved: {}, originalEvidence: {} };
for (const file of ['src/auth/http.ts', 'src/auth/http.test.ts']) initial.preserved[file] = hash(await fs.readFile(file));
async function walk(dir) { const list=[]; for (const x of await fs.readdir(dir,{withFileTypes:true})) { const p=dir+'/'+x.name; if(x.isDirectory()) list.push(...await walk(p)); else list.push(p); } return list; }
for (const file of await walk('security-audit')) initial.originalEvidence[file] = hash(await fs.readFile(file));
await fs.writeFile(new URL('initial.json',out),JSON.stringify(initial,null,2));
const identity = {timestamp:new Date().toISOString(), productionLinkVerified:false, localVercelProject:existsSync('.vercel/project.json'), vercelTokenPresent:!!process.env.VERCEL_TOKEN, configuredUrlsSameTarget: local.DATABASE_URL && local.DIRECT_DATABASE_URL ? (()=>{ const a=new URL(local.DATABASE_URL),b=new URL(local.DIRECT_DATABASE_URL); return {sameDatabase:a.pathname===b.pathname,sameHost:a.hostname===b.hostname}; })():null, reason:'No deployment control-plane evidence linking production DATABASE_URL to configured target. Public HTTP headers cannot establish database identity. No data dump attempted until target is verified.', backupStatus:'BLOCKED', backupLocation:null, checksum:null, restoreResult:'NOT ATTEMPTED; no verified production backup'};
await fs.writeFile(new URL('backup-identity.json',out),JSON.stringify(identity,null,2));
const result={timestamp:new Date().toISOString(),policy:'Metadata only; explicit read-only transaction; no participant rows. Credentials omitted.'};
const pool=new Pool({connectionString:local.DATABASE_URL,max:1,connectionTimeoutMillis:10000,query_timeout:12000,options:'-c default_transaction_read_only=on -c statement_timeout=12000',application_name:'cyberawaregaza-remediation-readonly',ssl:{rejectUnauthorized:true,...(local.SUPABASE_CA_CERT_PATH?{ca:readFileSync(local.SUPABASE_CA_CERT_PATH)}:{})}});
try {
 const c=await pool.connect(); await c.query('BEGIN READ ONLY');
 result.readOnly=(await c.query('show transaction_read_only')).rows;
 result.version=(await c.query('show server_version')).rows;
 result.tls={authorized:c.connection.stream.authorized,protocol:c.connection.stream.getProtocol?.()};
 const queries={
 role:'select rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolbypassrls,rolreplication from pg_roles where rolname=current_user',
 tables:"select c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner)=current_user as owned_by_runtime from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1",
 grants:"select grantee,table_name,privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','PUBLIC') order by 1,2,3",
 policies:"select tablename,roles,cmd,permissive,qual,with_check from pg_policies where schemaname='public' order by 1",
 memberships:"select pg_get_userbyid(roleid) as role,pg_get_userbyid(member) as member,admin_option,inherit_option,set_option from pg_auth_members where member in (select oid from pg_roles where rolname in (current_user,'anon','authenticated','authenticator')) order by 1,2",
 schemas:"select nspname,nspacl::text from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema' order by 1",
 functions:"select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,p.prosecdef,p.proacl::text,p.proconfig,pg_get_userbyid(p.proowner)=current_user as owned_by_runtime from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1,2",
 defaults:"select pg_get_userbyid(d.defaclrole) as owner,n.nspname,d.defaclobjtype,d.defaclacl::text from pg_default_acl d left join pg_namespace n on n.oid=d.defaclnamespace order by 1,2,3",
 sequences:"select sequence_name from information_schema.sequences where sequence_schema='public' order by 1",
 roleConfig:"select name,setting from pg_settings where name in ('row_security','pgrst.db_schemas','pgrst.db_extra_search_path','search_path')"
 };
 for(const [key,sql] of Object.entries(queries))result[key]=(await c.query(sql)).rows;
 await c.query('ROLLBACK');c.release();
}catch(e){result.error={code:e.code,message:String(e.message).replace(/postgres(?:ql)?:\/\/\S+/g,'[REDACTED]')};}finally{await pool.end();}
await fs.writeFile(new URL('database-metadata.json',out),JSON.stringify(result,null,2));
console.log({identity, metadata:result.error??{role:result.role,tables:result.tables?.length,grants:result.grants?.length,policies:result.policies?.length,functions:result.functions?.length}});
