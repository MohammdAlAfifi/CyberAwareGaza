import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
const root=process.cwd(),out=root+'/security-remediation/20261109';
const t=JSON.parse(await fs.readFile(root+'/tmp/remediation-20261109b/target.json','utf8'));
if(new URL(t.env.DATABASE_URL).hostname!=='127.0.0.1'||new URL(t.env.DATABASE_URL).pathname!=='/remediation_synthetic'||t.baseURL!=='http://127.0.0.1:3419')throw Error('Isolation guard');
const [mode,label='baseline']=process.argv.slice(2);const env={...t.env};
let args,cwd=root;
if(mode==='build'){args=[root+'/node_modules/next/dist/bin/next','build','--webpack'];cwd=t.appDir;}
if(mode==='build-control'){args=[root+'/node_modules/next/dist/bin/next','build','--webpack'];cwd=t.controlDir;}
if(mode==='build-control-default'){args=[root+'/node_modules/next/dist/bin/next','build'];cwd=t.controlDir;}
if(mode==='build-default'){args=[root+'/node_modules/next/dist/bin/next','build'];cwd=t.appDir;}
if(mode==='start'){args=[root+'/node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3419'];cwd=t.appDir;env.CSP_MODE=label==='report-only'?'report-only':'enforce';env.DATABASE_URL=t.runtimeUrl??env.DATABASE_URL;env.NODE_OPTIONS=`--require=${root}/security-remediation/20261109/instrument.cjs`;env.REMEDIATION_METRICS=t.lab+'/metrics.json';}
if(mode==='start-control'){args=[root+'/node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3419'];cwd=t.controlDir;env.DATABASE_URL=t.runtimeUrl;env.NODE_OPTIONS=`--require=${root}/security-remediation/20261109/instrument.cjs`;env.REMEDIATION_METRICS=t.lab+'/metrics.json';}
if(mode==='unit')args=['node_modules/vitest/vitest.mjs','run','--reporter=json',`--outputFile=${out}/unit-${label}-results.json`];
if(mode==='browser'){args=['node_modules/@playwright/test/cli.js','test','--config=security-remediation/20261109/playwright.config.ts','--reporter=json'];delete env.PW_TEST_REPORTER;env.PLAYWRIGHT_BASE_URL=t.baseURL;env.PHASE3_ADMIN_USERNAME=t.testAdmin?.username;env.PHASE3_ADMIN_PASSWORD=t.testAdmin?.password;}
if(mode==='typecheck'){args=['node_modules/typescript/bin/tsc','--noEmit','--incremental','false'];cwd=t.appDir;}
if(mode==='lint')args=['node_modules/eslint/bin/eslint.js','app','src','components','next.config.ts','proxy.ts','--max-warnings=0'];
if(!args)throw Error('Unknown mode');
const file=await fs.open(`${out}/${mode}-${label}.txt`,'w');const c=spawn(process.execPath,args,{cwd,env,windowsHide:true,stdio:['ignore',file.fd,file.fd]});
if(mode==='start'||mode==='start-control')await fs.writeFile(t.lab+'/app-pid.json',JSON.stringify({pid:c.pid}));
const code=await new Promise(resolve=>c.on('exit',resolve));await file.close();
await fs.writeFile(`${out}/${mode}-${label}.json`,JSON.stringify({timestamp:new Date().toISOString(),command:[process.execPath,...args],cwd,exitCode:code},null,2));console.log({mode,label,exitCode:code});process.exitCode=code;
