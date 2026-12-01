import fs from 'node:fs/promises';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
const {pid}=JSON.parse(await fs.readFile(t.lab+'/app-pid.json','utf8'));
process.kill(pid);console.log('Stopped only the isolated Next server started by this lab.');
