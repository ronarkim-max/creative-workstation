import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { runCheck, sealSnapshot } from '../isolation.mjs';

function fixture(t, code = '') {
  const root = mkdtempSync(join(tmpdir(), 'cw-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'app'), snapshot = join(root, 'snapshot');
  mkdirSync(source); mkdirSync(join(snapshot, 'node_modules'), { recursive: true });
  for (const base of [source, snapshot]) {
    writeFileSync(join(base, 'package.json'), JSON.stringify({ name: 'mock-check', version: '1.0.0', scripts: { check: 'node probe.mjs' } }));
    writeFileSync(join(base, 'package-lock.json'), '{"lockfileVersion":3}');
  }
  writeFileSync(join(snapshot, 'node_modules', 'sentinel'), 'approved');
  writeFileSync(join(source, 'probe.mjs'), code);
  sealSnapshot(snapshot);
  return { root, source, snapshot };
}
const invoke = (f, opts = {}) => runCheck({ ...f, timeoutMs: 8000, ...opts });

test('real bwrap: clean source survives; fake agent stdout never leaves result', async (t) => {
  const f = fixture(t, `import {writeFileSync} from 'node:fs'; console.log('FAKE_SECRET'); writeFileSync('generated.txt','x');`);
  // Simulate an agent editing source without executing any model or credential.
  const before = readFileSync(join(f.source, 'probe.mjs'), 'utf8');
  const r = await invoke(f);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(!JSON.stringify(r).includes('FAKE_SECRET'));
  assert.equal(existsSync(join(f.source, 'generated.txt')), false);
  assert.equal(readFileSync(join(f.source, 'probe.mjs'), 'utf8'), before);
});
test('real bwrap: home, git metadata, host PID and env hidden; dependencies and usr read-only', async (t) => {
  const f = fixture(t);
  const secret = join(f.root, 'host-secret'); writeFileSync(secret, 'FAKE_ONLY');
  mkdirSync(join(f.source, '.git')); writeFileSync(join(f.source, '.git', 'config'), 'host config');
  const hostNs = readFileSync(`/proc/${process.pid}/status`, 'utf8'); assert.ok(hostNs);
  writeFileSync(join(f.source, 'probe.mjs'), `
import assert from 'node:assert/strict';
import {existsSync, writeFileSync, readlinkSync} from 'node:fs';
assert.equal(existsSync(${JSON.stringify(secret)}),false);
assert.equal(existsSync('/work/app/.git'),false);
assert.equal(existsSync('/home/check/.claude'),false);
assert.equal(existsSync('/home/check/.config/gh'),false);
assert.equal(process.env.GH_TOKEN,undefined);
assert.equal(process.env.NODE_OPTIONS,undefined);
assert.throws(()=>writeFileSync('/usr/cw-test','x'));
assert.throws(()=>writeFileSync('node_modules/sentinel','changed'));
assert.notEqual(readlinkSync('/proc/self/ns/pid'),${JSON.stringify((await import('node:fs')).readlinkSync('/proc/self/ns/pid'))});
assert.notEqual(readlinkSync('/proc/self/ns/net'),${JSON.stringify((await import('node:fs')).readlinkSync('/proc/self/ns/net'))});
`);
  const prev = process.env.GH_TOKEN; process.env.GH_TOKEN = 'FAKE_TEST_TOKEN';
  try { assert.equal((await invoke(f)).ok, true); } finally { if (prev === undefined) delete process.env.GH_TOKEN; else process.env.GH_TOKEN = prev; }
  assert.equal(readFileSync(join(f.snapshot,'node_modules/sentinel'),'utf8'),'approved');
});
test('real bwrap: host TCP inaccessible by numeric IP, local loopback works, no resolver', async (t) => {
  const server = createServer(s => s.end('host'));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = server.address().port;
  const f = fixture(t, `
import assert from 'node:assert/strict';
import {createConnection,createServer} from 'node:net';
import {existsSync,readFileSync} from 'node:fs';
const blocked=await new Promise(r=>{const s=createConnection({host:'127.0.0.1',port:${port}});s.on('connect',()=>{s.destroy();r(false)});s.on('error',()=>r(true));s.setTimeout(500,()=>{s.destroy();r(true)});});
assert.equal(blocked,true);
for (const host of ['192.0.2.1','2001:db8::1']) {
  const denied=await new Promise(r=>{const s=createConnection({host,port:9});s.on('connect',()=>{s.destroy();r(false)});s.on('error',()=>r(true));s.setTimeout(500,()=>{s.destroy();r(true)});});
  assert.equal(denied,true);
}
assert.equal(existsSync('/etc/resolv.conf'),false);
assert.deepEqual(readFileSync('/proc/net/dev','utf8').split('\\n').slice(2).filter(x=>x.includes(':')).map(x=>x.split(':')[0].trim()),['lo']);
assert.equal(readFileSync('/proc/net/route','utf8').trim().split('\\n').length,1);
const server=createServer(s=>s.end('ok'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
await new Promise((r,j)=>{const s=createConnection({host:'127.0.0.1',port:server.address().port});s.on('data',b=>assert.equal(b.toString(),'ok'));s.on('end',r);s.on('error',j);});
await new Promise(r=>server.close(r));
`);
  assert.equal((await invoke(f)).ok, true);
});
for (const file of ['package.json','package-lock.json']) test(`modified ${file} rejected before execution`, async t => {
  const f = fixture(t); writeFileSync(join(f.source,file),'changed');
  assert.equal((await invoke(f)).reason,'SNAPSHOT_MANIFEST_MISMATCH');
});
test('dependency content tampering rejected', async t => {
  const f = fixture(t); writeFileSync(join(f.snapshot,'node_modules/sentinel'),'changed');
  assert.equal((await invoke(f)).reason,'SNAPSHOT_INTEGRITY');
});
test('missing snapshot fails without install', async t => {
  const f=fixture(t); rmSync(join(f.snapshot,'seal.json'));
  assert.equal((await invoke(f)).reason,'PREPARATION_FAILED');
});
test('manifest symlink rejected before host file read', async t => {
  const f=fixture(t); rmSync(join(f.source,'package.json')); symlinkSync('/etc/passwd',join(f.source,'package.json'));
  assert.equal((await invoke(f)).reason,'INVALID_MANIFEST_FILE');
});
test('manifest FIFO rejected without blocking preparation', async t => {
  const f=fixture(t); rmSync(join(f.source,'package-lock.json'));
  assert.equal(spawnSync('/usr/bin/mkfifo',[join(f.source,'package-lock.json')]).status,0);
  assert.equal((await invoke(f)).reason,'INVALID_MANIFEST_FILE');
});
test('source symlink to host rejected', async t => {
  const f=fixture(t); symlinkSync('/etc/passwd',join(f.source,'escape'));
  assert.equal((await invoke(f)).reason,'SOURCE_LINK_OR_SPECIAL_FILE');
});
test('source env file is not copied into sandbox', async t => {
  const f=fixture(t); writeFileSync(join(f.source,'.env'),'FAKE_SECRET');
  assert.equal((await invoke(f)).reason,'SOURCE_SECRET_FILE');
});
test('snapshot symlink escape rejected', async t => {
  const f=fixture(t); symlinkSync('/etc/passwd',join(f.snapshot,'node_modules/escape'));
  assert.equal((await invoke(f)).reason,'SNAPSHOT_LINK_ESCAPE');
});
test('absent bwrap fails closed', async t => {
  const f=fixture(t,`throw new Error('MUST_NOT_RUN')`);
  assert.equal((await invoke(f,{bwrap:'/nonexistent-cw-bwrap'})).reason,'SANDBOX_START_FAILED');
});
test('bwrap nonzero fails closed', async t => {
  const f=fixture(t); assert.equal((await invoke(f,{bwrap:'/usr/bin/false'})).reason,'CHECK_FAILED');
});
test('failed check output discarded', async t => {
  const f=fixture(t,`console.error('FAKE_SECRET');process.exit(7)`);
  const r=await invoke(f); assert.equal(r.ok,false); assert.equal(r.exitCode,7); assert.ok(!JSON.stringify(r).includes('FAKE_SECRET'));
});
test('output flood stopped', async t => {
  const f=fixture(t,`import {writeSync} from 'node:fs';while(true)writeSync(1,'x'.repeat(65536))`);
  assert.equal((await invoke(f)).reason,'OUTPUT_LIMIT');
});
test('PAUSE before execution', async t => {
  const f=fixture(t); const pauseFile=join(f.root,'PAUSE'); writeFileSync(pauseFile,'');
  assert.equal((await invoke(f,{pauseFile})).reason,'CANCELLED');
});
for (const mode of ['pause','abort','timeout']) test(`running ${mode} kills detached descendants`, async t => {
  const marker=`cw-child-${process.pid}-${mode}-${Date.now()}`;
  const f=fixture(t,`import {spawn} from 'node:child_process';spawn('/usr/bin/node',['-e','setInterval(()=>{},1000)',${JSON.stringify(marker)}],{detached:true,stdio:'ignore'});setInterval(()=>{},1000);`);
  const pauseFile=join(f.root,'PAUSE'), controller=new AbortController();
  const p=invoke(f,{pauseFile,signal:controller.signal,timeoutMs:mode==='timeout'?1500:8000});
  const active=()=>readdirSync('/proc').filter(x=>/^\d+$/.test(x)).some(pid=>{try{return readFileSync(`/proc/${pid}/cmdline`,'utf8').includes(marker)}catch{return false}});
  for(let i=0;i<40&&!active();i++)await delay(25);
  assert.ok(active(),'descendant must be observed running before cancellation');
  if(mode==='pause')writeFileSync(pauseFile,'');
  if(mode==='abort')controller.abort();
  const r=await p; assert.equal(r.reason,mode==='timeout'?'TIMEOUT':'CANCELLED');
  for(let i=0;i<20&&active();i++)await delay(25);
  assert.equal(active(),false,'no surviving child');
});
test('production --once never launches a configured agent or gh', () => {
  const runner=fileURLToPath(new URL('../runner.mjs',import.meta.url));
  const r=spawnSync(process.execPath,[runner,'--once'],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',RUNNER_CLAUDE_BIN:'/usr/bin/false',RUNNER_GH_BIN:'/usr/bin/false'}});
  assert.equal(r.status,2); assert.match(r.stderr,/CHECK_ONLY_REQUIRED/);
});
test('production CLI only emits structured status, no fake secret', t => {
  const f=fixture(t,`console.log('FAKE_SECRET')`);
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('../runner.mjs',import.meta.url)),'--check-only',f.source,f.snapshot],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr); assert.equal(JSON.parse(r.stdout).reason,'PASSED'); assert.ok(!(r.stdout+r.stderr).includes('FAKE_SECRET'));
});
test('fake agent process -> prepared source -> real check, no external publishing', async t => {
  const f=fixture(t);
  const fake=join(f.root,'fake-agent.mjs');
  writeFileSync(fake,`import {writeFileSync} from 'node:fs';writeFileSync('probe.mjs',"console.log('FAKE_AGENT_SECRET')");`);
  const agent=spawnSync(process.execPath,[fake],{cwd:f.source,env:{PATH:'/usr/bin:/bin'},encoding:'utf8'});
  assert.equal(agent.status,0);
  const r=await invoke(f); assert.equal(r.ok,true); assert.ok(!JSON.stringify(r).includes('FAKE_AGENT_SECRET'));
  assert.equal(existsSync(join(f.source,'.git')),false);
});
test('review regression: chmod inside check does not leak private tree', async t => {
  const before=new Set(readdirSync(tmpdir()).filter(n=>n.startsWith('cw-check-')));
  const newTrees=()=>readdirSync(tmpdir()).filter(n=>n.startsWith('cw-check-')&&!before.has(n));
  t.after(()=>{
    for(const n of newTrees()){
      const p=join(tmpdir(),n);
      spawnSync('/usr/bin/chmod',['-R','u+rwX','--',p]);
      rmSync(p,{recursive:true,force:true});
    }
  });
  const f=fixture(t,"import{mkdirSync,writeFileSync,chmodSync}from'node:fs';mkdirSync('locked');writeFileSync('locked/file','x');chmodSync('locked',0);");
  const r=await invoke(f);
  assert.equal(r.reason,'PASSED',JSON.stringify(r));
  assert.deepEqual(newTrees(),[]);
});
test('review regression: dangling PAUSE link stops execution',async t=>{
  const f=fixture(t),pauseFile=join(f.root,'PAUSE');
  symlinkSync(join(f.root,'absent'),pauseFile);
  assert.equal((await invoke(f,{pauseFile})).reason,'CANCELLED');
});
test('review regression: inaccessible PAUSE location stops execution',async t=>{
  const f=fixture(t),p=join(f.root,'locked-pause');mkdirSync(p);
  const {chmodSync}=await import('node:fs');
  chmodSync(p,0);
  try { assert.equal((await invoke(f,{pauseFile:join(p,'PAUSE')})).reason,'CANCELLED'); }
  finally { chmodSync(p,0o700); }
});
test('review regression: empty explicit PAUSE path rejected',async t=>{
  const f=fixture(t);
  assert.equal((await invoke(f,{pauseFile:''})).reason,'INVALID_PAUSE_PATH');
});
test('review regression: nested dist source remains in checked app',async t=>{
  const f=fixture(t,"import assert from'node:assert/strict';import{readFileSync}from'node:fs';assert.equal(readFileSync('src/dist/source.txt','utf8'),'real source');");
  mkdirSync(join(f.source,'src/dist'),{recursive:true});writeFileSync(join(f.source,'src/dist/source.txt'),'real source');
  assert.equal((await invoke(f)).reason,'PASSED');
});

test('review cleanup never chmods symlink target outside private tree',async t=>{
  const {chmodSync,statSync}=await import('node:fs');
  const f=fixture(t);
  const outside=join(f.root,'outside');mkdirSync(outside);writeFileSync(join(outside,'keep'),'untouched');
  chmodSync(outside,0o500);
  writeFileSync(join(f.source,'probe.mjs'),"import{symlinkSync,mkdirSync,chmodSync}from'node:fs';symlinkSync("+JSON.stringify(outside)+",'outside-link');mkdirSync('locked');chmodSync('locked',0);");
  try {
    assert.equal((await invoke(f)).reason,'PASSED');
    assert.equal(statSync(outside).mode&0o777,0o500);
    assert.equal(readFileSync(join(outside,'keep'),'utf8'),'untouched');
  } finally { chmodSync(outside,0o700); }
});
test('review PAUSE invalid explicit values and non-directory parent fail closed',async t=>{
  const f=fixture(t);
  for(const pauseFile of [null,12,'bad\0path'])assert.equal((await invoke(f,{pauseFile})).reason,'INVALID_PAUSE_PATH');
  const file=join(f.root,'regular');writeFileSync(file,'x');
  assert.equal((await invoke(f,{pauseFile:join(file,'PAUSE')})).reason,'CANCELLED');
});
test('review exclude generated root paths but preserve nested test-results',async t=>{
  const f=fixture(t,"import assert from'node:assert/strict';import{existsSync}from'node:fs';assert.ok(existsSync('src/test-results/real.txt'));for(const p of ['dist','test-results','playwright-report','src/node_modules','src/.git'])assert.equal(existsSync(p),false);");
  for(const rel of ['dist','test-results','playwright-report','src/test-results','src/node_modules','src/.git']){
    mkdirSync(join(f.source,rel),{recursive:true});writeFileSync(join(f.source,rel,'real.txt'),'x');
  }
  assert.equal((await invoke(f)).reason,'PASSED');
});
