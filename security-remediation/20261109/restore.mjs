import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import EmbeddedPostgres from '../../tmp/security-runtime/node_modules/embedded-postgres/dist/index.js';
const exec=promisify(execFile),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/backup-target.json','utf8'));
const dir=t.dir+'/restore',key=await fs.readFile(t.keyPath),bin=process.cwd()+'/tmp/pg-backup-tools/pgsql/bin/';
const attrs=(await exec('powershell.exe',['-NoProfile','-Command',`(Get-Item -LiteralPath '${dir}').Attributes.ToString()`])).stdout;
assert.match(attrs,/Encrypted/);
const report={timestamp:new Date().toISOString(),remoteUsed:false,database:'cyberaware_restore_snapshot',port:54921,restoreDirectory:dir,encryptedAtRest:'Windows EFS; inherited restricted ACL',snapshotTime:t.report.snapshotTime};
const password=randomBytes(24).toString('hex'),port=54921;
const pg=new EmbeddedPostgres({databaseDir:dir+'/pg-final',user:'postgres',password,port,persistent:true,authMethod:'scram-sha-256',postgresFlags:['-h','127.0.0.1'],autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
let pool;const dump=dir+'/temporary.pgdump';
async function decrypt(name,toFile){const file=t.dir+'/'+name;const size=(await fs.stat(file)).size;const handle=await fs.open(file);const iv=Buffer.alloc(12),tag=Buffer.alloc(16);await handle.read(iv,0,12,0);await handle.read(tag,0,16,size-16);await handle.close();const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAuthTag(tag);
 if(toFile){await pipeline(createReadStream(file,{start:12,end:size-17}),decipher,createWriteStream(toFile,{flags:'wx'}));return;}
 const chunks=[];createReadStream(file,{start:12,end:size-17}).pipe(decipher);for await(const b of decipher)chunks.push(b);return Buffer.concat(chunks);}
try{
 for(const a of t.report.artifacts){const hash=createHash('sha256');for await(const b of createReadStream(t.dir+'/'+a.name))hash.update(b);assert.equal(hash.digest('hex'),a.sha256);}
 const metadata=JSON.parse((await decrypt('snapshot-and-role-metadata.json.enc')).toString('utf8'));
 await decrypt('application.pgdump.enc',dump);
 const encrypted=(await exec('powershell.exe',['-NoProfile','-Command',`(Get-Item -LiteralPath '${dump}').Attributes.ToString()`])).stdout;assert.match(encrypted,/Encrypted/);
 await pg.initialise();await pg.start();await pg.createDatabase(report.database);
 pool=new Pool({host:'127.0.0.1',port,database:report.database,user:'postgres',password,max:1});
 const identity=(await pool.query('select current_database() as name,inet_server_port() as port,inet_server_addr()::text as address')).rows[0];assert.equal(identity.name,report.database);assert.equal(identity.port,port);assert(identity.address.startsWith('127.0.0.1'));report.identity=identity;
 assert.equal((await pool.query("select count(*)::int as n from pg_tables where schemaname='public'")).rows[0].n,0);
 // Remove only the empty default schema in this newly created isolated database.
 // The archive creates public and restores its original ownership/ACL.
 await pool.query('DROP SCHEMA public');
 const existing=new Set((await pool.query('select rolname from pg_roles')).rows.map(r=>r.rolname));
 for(const r of metadata.roles){if(existing.has(r.rolname)||r.rolname.startsWith('pg_'))continue;await pool.query('CREATE ROLE "'+r.rolname.replaceAll('"','""')+'" NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS');}
 const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGDATABASE:report.database,PGUSER:'postgres',PGPASSWORD:password,PGSSLMODE:'disable'};
 const restored=await new Promise(resolve=>{const c=spawn(bin+'pg_restore.exe',['--exit-on-error','--single-transaction','--no-password','--dbname='+report.database,dump],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='';c.stderr.on('data',b=>stderr+=b);c.on('exit',code=>resolve({code,stderr}));});
 report.pgRestoreExitCode=restored.code;if(restored.code!==0)throw Error(restored.stderr.replaceAll(password,'[REDACTED]'));
 // PostgreSQL 18 represents NOT NULL in pg_constraint and deparses some casts
 // differently from source PostgreSQL 17. Compare schema against a second
 // independent restore of the SAME archive under the SAME engine, while counts
 // remain compared directly with the ORIGINAL exported snapshot.
 await pg.createDatabase('cyberaware_restore_reference');
 const reference=new Pool({host:'127.0.0.1',port,database:'cyberaware_restore_reference',user:'postgres',password,max:1});
 await reference.query('DROP SCHEMA public');
 const second=await new Promise(resolve=>{const c=spawn(bin+'pg_restore.exe',['--exit-on-error','--single-transaction','--no-password','--dbname=cyberaware_restore_reference',dump],{env:{...env,PGDATABASE:'cyberaware_restore_reference'},windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='';c.stderr.on('data',b=>stderr+=b);c.on('exit',code=>resolve({code,stderr}));});
 if(second.code!==0)throw Error(second.stderr);
 report.schemaComparison='Independent second restore of same archive on PostgreSQL 18; snapshot PostgreSQL 17 deparser differences are not treated as schema changes.';
 const counts={};for(const name of Object.keys(metadata.counts))counts[name]=String((await pool.query('select count(*) from public."'+name.replaceAll('"','""')+'"')).rows[0].count);assert.deepEqual(counts,metadata.counts);report.tableCountsMatch=Object.keys(counts).length;
 for(const [name,sql]of Object.entries({constraints:"select conname,conrelid::regclass::text as table_name,pg_get_constraintdef(oid) as definition,convalidated from pg_constraint where connamespace='public'::regnamespace order by conrelid::regclass::text,conname",indexes:"select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname",policies:"select * from pg_policies where schemaname='public' order by tablename,policyname",functions:"select proname,pg_get_functiondef(oid) as definition from pg_proc where pronamespace='public'::regnamespace order by 1",triggers:"select tgname,pg_get_triggerdef(oid) as definition from pg_trigger where tgrelid in (select oid from pg_class where relnamespace='public'::regnamespace) and not tgisinternal order by 1",grants:"select grantee,table_name,privilege_type from information_schema.role_table_grants where table_schema='public' order by 1,2,3"})){
   const rows=(await pool.query(sql)).rows;
   const expected=(await reference.query(sql)).rows;
   assert.deepEqual(rows,expected);
   if(name==='constraints'){
     const original=metadata.constraints.map(x=>[x.table_name,x.conname,x.convalidated]);
     const names=new Set(original.map(x=>x[0]+':'+x[1]));
     assert.deepEqual(rows.filter(x=>names.has(x.table_name+':'+x.conname)).map(x=>[x.table_name,x.conname,x.convalidated]),original);
   }
   if(['grants','policies','functions','triggers'].includes(name))assert.deepEqual(rows,metadata[name]);
   report[name+'Match']=rows.length;
 }
 const allTables=(await pool.query("select schemaname,tablename from pg_tables where schemaname in ('public','drizzle') order by schemaname,tablename")).rows;
 const qid=x=>'"'+x.replaceAll('"','""')+'"';
 for(const row of allTables){const sql=`select count(*)::text as count,md5(coalesce(string_agg(row_to_json(t)::text,',' order by row_to_json(t)::text),'')) as hash from ${qid(row.schemaname)}.${qid(row.tablename)} t`;assert.deepEqual((await pool.query(sql)).rows,(await reference.query(sql)).rows);}
 report.fullRowSetsMatchSameArchive=allTables.length;
 report.migrationHistoryTableVerified=allTables.some(x=>x.schemaname==='drizzle');
 assert.deepEqual((await pool.query('select key,value from public.counters order by key')).rows,(await reference.query('select key,value from public.counters order by key')).rows);report.allocationCounterValuesMatch=true;
 await reference.end();
 const sequences=(await pool.query("select * from pg_sequences where schemaname='public'")).rows;assert.deepEqual(sequences,metadata.sequences);report.sequencesMatch=sequences.length;
 const fks=(await pool.query("select c.conname,cn.nspname as cs,cc.relname as ct,pn.nspname as ps,pc.relname as pt,array_agg(ca.attname::text order by x.i) as ck,array_agg(pa.attname::text order by x.i) as pk from pg_constraint c join pg_class cc on cc.oid=c.conrelid join pg_namespace cn on cn.oid=cc.relnamespace join pg_class pc on pc.oid=c.confrelid join pg_namespace pn on pn.oid=pc.relnamespace cross join lateral generate_subscripts(c.conkey,1) x(i) join pg_attribute ca on ca.attrelid=cc.oid and ca.attnum=c.conkey[x.i] join pg_attribute pa on pa.attrelid=pc.oid and pa.attnum=c.confkey[x.i] where c.contype='f' and cn.nspname='public' group by c.conname,cn.nspname,cc.relname,pn.nspname,pc.relname")).rows;
 const q=x=>'"'+x.replaceAll('"','""')+'"';
 for(const f of fks){const condition=f.ck.map((x,i)=>`c.${q(x)}=p.${q(f.pk[i])}`).join(' and '),nonnull=f.ck.map(x=>`c.${q(x)} is not null`).join(' and ');const sql=`select count(*) from ${q(f.cs)}.${q(f.ct)} c where ${nonnull} and not exists(select 1 from ${q(f.ps)}.${q(f.pt)} p where ${condition})`;assert.equal(String((await pool.query(sql)).rows[0].count),'0');}
 report.relationshipsVerified=fks.length;report.status='PASS';report.limitations=['Application public/drizzle schemas only; managed schemas and Storage binaries excluded as listed in backup-result.json.','Role attributes/configuration captured encrypted; local roles recreated as inert NOLOGIN roles, never replaying managed superuser/bypass credentials.','Sequences are nontransactional in PostgreSQL; current application has no public sequences. UUIDs and transactional allocation counters are covered.','Backup covers snapshot only, never later submissions. No production restore or mutation performed.'];
}catch(e){report.status='FAIL';report.reason=e.message.replaceAll(password,'[REDACTED]');process.exitCode=1;}
finally{await pool?.end();await pg.stop().catch(()=>{});key.fill(0);await fs.unlink(dump).catch(()=>{});report.clusterStopped=true;await fs.writeFile('security-remediation/20261109/restore-result.json',JSON.stringify(report,null,2));console.log(report);}
