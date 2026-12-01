import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { hash } from '@node-rs/argon2';
import { Pool } from 'pg';
const t=JSON.parse(await fs.readFile('tmp/remediation-20261109b/target.json','utf8'));
assert.equal(new URL(t.env.DIRECT_DATABASE_URL).hostname,'127.0.0.1');assert.equal(new URL(t.env.DIRECT_DATABASE_URL).pathname,'/remediation_synthetic');
const pool=new Pool({connectionString:t.env.DIRECT_DATABASE_URL,max:1});assert.equal((await pool.query('select current_database() as n')).rows[0].n,'remediation_synthetic');
const {username,password}=t.testAdmin;
await pool.query("insert into accounts(normalized_username,username,password_hash,role)values($1,$1,$2,'admin') on conflict(normalized_username) do nothing",[username,await hash(password,{algorithm:2,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32})]);await pool.end();console.log('Synthetic browser admin available; no original specs overwritten.');
