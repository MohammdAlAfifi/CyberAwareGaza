import fs from 'node:fs/promises';
import { createReadStream,readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify,parseEnv } from 'node:util';
import assert from 'node:assert/strict';
const exec=promisify(execFile),root=process.cwd(),dir='security-remediation/20261109';
const initial=JSON.parse(await fs.readFile(dir+'/initial.json','utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const result={timestamp:new Date().toISOString(),head:(await exec('git',['rev-parse','HEAD'])).stdout.trim(),baseline:initial.baseline,preservedFiles:[],originalAuditFiles:0,changedOriginalEvidence:[],secretLeaks:[],backupArtifacts:[]};
assert.equal(result.head,initial.head);
for(const [file,expected]of Object.entries(initial.preserved)){assert.equal(hash(await fs.readFile(file)),expected,file+' changed');result.preservedFiles.push(file);}
for(const [file,expected]of Object.entries(initial.originalEvidence)){if(hash(await fs.readFile(file))!==expected)result.changedOriginalEvidence.push(file);result.originalAuditFiles++;}assert.equal(result.changedOriginalEvidence.length,0);
const originalRoot=(await exec('git',['show',initial.baseline+':app/page.tsx'])).stdout.replaceAll('\r\n','\n');assert.equal((await fs.readFile('app/(entry)/page.tsx','utf8')).replaceAll('\r\n','\n'),originalRoot);result.rootRedirectMovedWithoutContentChange=true;
const backup=JSON.parse(await fs.readFile('tmp/remediation-20261109b/backup-target.json','utf8'));
assert(!path.resolve(backup.dir).toLowerCase().startsWith(path.resolve(root).toLowerCase()+path.sep));
const key=await fs.readFile(backup.keyPath);assert.equal(key.length,32);
const local=parseEnv(readFileSync('.env.local','utf8'));
const needles=Object.entries(local).filter(([k,v])=>/SECRET|PASSWORD|TOKEN|DATABASE_URL|KEY/.test(k)&&v.length>=8).map(([,v])=>v);
for(const name of ['DATABASE_URL','DIRECT_DATABASE_URL'])if(local[name])needles.push(decodeURIComponent(new URL(local[name]).password));
needles.push(key.toString('hex'),key.toString('base64'),key.toString('base64url'));
async function walk(p){const files=[];for(const e of await fs.readdir(p,{withFileTypes:true})){const file=p+'/'+e.name;if(e.isDirectory())files.push(...await walk(file));else files.push(file);}return files;}
const files=(await walk(dir)).filter(x=>!x.endsWith('/verification.json')&&!x.endsWith('/evidence-manifest.json'));
const applicationFiles=['app/(entry)/layout.tsx','app/(entry)/page.tsx','app/[locale]/layout.tsx','proxy.ts','components/assessment-feedback.tsx','src/db/index.ts','src/auth/http.ts','src/auth/http.test.ts','src/auth/http-boundary.test.ts','src/feedback/constants.ts','src/feedback/validation.ts','src/security/csp.ts','src/security/csp.test.ts','package.json','pnpm-lock.yaml'];
const manifest={timestamp:new Date().toISOString(),artifacts:{},application:{}};
for(const file of [...files,...applicationFiles]){const data=await fs.readFile(file),text=data.toString('utf8');for(let i=0;i<needles.length;i++)if(needles[i].length>=8&&text.includes(needles[i]))result.secretLeaks.push({file,secretIndex:i});if(data.includes(key))result.secretLeaks.push({file,type:'raw recovery key'});if(file.startsWith(dir+'/'))manifest.artifacts[file]=hash(data);else manifest.application[file]=hash(data);}key.fill(0);assert.equal(result.secretLeaks.length,0,'Secret value detected; inspect locations without printing values');
for(const artifact of backup.report.artifacts){const h=createHash('sha256');for await(const chunk of createReadStream(backup.dir+'/'+artifact.name))h.update(chunk);const actual=h.digest('hex');assert.equal(actual,artifact.sha256);assert.equal((await fs.stat(backup.dir+'/'+artifact.name)).size,artifact.bytes);result.backupArtifacts.push({name:artifact.name,bytes:artifact.bytes,sha256:actual});}
result.acls={backup:(await exec('icacls.exe',['D:/CyberGaza_Backups'])).stdout,recoveryDirectory:(await exec('icacls.exe',[path.dirname(backup.keyPath)])).stdout};
const restorePath=backup.dir+'/restore';
const encryptionCommand=`$restoreFiles = Get-ChildItem -LiteralPath '${restorePath}' -Recurse -File; $restoreUnencrypted = @($restoreFiles | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::Encrypted) }); [pscustomobject]@{ Files = @($restoreFiles).Count; UnencryptedEmpty = @($restoreUnencrypted | Where-Object Length -eq 0).Count; UnencryptedNonEmpty = @($restoreUnencrypted | Where-Object Length -gt 0).Count; UnencryptedBytes = [long](($restoreUnencrypted | Measure-Object -Property Length -Sum).Sum) } | ConvertTo-Json -Compress`;
result.restoreEncryption=JSON.parse((await exec('powershell.exe',['-NoProfile','-Command',encryptionCommand],{maxBuffer:1024*1024})).stdout);assert.equal(result.restoreEncryption.UnencryptedNonEmpty,0);assert.equal(result.restoreEncryption.UnencryptedBytes,0);
result.gitDiffCheck=await exec('git',['diff','--check']).then(r=>({exitCode:0,stdout:r.stdout,stderr:r.stderr}),e=>({exitCode:e.code,stdout:e.stdout,stderr:e.stderr}));assert.equal(result.gitDiffCheck.exitCode,0);
result.gitStatus=(await exec('git',['status','--short'])).stdout;
result.originalArchiveSha256=hash(await fs.readFile('security-audit.7z'));
result.status='PASS';await fs.writeFile(dir+'/evidence-manifest.json',JSON.stringify(manifest,null,2));await fs.writeFile(dir+'/verification.json',JSON.stringify(result,null,2));console.log({status:result.status,originalAuditFiles:result.originalAuditFiles,preservedFiles:result.preservedFiles,secretLeaks:result.secretLeaks.length,artifacts:Object.keys(manifest.artifacts).length,backupChecksumsVerified:result.backupArtifacts.length,gitDiffCheck:result.gitDiffCheck.exitCode});
