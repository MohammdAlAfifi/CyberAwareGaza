import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomBytes, createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import ExcelJS from 'exceljs';
import { inflateSync } from 'node:zlib';
const target=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(target.baseURL,'http://127.0.0.1:3419');const url=new URL(target.env.DATABASE_URL);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:target.env.DATABASE_URL,max:2});assert.equal((await pool.query('select current_database() as name')).rows[0].name,'remediation_synthetic');
const require=createRequire(import.meta.url);const drizzleRequire=createRequire(require.resolve('drizzle-kit'));const {build}=drizzleRequire('esbuild');
await build({entryPoints:['src/assessment/content.ts'],bundle:true,platform:'node',format:'esm',outfile:'tmp/remediation-20261109b/content.mjs'});
const {assessmentScenarios}=await import('../../tmp/remediation-20261109b/content.mjs');
const admin=(await pool.query("select id from accounts where normalized_username='audit_admin' and role='admin'")).rows[0];assert(admin);
const token=randomBytes(32).toString('base64url');const keyed=createHmac('sha256',target.env.SESSION_SECRET).update(token).digest('hex');
await pool.query("insert into sessions(token_hash,kind,account_id,expires_at) values ($1,'account',$2,now()+interval '1 hour')",[keyed,admin.id]);
const cookie=`cag_session=${token}`;
const evidence=[];const requests=[];
async function upload(route,bytes,extra={},name='synthetic.csv') {
  const form=new FormData();form.set('file',new File([bytes],name,{type:'text/csv'}));for(const [k,v]of Object.entries(extra))form.set(k,v);
  const response=await fetch(target.baseURL+route,{method:'POST',headers:{cookie,origin:target.baseURL},body:form,redirect:'manual'});const json=await response.json();requests.push({timestamp:new Date().toISOString(),route,status:response.status,ok:json.ok,error:json.error,message:json.message});return {status:response.status,json};
}
async function test(id,purpose,expected,fn){const n=requests.length;const timestamp=new Date().toISOString();try{evidence.push({id,purpose,expected,observed:await fn()??'Assertions satisfied',status:'PASS',timestamp,method:'runtime',environment:'isolated synthetic PostgreSQL + local HTTP',requests:requests.slice(n)});}catch(e){evidence.push({id,purpose,expected,observed:e.message,status:'FAIL',timestamp,method:'runtime',environment:'isolated local application',requests:requests.slice(n)});}}
const accepted='Yes, I agree. / نعم، أوافق.';const rejected='No, I do not agree. / لا، لا أوافق.';
const headers=['طابع زمني','Do you voluntarily agree to participate in this research questionnaire?\nهل توافق طوعًا على المشاركة في هذا الاستبيان البحثي؟',...assessmentScenarios.map(s=>s.question.en+'\n'+s.question.ar)];
const row=(stamp,consent=accepted)=>[stamp,consent,...assessmentScenarios.map((s,i)=>i===3?s.options[0].en:s.options[1].en+' | '+s.options[1].ar)];
function csv(rows){return '\uFEFF'+[headers,...rows].map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';}
const counts=async()=>Number((await pool.query('select count(*)::int as n from assessment_attempts')).rows[0].n);
await test('N05','CSV import validates syntax, consent, partial rows and replay/concurrency','Invalid rows prevent commit until explicit exclusion; nonconsenting answers not retained; exactly one imported completion',async()=>{
  assert.equal((await upload('/api/admin/imports/preview','bad header\nvalue')).status,400);
  assert.equal((await upload('/api/admin/imports/preview','x',{},'payload.txt')).status,400);
  assert.equal((await upload('/api/admin/imports/preview','x'.repeat(5*1024*1024+1))).status,400);
  const invalid=row('2026-11-01T10:02:00+02:00');invalid[2]='unsupported synthetic answer';
  const bytes=csv([row('2026-11-01T10:00:00+02:00'),row('2026-11-01T10:01:00+02:00',rejected),invalid]);
  const p=await upload('/api/admin/imports/preview',bytes,{},'../../synthetic.csv');assert.equal(p.status,200);assert.deepEqual(p.json.preview.counts,{total:3,accepted:1,excluded:1,invalid:1,duplicate:0});const batchId=p.json.preview.batchId;
  const before=await counts();assert.equal((await upload('/api/admin/imports/confirm',bytes,{batchId})).status,400);assert.equal(await counts(),before);
  assert.equal((await upload('/api/admin/imports/confirm',bytes+'\n',{batchId,excludedInvalidRecords:'[4]'})).status,400);assert.equal(await counts(),before);
  const confirmations=await Promise.all([1,2].map(()=>upload('/api/admin/imports/confirm',bytes,{batchId,excludedInvalidRecords:'[4]'})));assert.deepEqual(confirmations.map(r=>r.status).sort(),[200,400]);assert.equal(await counts(),before+1);
  const retained=(await pool.query('select state,participant_id,attempt_id from import_rows where batch_id=$1 order by row_number',[batchId])).rows;assert.equal(retained.length,3);assert(retained.filter(r=>r.state==='excluded').every(r=>r.participant_id===null&&r.attempt_id===null));
  const previewAgain=await upload('/api/admin/imports/preview',bytes);assert.equal(previewAgain.status,200);assert.equal(previewAgain.json.preview.counts.accepted,0);assert.equal(previewAgain.json.preview.counts.duplicate,1);assert.equal(await counts(),before+1);
  return 'Two concurrent confirms: one 200 and one controlled 400; only one imported completion. Real source files were never read.';
});
await test('N06','CSV/XLSX formula neutralization and PDF/Excel data minimization','Formula name is text; exports contain synthetic assessment fields and no credential/session columns',async()=>{
  await pool.query("update accounts set display_name='=1+1' where normalized_username='audit_a'");
  const csvResponse=await fetch(target.baseURL+'/api/admin/exports/participants',{headers:{cookie}});assert.equal(csvResponse.status,200);const csvText=await csvResponse.text();assert(csvText.includes("'=1+1"));assert(!/password_hash|token_hash|\$argon2/.test(csvText));
  const x=await fetch(target.baseURL+'/api/admin/exports/participant-responses?format=xlsx',{headers:{cookie}});assert.equal(x.status,200);assert.match(x.headers.get('cache-control'),/private.*no-store/);const xbytes=Buffer.from(await x.arrayBuffer());const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(xbytes);
  const values=[];for(const sheet of workbook.worksheets)sheet.eachRow(r=>r.eachCell(c=>{assert.notEqual(c.type,ExcelJS.ValueType.Formula);values.push(String(c.value));}));assert(values.includes("'=1+1"));assert(!values.some(v=>/password_hash|token_hash|\$argon2/.test(v)));
  const p=await fetch(target.baseURL+'/api/admin/exports/participant-responses?format=pdf',{headers:{cookie}});assert.equal(p.status,200);assert.match(p.headers.get('cache-control'),/private.*no-store/);const pbytes=Buffer.from(await p.arrayBuffer());assert(pbytes.subarray(0,5).equals(Buffer.from('%PDF-')));const streams=[];const raw=pbytes.toString('latin1');for(const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g))try{streams.push(inflateSync(Buffer.from(m[1],'latin1')).toString('utf8'));}catch{}assert(!/password_hash|token_hash|\$argon2/.test(raw+streams.join('\n')));
  await fs.writeFile('security-remediation/20261109/synthetic-export.xlsx',xbytes);await fs.writeFile('security-remediation/20261109/synthetic-export.pdf',pbytes);
  return {xlsxSheets:workbook.worksheets.length,pdfBytes:pbytes.length,disclosureReview:'Explicit selected-field mapping reviewed in export/query.ts and builders; binary absence checks are supporting evidence, not exhaustive PDF semantic extraction.'};
});
await pool.query('update sessions set revoked_at=now() where token_hash=$1',[keyed]);await pool.end();
await fs.writeFile('security-remediation/20261109/file-tests.json',JSON.stringify({command:'node security-audit/file-tests.mjs',checks:evidence},null,2));console.log(evidence.map(e=>({id:e.id,status:e.status,observed:e.observed})));
