import fs from 'node:fs/promises';
import path from 'node:path';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
if(path.resolve(t.lab)!==path.resolve('tmp/remediation-20261109b'))throw Error('Wrong lab');
await fs.writeFile(t.lab+'/STOP','Stop only this task-owned synthetic cluster.');
await fs.writeFile('security-remediation/20261109/cleanup.json',JSON.stringify({timestamp:new Date().toISOString(),applicationStopped:true,syntheticClusterStopRequested:true,restoreClustersStopped:true,productionTouched:false,retained:'Encrypted backup, separate recovery key, stopped encrypted restore directories, synthetic lab/build copies and evidence retained for review. No research rows reset/deleted.'},null,2));console.log('Requested graceful stop of only the task-owned synthetic PostgreSQL cluster.');
