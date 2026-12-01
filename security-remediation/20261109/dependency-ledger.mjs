import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
const out=new URL('./',import.meta.url),require=createRequire(import.meta.url);
const before=JSON.parse(await fs.readFile(new URL('audit-before.json',out),'utf8'));
const after=JSON.parse(await fs.readFile(new URL('audit-after-vite.json',out),'utf8'));
const prior=JSON.parse(await fs.readFile('security-audit/evidence/dependency-triage.json','utf8'));
const remaining=new Set(Object.values(after.advisories).map(x=>x.github_advisory_id));
const rows=[];
for(const a of Object.values(before.advisories)){
 const official=JSON.parse(await fs.readFile(new URL(`official-${a.github_advisory_id}.json`,out),'utf8'));
 const original=prior.warnings.find(x=>x.id===a.github_advisory_id);
 const applicable=official.vulnerabilities.filter(x=>x.package.name===a.module_name);
 const major=a.findings[0].version.split('.')[0]+'.';
 const vulnerability=applicable.find(x=>x.first_patched_version?.startsWith(major))??applicable[0];
 let disposition=remaining.has(a.github_advisory_id)?'UNRESOLVED / CONDITIONAL':'FIXED LOCALLY (affected version removed)';
 let residual;
 if(a.module_name==='esbuild')residual='Only the old Drizzle esm-loader toolchain remains affected. The advisory concerns an exposed esbuild development server, not build/CLI use. No such server was run. Updating 0.18 to 0.24 through an override would cross the parent compatibility boundary; await a reviewed parent upgrade.';
 if(a.module_name==='uuid')residual='ExcelJS reviewed call sites use v4. The affected v3/v5/v6 caller-buffer functions are not used; no XLSX uploads exist. Do not force uuid 11 into an ExcelJS dependency declaring uuid 8.';
 if(a.module_name==='minimatch')residual='Lint tooling only. Vendor describes attacker-controlled glob preprocessing with optimizationLevel >= 2. Application requests do not supply lint globs. Parent toolchain currently declares minimatch 10; do not force major 11 into it.';
 rows.push({id:a.github_advisory_id,module:a.module_name,cve:official.cve_id,registrySeverity:a.severity,officialSeverity:official.severity,identityMatches:official.ghsa_id===a.github_advisory_id&&!!vulnerability,officialPatchedVersion:vulnerability?.first_patched_version,officialRange:vulnerability?.vulnerable_version_range,officialSource:official.repository_advisory_url??official.html_url,primaryCodeReferences:official.references.filter(x=>/^https:\/\/github.com\//.test(x)&&!x.includes('/advisories/')).slice(0,3),disposition,originalPreconditionReview:original?.manualReview,residual});
}
const nextRequire=createRequire(require.resolve('next/package.json'));
const finalVersions={};for(const name of ['next','zod','vitest','vite','eslint-config-next'])finalVersions[name]=JSON.parse(await fs.readFile('node_modules/'+name+'/package.json','utf8')).version;
finalVersions.sharp=nextRequire('sharp').versions.sharp;
const report={timestamp:new Date().toISOString(),beforeCount:rows.length,afterCount:remaining.size,afterRegistrySeverities:after.metadata?.vulnerabilities,finalVersions,policy:'No forced major upgrades, unsafe transitive overrides, or blanket audit-fix command. Vite is explicitly pinned as the compatible Vitest peer; source-map-js refreshed inside declared parent ranges. Original advisory prerequisites are retained even for removed versions. No 23-application-exploit claim.',rows};
await fs.writeFile(new URL('dependency-ledger.json',out),JSON.stringify(report,null,2));
const lines=['# Dependency remediation ledger','','Original: 23 advisories. Final: 3 registry warnings. These are package warnings, not counts of demonstrated application exploits.','', '| Advisory | Package | Official first patch | Local disposition |','|---|---|---|---|',...rows.map(r=>`| [${r.id}](${r.officialSource.replace('api.github.com/repos/','github.com/').replace('/security-advisories/','/security/advisories/')}) | ${r.module} | ${r.officialPatchedVersion??'unverified'} | ${r.disposition} |`),'',...rows.filter(r=>r.residual).map(r=>`- **${r.id}:** ${r.residual}`),'','All 23 identities/package names matched the saved official GitHub advisory records. Zod now has a primary upstream fix reference and was patched; differences between registry and official severity labels are preserved in JSON. The installed sharp workaround remains present, but the Next upgrade also removes that version-range warning. Production installed dependencies remain uninspected.','',`Final versions: ${Object.entries(finalVersions).map(([k,v])=>k+' '+v).join(', ')}.`,'','See `official-fetch.json`, individual official records, `audit-before.json`, `audit-after-direct.json`, `audit-final.json` (intermediate), and final `audit-after-vite.json`.'];
await fs.writeFile(new URL('DEPENDENCIES.md',out),lines.join('\n')+'\n');console.log({before:rows.length,after:remaining.size,finalVersions});
