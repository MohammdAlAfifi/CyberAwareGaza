// Production READ-ONLY export only. Never restores to any supplied remote URL.
import fs from 'node:fs/promises';
import { createWriteStream, createReadStream, readFileSync } from 'node:fs';
import { parseEnv, promisify } from 'node:util';
import { spawn, execFile } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { createCipheriv, randomBytes, createHash } from 'node:crypto';
import { Pool } from 'pg';
const exec=promisify(execFile),local=parseEnv(readFileSync('.env.local','utf8'));
const base='D:/CyberGaza_Backups',stamp=new Date().toISOString().replace(/[:.]/g,'-'),dir=base+'/'+stamp;
const recovery='C:/Users/OMEN/AppData/Local/CyberGazaRecovery';
const binary=process.cwd()+'/tmp/pg-backup-tools/pgsql/bin/';
const u=new URL(local.DIRECT_DATABASE_URL??local.DATABASE_URL),r=new URL(local.DATABASE_URL);
if(u.hostname!==r.hostname||u.pathname!==r.pathname||u.username!==r.username)throw Error('Backup target differs from user-confirmed runtime target; requires independent project identity check');
const key=randomBytes(32);
async function restrict(p){await exec('icacls.exe',[p,'/inheritance:r','/grant:r','OMEN:(OI)(CI)F','SYSTEM:(OI)(CI)F'],{windowsHide:true});}
await fs.mkdir(base,{recursive:true});await restrict(base);
await fs.mkdir(recovery,{recursive:true});await restrict(recovery);
await fs.mkdir(dir,{recursive:false});await restrict(dir);
const keyPath=recovery+'/'+stamp+'.key';await fs.writeFile(keyPath,key,{flag:'wx'});
const encryption={algorithm:'AES-256-GCM',format:'12-byte IV, ciphertext, 16-byte authentication tag',keyStorage:'separate restricted directory; never embedded in scripts or reports'};
async function encrypted(name,source){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv),file=dir+'/'+name+'.enc';await fs.writeFile(file,iv,{flag:'wx'});await pipeline(source,cipher,createWriteStream(file,{flags:'a'}));await fs.appendFile(file,cipher.getAuthTag());return file;}
async function encryptJson(name,value){return encrypted(name,(await import('node:stream')).Readable.from([JSON.stringify(value,null,2)]));}
const pgEnv={...process.env,PGHOST:u.hostname,PGPORT:u.port||'5432',PGDATABASE:decodeURIComponent(u.pathname.slice(1)),PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:'verify-full',PGSSLROOTCERT:local.SUPABASE_CA_CERT_PATH,PGCONNECT_TIMEOUT:'15',PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=3000',PGAPPNAME:'cyberawaregaza-readonly-backup'};
const pool=new Pool({connectionString:u.toString(),max:1,ssl:{rejectUnauthorized:true,ca:readFileSync(local.SUPABASE_CA_CERT_PATH)},connectionTimeoutMillis:15000,options:'-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=3000',application_name:'cyberawaregaza-backup-snapshot'});
const report={timestamp:new Date().toISOString(),productionIdentity:{projectId:'prj_A76Hivtz0VzWfGyMof11TMnJzyPr',method:'User personally verified Production DATABASE_URL equals local .env.local DATABASE_URL; not independently verified via hosting API'},location:dir,encryption,remoteMutations:false,artifacts:[]};
let c;
try{
 c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const snapshot=(await c.query('select pg_export_snapshot() as id,clock_timestamp() as time,current_database() as database,version() as version')).rows[0];
 report.snapshotTime=snapshot.time; report.serverVersion=snapshot.version;
 const schemas=(await c.query("select nspname from pg_namespace where nspname not like 'pg_%' and nspname <> 'information_schema' order by 1")).rows.map(x=>x.nspname);
 const included=schemas.filter(s=>['public','drizzle'].includes(s));report.includedSchemas=included;report.excludedSchemas=schemas.filter(s=>!included.includes(s));
 report.storage='Storage binary objects are outside a PostgreSQL logical dump. Managed storage/auth/vault/realtime schemas excluded; separate provider recovery/export is required. No Storage credentials or objects downloaded.';
 const tables=(await c.query("select tablename from pg_tables where schemaname='public' order by 1")).rows.map(x=>x.tablename);
 const counts={};for(const t of tables)counts[t]=String((await c.query('select count(*) from public."'+t.replaceAll('"','""')+'"')).rows[0].count);
 const sequences=(await c.query("select * from pg_sequences where schemaname='public'")).rows;
 const metadata={snapshot,counts,sequences,schemas};
 for(const [name,sql]of Object.entries({constraints:"select conname,conrelid::regclass::text as table_name,pg_get_constraintdef(oid) as definition,convalidated from pg_constraint where connamespace='public'::regnamespace order by conrelid::regclass::text,conname",indexes:"select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname",policies:"select * from pg_policies where schemaname='public' order by tablename,policyname",roles:"select rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil,rolconfig from pg_roles order by rolname",memberships:"select pg_get_userbyid(roleid) as role,pg_get_userbyid(member) as member,admin_option,inherit_option,set_option from pg_auth_members order by 1,2",roleSettings:"select setdatabase,setrole,setconfig from pg_db_role_setting",grants:"select grantee,table_name,privilege_type from information_schema.role_table_grants where table_schema='public' order by 1,2,3",defaults:"select pg_get_userbyid(defaclrole) as owner,defaclnamespace::regnamespace::text as schema,defaclobjtype,defaclacl::text from pg_default_acl order by 1,2,3",functions:"select proname,pg_get_functiondef(oid) as definition from pg_proc where pronamespace='public'::regnamespace order by 1",triggers:"select tgname,pg_get_triggerdef(oid) as definition from pg_trigger where tgrelid in (select oid from pg_class where relnamespace='public'::regnamespace) and not tgisinternal order by 1"}))metadata[name]=(await c.query(sql)).rows;
 const args=['--format=custom','--compress=6','--no-password','--lock-wait-timeout=3000','--snapshot='+snapshot.id,'--large-objects',...included.map(s=>'--schema='+s)];
 const child=spawn(binary+'pg_dump.exe',args,{env:pgEnv,windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='';child.stderr.on('data',b=>stderr+=b);
 const exited=new Promise(resolve=>child.on('exit',resolve));
 const file=await encrypted('application.pgdump',child.stdout);const code=await exited;
 if(code!==0)throw Error('pg_dump failed: '+stderr.replaceAll(pgEnv.PGPASSWORD,'[REDACTED]').replaceAll(local.DATABASE_URL,'[REDACTED]'));
 await encryptJson('snapshot-and-role-metadata.json',metadata);
 report.dumpWarnings=stderr; report.applicationTables=tables.length;report.sequences=sequences.length;report.roleDefinitions='Captured accessible role attributes/configuration and memberships without passwords in encrypted metadata; managed role recreation must be reviewed, never replayed blindly.';
 report.dumpVersion=(await exec(binary+'pg_dump.exe',['--version'])).stdout.trim();report.restoreVersion=(await exec(binary+'pg_restore.exe',['--version'])).stdout.trim();
 await c.query('COMMIT');c.release();c=null;
 for(const name of await fs.readdir(dir)){const hash=createHash('sha256');for await(const b of createReadStream(dir+'/'+name))hash.update(b);report.artifacts.push({name,bytes:(await fs.stat(dir+'/'+name)).size,sha256:hash.digest('hex')});}
 report.status='ENCRYPTED BACKUP CREATED; RESTORE PENDING';
 // Only ignored local state contains recovery-key location. No key is printed.
 await fs.writeFile('tmp/remediation-20261109b/backup-target.json',JSON.stringify({dir,keyPath,report}));
 await fs.writeFile('security-remediation/20261109/backup-result.json',JSON.stringify(report,null,2));console.log({status:report.status,location:dir,snapshotTime:report.snapshotTime,artifacts:report.artifacts});
}catch(e){if(c){await c.query('ROLLBACK').catch(()=>{});c.release();}report.status='BLOCKED';report.reason=e.message;await fs.writeFile('security-remediation/20261109/backup-result.json',JSON.stringify(report,null,2));console.log({status:report.status,reason:report.reason});process.exitCode=1;}finally{await pool.end();key.fill(0);}
