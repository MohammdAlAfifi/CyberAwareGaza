import fs from 'node:fs/promises';
import https from 'node:https';
import assert from 'node:assert/strict';
const prior=JSON.parse(await fs.readFile('security-audit/evidence/production-observations.json','utf8'));
const routes=['/en',prior.observations[0].scriptSources[0]+'.map'];const observations=[];
for(const route of routes){let tls;const timestamp=new Date().toISOString();const response=await new Promise((resolve,reject)=>{
  const q=https.request('https://cyberawaregaza.vercel.app'+route,{method:'HEAD',timeout:20000},r=>{r.resume();r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,tls}));});
  q.on('socket',s=>s.on('secureConnect',()=>{tls={authorized:s.authorized,protocol:s.getProtocol(),validTo:s.getPeerCertificate().valid_to};}));q.on('error',reject);q.on('timeout',()=>q.destroy(new Error('timeout')));q.end();
});observations.push({timestamp,route,...response});}
await fs.writeFile('security-audit/evidence/production-tls-map.json',JSON.stringify({command:'node security-audit/production-head.mjs',policy:'Two public HEADs only; no sessions or response bodies. A prior HEAD pair is recorded in supplemental.json; its expected 404 was overly narrow because 403 is also denial.',observations},null,2));
assert.equal(observations[0].status,200);assert(observations[0].tls.authorized);assert([403,404].includes(observations[1].status));console.log(observations.map(r=>({route:r.route,status:r.status,tls:r.tls})));
