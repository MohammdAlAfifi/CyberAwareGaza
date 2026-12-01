import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify, parseEnv } from 'node:util';
import { createHash } from 'node:crypto';
import https from 'node:https';
import http from 'node:http';
const exec = promisify(execFile);
const root = process.cwd();
const out = `${root}/security-audit/evidence`;
await fs.mkdir(out, { recursive: true });
const local = existsSync('.env.local') ? parseEnv(readFileSync('.env.local','utf8')) : {};
const secrets = Object.entries(local).filter(([k,v]) => /SECRET|PASSWORD|TOKEN|DATABASE_URL|KEY/.test(k) && v).map(([,v])=>v);
function clean(s) {
  let value = String(s);
  for (const secret of secrets) value = value.split(secret).join('[REDACTED]');
  return value.replace(/postgres(?:ql)?:\/\/[^\s"']+/g,'[REDACTED_DATABASE_URL]').replace(/\$argon2(?:id|i|d)\$[^\s"']+/g,'[REDACTED_HASH]').replace(/(cag_session=)[^;\s]+/g,'$1[REDACTED]');
}
async function save(name,data) { await fs.writeFile(`${out}/${name}.json`,clean(JSON.stringify(data,null,2))+'\n'); }
async function command(name,file,args,extra={}) {
  const timestamp = new Date().toISOString();
  const env = {...process.env};
  for (const k of Object.keys(env)) if (/DATABASE|SESSION_SECRET|PHASE\d|SUPABASE/.test(k)) delete env[k];
  try { const r=await exec(file,args,{cwd:root,env,maxBuffer:16*1024*1024,timeout:180000,...extra}); await save(name,{timestamp,command:[file,...args],exitCode:0,...r}); }
  catch(e) { await save(name,{timestamp,command:[file,...args],exitCode:e.code??null,signal:e.signal,stdout:e.stdout,stderr:e.stderr,error:e.message}); }
}
const mode=process.argv[2];
if(mode==='inventory') {
  const vars=Object.fromEntries(Object.entries(local).map(([k,v])=>[k,/DATABASE_URL/.test(k)?{configured:true,local:['localhost','127.0.0.1','[::1]'].includes(new URL(v).hostname),targetFingerprint:createHash('sha256').update(new URL(v).hostname+new URL(v).pathname).digest('hex').slice(0,12)}:{configured:!!v}]));
  await command('git-initial','git',['status','--short']);
  await command('git-commit','git',['rev-parse','HEAD']);
  await save('environment',{timestamp:new Date().toISOString(),platform:process.platform,architecture:process.arch,node:process.version,environmentKeys:vars,policy:'Configured remote database is NOT verified disposable. No fixtures/migrations/mutations authorized against it. Tests clear database variables. Launcher sandbox failed; commands use approved external launcher.',versions:JSON.parse(readFileSync('package.json','utf8')),timezone:'Asia/Hebron'});
}
if(mode==='unit') {
  await command('unit-original',process.execPath,['node_modules/vitest/vitest.mjs','run','--reporter=json','--outputFile=security-audit/evidence/unit-results.json']);
}
if(mode==='body-original' || mode==='body-retest') {
  await command(mode,process.execPath,['node_modules/vitest/vitest.mjs','run','src/auth/http.test.ts','--reporter=json',`--outputFile=security-audit/evidence/${mode}-results.json`]);
}
if(mode==='local-unit' || mode==='browser' || mode==='typecheck' || mode==='lint') {
  const target=JSON.parse(await fs.readFile('tmp/security-target.json','utf8'));
  if(new URL(target.env.DATABASE_URL).hostname!=='127.0.0.1'||new URL(target.env.DATABASE_URL).pathname!=='/security_audit_synthetic')throw new Error('Isolation guard failed');
  if(mode==='local-unit')await command('unit-isolated',process.execPath,['node_modules/vitest/vitest.mjs','run','--reporter=json','--outputFile=security-audit/evidence/unit-isolated-results.json'],{env:target.env});
  if(mode==='browser')await command('browser-execution',process.execPath,['node_modules/@playwright/test/cli.js','test','--config=security-audit/playwright.config.ts'],{env:target.env,timeout:360000});
  if(mode==='typecheck')await command('typecheck',process.execPath,['node_modules/typescript/bin/tsc','--noEmit','--incremental','false']);
  if(mode==='lint')await command('lint',process.execPath,['node_modules/eslint/bin/eslint.js','src/auth/http.ts','src/auth/http.test.ts','--max-warnings=0']);
}
if(mode==='standards') {
  const url='https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json';
  const r=await fetch(url);if(!r.ok)throw new Error('ASVS fetch failed');const data=await r.json();
  const leaves=[];function walk(v){if(v.Items)for(const x of v.Items)walk(x);else if(v.Shortcode)leaves.push({id:v.Shortcode,description:v.Description});}for(const v of data.Requirements)walk(v);
  await save('standards-reference',{timestamp:new Date().toISOString(),version:data.Version,url,requirements:leaves});
  console.log(leaves.filter(x=>/V(?:6\.2|6\.3|6\.4|7\.2|7\.3|7\.4|8\.2|8\.3|3\.3|3\.4|4\.2|13\.|14\.|15\.|16\.)/.test(x.id)).map(x=>x.id+' '+x.description).join('\n'));
}
if(mode==='secrets-history') {
  // Use git's explicit pathspec; retain only metadata, never patch contents.
  const history=await exec('git',['log','--all','-p','--format=commit:%H','--','.',':!pnpm-lock.yaml'],{cwd:root,maxBuffer:64*1024*1024});
  const needles=[...secrets];for(const [k,v] of Object.entries(local))if(/DATABASE_URL/.test(k))needles.push(decodeURIComponent(new URL(v).password));
  const hits=[];let commit,file;
  for(const line of history.stdout.split('\n')){if(line.startsWith('commit:'))commit=line.slice(7);if(line.startsWith('+++ b/'))file=line.slice(6);if(line.startsWith('+')&&!line.startsWith('+++'))for(const [i,value]of needles.entries())if(value.length>=8&&line.includes(value))hits.push({commit,file,credentialIndex:i});}
  await save('secret-history',{timestamp:new Date().toISOString(),command:'git log --all -p --format=commit:%H -- . :!pnpm-lock.yaml (in-memory exact known credential matching)',commits:[...history.stdout.matchAll(/^commit:/gm)].length,hits,scope:'Known configured credentials and database passwords; generic pattern scan of current tracked files in static-analysis.json; not Gitleaks equivalence.'});
}
if(mode==='audit') {
  await command('dependency-audit','C:/Windows/System32/cmd.exe',['/d','/s','/c','pnpm audit --json']);
}
if(mode==='metadata') {
  const { Pool } = await import('pg');
  const value=local.DATABASE_URL;
  if(!value) {await save('database-metadata',{timestamp:new Date().toISOString(),status:'BLOCKED',reason:'No configured database'});process.exit(0);}
  const pool=new Pool({connectionString:value,max:1,connectionTimeoutMillis:10000,query_timeout:12000,options:'-c default_transaction_read_only=on -c statement_timeout=12000',application_name:'cyberawaregaza-security-readonly',ssl:{rejectUnauthorized:true,...(local.SUPABASE_CA_CERT_PATH?{ca:readFileSync(local.SUPABASE_CA_CERT_PATH)}:{})}});
  const result={timestamp:new Date().toISOString(),policy:'Metadata only; no participant rows or credentials queried; readonly session and transaction.'};
  try {
    const c=await pool.connect(); await c.query('BEGIN READ ONLY');
    result.readOnly=(await c.query('SHOW transaction_read_only')).rows;
    result.tls={encrypted:!!c.connection.stream.encrypted,authorized:c.connection.stream.authorized,protocol:c.connection.stream.getProtocol?.()};
    result.role=(await c.query('select r.rolsuper,r.rolcreaterole,r.rolcreatedb,r.rolbypassrls from pg_roles r where rolname=current_user')).rows;
    result.tables=(await c.query("select c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner)=current_user as owned_by_runtime,has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE') as any_data_privilege from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by c.relname")).rows;
    result.grants=(await c.query("select grantee,table_name,privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','PUBLIC') order by grantee,table_name,privilege_type")).rows;
    result.policies=(await c.query("select tablename,roles,cmd,permissive from pg_policies where schemaname='public' order by tablename")).rows;
    await c.query('ROLLBACK');c.release();
  }catch(e){result.error={code:e.code,message:e.message};}finally{await pool.end();}
  await save('database-metadata',result);
}
if(mode==='production') {
  const observations=[];
  for(const url of ['https://cyberawaregaza.vercel.app/en','http://cyberawaregaza.vercel.app/en','https://cyberawaregaza.vercel.app/en/login','https://cyberawaregaza.vercel.app/.env','https://cyberawaregaza.vercel.app/.git/HEAD']) {
    const timestamp=new Date().toISOString();
    try {
      const r=await new Promise((resolve,reject)=>{ const q=(url.startsWith('https:')?https:http).get(url,{headers:{'User-Agent':'CyberAwareGaza-authorized-readonly-assessment/1.0'},timeout:20000},res=>{let body='';res.on('data',b=>{body+=b;if(body.length>1500000)q.destroy(new Error('Body cap exceeded'));});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,tls:res.socket?.encrypted?{authorized:res.socket.authorized,protocol:res.socket.getProtocol?.()}:null,bodyBytes:Buffer.byteLength(body),bodySha256:createHash('sha256').update(body).digest('hex'),scriptSources:[...body.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]),hasStack:/at \w+ .*\.[jt]s:\d+/.test(body),hasSecretName:/DATABASE_URL|SESSION_SECRET|password_hash/.test(body)}));});q.on('error',reject);q.on('timeout',()=>q.destroy(new Error('timeout')));});
      observations.push({timestamp,url,...r});
    } catch(e){observations.push({timestamp,url,error:e.message});}
  }
  await save('production-observations',{policy:'Five sequential public GETs, no cookies, bodies not retained, no mutation or scanner.',observations});
}
if(mode==='static') {
  const files=(await exec('git',['ls-files'],{cwd:root})).stdout.trim().split(/\r?\n/);
  const findings=[]; const secretCandidates=[];
  const rules=[['raw-sql',/sql\.raw\(/g],['html-sink',/dangerouslySetInnerHTML|innerHTML\s*=|document\.write\(/g],['dynamic-code',/\beval\(|\bexec\(|\bspawn\(/g],['server-action',/["']use server["']/g],['outbound-fetch',/\bfetch\(/g],['json-body',/request\.json\(|request\.formData\(/g],['cache',/force-cache|unstable_cache|use cache/g]];
  for(const file of files) {
    if(!/\.(?:[cm]?[jt]sx?|json|sql|ya?ml|md|txt)$/.test(file)||/pnpm-lock/.test(file))continue;
    const text=await fs.readFile(file,'utf8');
    for(const [rule,re] of rules)for(const m of text.matchAll(re))findings.push({rule,file,line:text.slice(0,m.index).split('\n').length});
    for(const m of text.matchAll(/(?:postgres(?:ql)?:\/\/[^\s"'<>]+|(?:sk-[A-Za-z0-9_-]{20,})|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,})/g))secretCandidates.push({file,line:text.slice(0,m.index).split('\n').length,type:m[0].startsWith('postgres')?'database-url':'key-or-token',placeholder:/YOUR_PASSWORD|localhost|127\.0\.0\.1|PROJECT_REF|example/.test(m[0])});
  }
  await save('static-analysis',{timestamp:new Date().toISOString(),command:'node security-audit/run.mjs static',scope:'git-tracked text files; custom location-only pattern inventory, not Semgrep; current tree only, not full Git history',filesConsidered:files.length,findings,secretCandidates,limitation:'Pattern matches need manual review; absence does not establish absence of vulnerabilities.'});
}
