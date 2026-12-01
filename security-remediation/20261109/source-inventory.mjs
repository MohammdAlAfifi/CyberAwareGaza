import fs from 'node:fs/promises';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
async function walk(dir){const list=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())list.push(...await walk(p));else if(/\.[cm]?[jt]sx?$/.test(p)&&!p.includes('.test.'))list.push(p);}return list;}
const files=(await Promise.all(['app','src','components'].map(walk))).flat(),matches={serverActions:[],useCache:[],supabaseClients:[],storageOrDataApi:[],inlineStyles:[]};
const patterns={serverActions:/["']use server["']/,useCache:/["']use cache["']|draftMode\(|generateImageMetadata/,supabaseClients:/@supabase\/|supabase\.rpc|supabase\.from/,storageOrDataApi:/\/rest\/v1|\/storage\/v1/,inlineStyles:/style=\{/};
for(const file of files){const s=await fs.readFile(file,'utf8');for(const [name,p]of Object.entries(patterns))if(p.test(s))matches[name].push(file);}
const manifest=JSON.parse(await fs.readFile(t.appDir+'/.next/server/server-reference-manifest.json','utf8'));
const result={timestamp:new Date().toISOString(),runtimeSourceFiles:files.length,matches,compiledServerActions:{node:Object.keys(manifest.node??{}).length,edge:Object.keys(manifest.edge??{}).length},policy:'Source feature inventory and final compiled action counts only. Manifest keys and credentials omitted. No claim about external/provider Data API clients.'};
await fs.writeFile('security-remediation/20261109/source-inventory.json',JSON.stringify(result,null,2));console.log(result);
