import fs from 'node:fs/promises';
import https from 'node:https';
const observations=[];
for(const path of ['/en','/ar','/en/login']){
 const record={timestamp:new Date().toISOString(),method:'HEAD',url:'https://cyberawaregaza.vercel.app'+path};
 try{const response=await new Promise((resolve,reject)=>{let tls;const q=https.request(record.url,{method:'HEAD',timeout:15000},r=>{r.resume();r.on('end',()=>resolve({status:r.statusCode,tls,headers:Object.fromEntries(['content-security-policy','content-security-policy-report-only','cache-control','x-frame-options','strict-transport-security','x-content-type-options'].map(k=>[k,r.headers[k]??null]))}));});q.on('socket',s=>s.on('secureConnect',()=>tls={authorized:s.authorized,protocol:s.getProtocol()}));q.on('error',reject);q.on('timeout',()=>q.destroy(Error('timeout')));q.end();});Object.assign(record,response);}catch(e){record.error=e.message;}observations.push(record);
}
await fs.writeFile('security-remediation/20261109/production-reconfirmation.json',JSON.stringify({policy:'Three sequential public HEAD requests to the audit-recorded production URL; no cookies, request bodies, login or research mutations. Hosting deployment/commit provenance not independently verified.',observations},null,2));console.log(observations.map(x=>({url:x.url,status:x.status,csp:x.headers?.['content-security-policy'],error:x.error})));
