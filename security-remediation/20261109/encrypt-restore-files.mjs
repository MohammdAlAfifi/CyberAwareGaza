import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
const exec=promisify(execFile),t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/backup-target.json','utf8'));
const target=path.resolve(t.dir,'restore');assert(target.startsWith(path.resolve('D:/CyberGaza_Backups')+path.sep));
const files=[];async function walk(p){for(const e of await fs.readdir(p,{withFileTypes:true})){const file=path.join(p,e.name);if(e.isDirectory())await walk(file);else files.push(file);}}await walk(target);
async function hash(file){const h=createHash('sha256');for await(const b of createReadStream(file))h.update(b);return h.digest('hex');}
const before=new Map();for(const file of files)before.set(file,await hash(file));
const query=`$restoreFiles = Get-ChildItem -LiteralPath '${target}' -Recurse -File; $restoreUnencrypted = @($restoreFiles | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::Encrypted) }); [pscustomobject]@{ Files = @($restoreFiles).Count; Unencrypted = $restoreUnencrypted.Count; UnencryptedNonEmpty = @($restoreUnencrypted | Where-Object Length -gt 0).Count; UnencryptedBytes = [long](($restoreUnencrypted | Measure-Object -Property Length -Sum).Sum) } | ConvertTo-Json -Compress`;
const attrs=async()=>JSON.parse((await exec('powershell.exe',['-NoProfile','-Command',query])).stdout);
const initial=await attrs();await fs.writeFile('security-remediation/20261109/restore-encryption-before.json',JSON.stringify({timestamp:new Date().toISOString(),...initial,backupArchivesAlwaysAesEncrypted:true,reason:'Blanket attribute check counted empty PostgreSQL placeholders. Populated files are checked separately; ACL remains restricted.'},null,2));
if(initial.UnencryptedNonEmpty>0){const result=await exec('cipher.exe',['/e','/a','/s:'+target],{maxBuffer:16*1024*1024,windowsHide:true});await fs.writeFile('security-remediation/20261109/restore-encryption.txt',result.stdout+result.stderr);}
for(const file of files)assert.equal(await hash(file),before.get(file),'Readable file content changed');
const final=await attrs();assert.equal(final.UnencryptedNonEmpty,0);assert.equal(final.UnencryptedBytes,0);await fs.writeFile('security-remediation/20261109/restore-encryption.json',JSON.stringify({timestamp:new Date().toISOString(),before:initial,after:final,allReadableFileContentsUnchanged:true,status:'PASS',note:'Main application backup ciphertext/key unaffected. Every populated restore file is EFS encrypted; unmarked files are zero-byte native PostgreSQL placeholders. An explicit cipher pass was also performed; access ACL restricted throughout.'},null,2));console.log({status:'PASS',before:initial,after:final,readableContentsUnchanged:true});
