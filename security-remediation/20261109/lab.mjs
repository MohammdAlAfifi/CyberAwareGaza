import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import EmbeddedPostgres from '../../tmp/security-runtime/node_modules/embedded-postgres/dist/index.js';

const root=process.cwd(), out=path.join(root,'security-remediation/20261109');
const lab=path.join(root,'tmp/remediation-20261109b'), appDir=path.join(lab,'app'), database='remediation_synthetic',port=54919;
const password=randomBytes(24).toString('hex');
const env={...process.env};
for(const key of Object.keys(env))if(/DATABASE|SUPABASE|SESSION_SECRET|PHASE\d|APP_ORIGINS|CSP_MODE/.test(key))delete env[key];
Object.assign(env,{DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/${database}`,DIRECT_DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/${database}`,SESSION_SECRET:randomBytes(32).toString('hex'),APP_ORIGINS:'http://127.0.0.1:3419',APP_TIMEZONE:'Asia/Hebron',ANONYMOUS_SESSION_HOURS:'24',REGISTERED_SESSION_DAYS:'30',NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'production'});
await fs.mkdir(lab,{recursive:false});
const pg=new EmbeddedPostgres({databaseDir:path.join(lab,'pg'),user:'postgres',password,port,persistent:true,authMethod:'scram-sha-256',postgresFlags:['-h','127.0.0.1','-c','shared_preload_libraries=pg_stat_statements','-c','pg_stat_statements.track=all'],autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
// No remote URLs or .env files are ever copied into the lab.
const pgBasic=new EmbeddedPostgres({databaseDir:path.join(lab,'pg'),user:'postgres',password,port,persistent:true,authMethod:'scram-sha-256',postgresFlags:['-h','127.0.0.1','-c','log_statement=all','-c','logging_collector=off'],autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
await pgBasic.initialise(); await pgBasic.start(); await pgBasic.createDatabase(database);
const pool=new Pool({connectionString:env.DIRECT_DATABASE_URL,max:1});
const identity=(await pool.query('select current_database() as name,inet_server_addr()::text as address,inet_server_port() as port,version()')).rows[0];
if(identity.name!==database||identity.port!==port||!identity.address.startsWith('127.0.0.1'))throw Error('Isolation failed');
await fs.writeFile(path.join(out,'isolation.json'),JSON.stringify({timestamp:new Date().toISOString(),identity,remoteUsed:false,appDir,migration:'direct Drizzle migrator after checking empty public schema'},null,2));
if(Number((await pool.query("select count(*) from information_schema.tables where table_schema='public'")).rows[0].count)!==0)throw Error('Not empty');
await migrate(drizzle({client:pool}),{migrationsFolder:'./drizzle'});await pool.end();
async function run(args,cwd=root){return new Promise((resolve,reject)=>{const c=spawn(process.execPath,args,{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});let log='';c.stdout.on('data',b=>log+=b);c.stderr.on('data',b=>log+=b);c.on('exit',code=>{code===0?resolve(log):reject(Error(log.replaceAll(password,'[REDACTED]')))});});}
await fs.writeFile(path.join(out,'lab-seed.txt'),await run(['scripts/seed-foundation.mjs']));
await fs.mkdir(appDir,{recursive:true});
for(const x of ['app','src','components','public','certs','package.json','tsconfig.json','next.config.ts','next-env.d.ts','pnpm-lock.yaml','pnpm-workspace.yaml'])await fs.cp(path.join(root,x),path.join(appDir,x),{recursive:true});
await fs.symlink(path.join(root,'node_modules'),path.join(appDir,'node_modules'),'junction');
await fs.writeFile(path.join(lab,'target.json'),JSON.stringify({env,baseURL:'http://127.0.0.1:3419',appDir,database,port,lab}));
console.log('Synthetic cluster ready on loopback; baseline app copied; target credentials only in ignored tmp.');
await new Promise(resolve=>{process.on('SIGINT',resolve);process.on('SIGTERM',resolve);setInterval(async()=>{if(await fs.access(path.join(lab,'STOP')).then(()=>true,()=>false))resolve();},1000).unref();});
await pgBasic.stop();console.log('Synthetic PostgreSQL stopped.');
