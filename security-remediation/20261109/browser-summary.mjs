import fs from 'node:fs/promises';
const label=process.argv[2]??'corrected-enforcement',prefix='security-remediation/20261109/';
const text=await fs.readFile(prefix+'browser-'+label+'.txt','utf8');const start=text.search(/\{\s*"config"/);
if(start<0){console.log(text.slice(-8000));process.exit(0);}
const r=JSON.parse(text.slice(start,text.lastIndexOf('}')+1));await fs.writeFile(prefix+'playwright-'+label+'.json',JSON.stringify(r,null,2));
const failures=[];function walk(s){for(const spec of s.specs??[]){for(const t of spec.tests??[])if(t.status!=='expected')failures.push({title:spec.title,status:t.status,errors:t.results?.flatMap(x=>x.errors??[]).map(x=>(x.message??'').slice(0,1800))});}for(const x of s.suites??[])walk(x);}walk(r);
console.log(JSON.stringify({stats:r.stats,failures},null,2));
