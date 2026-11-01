import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {claimCall,blockTask,boundedProcess,providerEnvironment,stopped} from '../pro-provider.mjs';
const fixture=t=>{const dir=mkdtempSync(join(tmpdir(),'cw-provider-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;};
test('three durable 5-minute reservations then stop; provider error permanently stops next calls',t=>{
 const dir=fixture(t);assert.equal(claimCall(dir),1);assert.equal(claimCall(dir),2);assert.equal(claimCall(dir),3);
 assert.throws(()=>claimCall(dir),/CALL_BUDGET_EXHAUSTED/);
 const reserved=[1,2,3].map(i=>JSON.parse(readFileSync(join(dir,`call-${i}.json`))).reservedMs);
 assert.equal(reserved.reduce((a,b)=>a+b),900000);
 const other=join(dir,'other');claimCall(other);blockTask(other);assert.throws(()=>claimCall(other),/TASK_STOPPED/);
});
test('state symlink rejected and existing claim cannot be overwritten',t=>{
 const dir=fixture(t);symlinkSync(dir,join(dir,'alias'));assert.throws(()=>claimCall(join(dir,'alias')),/INVALID_STATE/);
 writeFileSync(join(dir,'call-1.json'),'original');assert.equal(claimCall(dir),2);assert.equal(readFileSync(join(dir,'call-1.json'),'utf8'),'original');
});
test('provider environment never inherits API keys or alternate providers',()=>{
 process.env.ANTHROPIC_API_KEY='fake-secret';process.env.CLAUDE_CODE_USE_BEDROCK='1';
 try{const env=providerEnvironment();assert.deepEqual(Object.keys(env).sort(),['DISABLE_AUTOUPDATER','HOME','LANG','PATH']);assert.equal(JSON.stringify(env).includes('fake-secret'),false);}
 finally{delete process.env.ANTHROPIC_API_KEY;delete process.env.CLAUDE_CODE_USE_BEDROCK;}
});
test('PAUSE dangling link and aborted signal stop before subprocess',async t=>{
 const dir=fixture(t),pause=join(dir,'pause');symlinkSync(join(dir,'missing'),pause);assert.equal(stopped(null,pause),true);
 await assert.rejects(boundedProcess('/bin/echo',['no'],{pauseFile:pause}),/CANCELLED/);
 const abort=new AbortController();abort.abort();await assert.rejects(boundedProcess('/bin/echo',['no'],{signal:abort.signal,pauseFile:join(dir,'absent')}),/CANCELLED/);
});
test('subprocess input/output roundtrip',async t=>{
 const dir=fixture(t);assert.equal(await boundedProcess('/bin/cat',[],{input:'한글🙂',pauseFile:join(dir,'absent')}),'한글🙂');
});
test('nonzero output is discarded, not exposed in errors',async t=>{
 const dir=fixture(t);await assert.rejects(boundedProcess('/usr/bin/node',['-e',"console.error('FAKE_SECRET');process.exit(1)"],{input:'',pauseFile:join(dir,'absent')}),e=>e.message==='PROVIDER_FAILED');
});
test('timeout and output limit kill the process',async t=>{
 const dir=fixture(t),pauseFile=join(dir,'absent');
 await assert.rejects(boundedProcess('/usr/bin/node',['-e','setInterval(()=>{},1000)'],{input:'',pauseFile,timeoutMs:30}),/PROVIDER_TIMEOUT/);
 await assert.rejects(boundedProcess('/usr/bin/node',['-e',"process.stdout.write('x'.repeat(10000));setInterval(()=>{},1000)"],{input:'',pauseFile,maxBytes:100}),/OUTPUT_LIMIT/);
});
test('PAUSE during running subprocess cancels it',async t=>{
 const dir=fixture(t),pauseFile=join(dir,'pause');const timer=setTimeout(()=>writeFileSync(pauseFile,'pause'),50);
 try{await assert.rejects(boundedProcess('/usr/bin/node',['-e','setInterval(()=>{},1000)'],{input:'',pauseFile}),/CANCELLED/);}finally{clearTimeout(timer);}
});
