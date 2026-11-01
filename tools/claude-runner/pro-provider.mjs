// Trusted host adapter. Model tools are disabled; the CLI itself is NOT OS isolated.
import { spawn, execFileSync } from 'node:child_process';
import { constants, lstatSync, realpathSync, mkdirSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
export const MODEL = 'claude-sonnet-5-5';
export const CALL_MS = 300000;
export const MAX_CALLS = 3;
const fail = code => { throw new Error(code); };
export function stopped(signal, pauseFile = join(homedir(), '.claude-runner/PAUSE')) {
  if (signal?.aborted) return true;
  try { lstatSync(pauseFile); return true; } catch (e) { return e.code !== 'ENOENT'; }
}
export function stateDirectory(state) {
  if (typeof state !== 'string' || resolve(state) !== state) fail('INVALID_STATE');
  mkdirSync(state, { recursive: true, mode: 0o700 });
  if (realpathSync(state) !== state || !lstatSync(state).isDirectory()) fail('INVALID_STATE');
}
function exists(path) { try { lstatSync(path); return true; } catch(e) { if(e.code==='ENOENT') return false; throw e; } }
export function claimCall(state) {
  stateDirectory(state);
  if (exists(join(state, 'STOP'))) fail('TASK_STOPPED');
  for (let index = 1; index <= MAX_CALLS; index++) {
    try {
      const fd = openSync(join(state, `call-${index}.json`), constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
      try { writeFileSync(fd, JSON.stringify({ index, reservedMs: CALL_MS, model: MODEL, started: new Date().toISOString() })+'\n'); }
      finally { closeSync(fd); }
      return index;
    } catch(e) { if(e.code!=='EEXIST') throw e; }
  }
  fail('CALL_BUDGET_EXHAUSTED');
}
export function blockTask(state) {
  try { writeFileSync(join(state, 'STOP'), 'Provider failed; no automatic retry.\n', { flag: 'wx', mode: 0o600 }); }
  catch(e) { if(e.code!=='EEXIST') throw e; }
}
export function providerEnvironment() {
  return { HOME: homedir(), PATH: join(homedir(), '.local/bin')+':/usr/bin:/bin', LANG: 'C.UTF-8', DISABLE_AUTOUPDATER: '1' };
}
export function verifyPro() {
  const cli = join(homedir(), '.local/bin/claude');
  const auth = JSON.parse(execFileSync(cli, ['auth','status'], { env: providerEnvironment(), cwd:'/tmp', encoding:'utf8', timeout:15000, maxBuffer:65536, stdio:['ignore','pipe','pipe'] }));
  if (!(auth.loggedIn===true && auth.authMethod==='claude.ai' && auth.apiProvider==='firstParty' && auth.subscriptionType==='pro')) fail('PRO_AUTH_REQUIRED');
  const marker=lstatSync(join(homedir(), '.claude-runner/CREDITS_OFF_CONFIRMED'));
  if(!marker.isFile() || marker.isSymbolicLink()) fail('CREDITS_CONFIRMATION_REQUIRED');
  return { authMethod:auth.authMethod, apiProvider:auth.apiProvider, subscriptionType:auth.subscriptionType };
}
// Exported only for deterministic subprocess supervision tests. No issue/proposal selects commands.
export async function boundedProcess(command, args, { input, env, signal, pauseFile, timeoutMs=CALL_MS, maxBytes=1024*1024 }={}) {
  if(stopped(signal,pauseFile)) fail('CANCELLED');
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>CALL_MS) fail('INVALID_TIMEOUT');
  return await new Promise((done,reject)=>{
    const child=spawn(command,args,{cwd:'/tmp',env,detached:true,stdio:['pipe','pipe','pipe']});
    let reason=null,bytes=0;const chunks=[];
    const halt=code=>{reason??=code;if(child.pid){try{process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')reason='TERMINATION_FAILED';}}};
    const cancel=()=>halt('CANCELLED');
    const timer=setTimeout(()=>halt('PROVIDER_TIMEOUT'),timeoutMs);
    const poll=setInterval(()=>{if(stopped(signal,pauseFile))cancel();},100);
    signal?.addEventListener('abort',cancel,{once:true});
    if(signal?.aborted)cancel();
    for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{
      bytes+=chunk.length;if(bytes>maxBytes){halt('OUTPUT_LIMIT');return;}
      if(stream===child.stdout)chunks.push(chunk);
    });
    child.on('error',()=>{reason??='PROVIDER_FAILED';});
    child.stdin.on('error',()=>halt('PROVIDER_FAILED'));
    child.stdin.end(input);
    child.on('close',code=>{
      clearTimeout(timer);clearInterval(poll);signal?.removeEventListener('abort',cancel);
      if(reason||code!==0)reject(new Error(reason??'PROVIDER_FAILED'));
      else done(Buffer.concat(chunks).toString('utf8'));
    });
  });
}
export async function callPro({prompt,state,signal,pauseFile}) {
  if(typeof prompt!=='string'||Buffer.byteLength(prompt)>512*1024)fail('INVALID_PROMPT');
  if(stopped(signal,pauseFile))fail('CANCELLED');
  stateDirectory(state);
  if(exists(join(state,'STOP')))fail('TASK_STOPPED');
  let auth;
  try{auth=verifyPro();}catch{blockTask(state);fail('PRO_AUTH_REQUIRED');}
  if(stopped(signal,pauseFile))fail('CANCELLED');
  const index=claimCall(state);
  try {
    const raw=await boundedProcess(join(homedir(),'.local/bin/claude'),[
      '-p','--model',MODEL,'--safe-mode','--tools','','--strict-mcp-config',
      '--no-session-persistence','--max-turns','1','--output-format','json','--permission-mode','dontAsk',
      '--settings','{"autoContinueAtUsageLimit":false}'
    ],{input:prompt,env:providerEnvironment(),signal,pauseFile});
    const e=JSON.parse(raw);
    if(e.is_error!==false||e.subtype!=='success'||e.num_turns!==1||typeof e.result!=='string'||!e.result.trim()||e.permission_denials?.length)fail('PROVIDER_FAILED');
    const models=Object.keys(e.modelUsage??{});
    if(models.length!==1||models[0]!==MODEL)fail('MODEL_MISMATCH');
    const metadata={ok:true,index,model:MODEL,numTurns:e.num_turns,...auth,credentialCopy:false};
    writeFileSync(join(state,`result-${index}.json`),JSON.stringify(metadata,null,2)+'\n',{flag:'wx',mode:0o600});
    return {result:e.result,metadata};
  } catch(e) {
    blockTask(state);
    const safe=new Set(['CANCELLED','PROVIDER_TIMEOUT','OUTPUT_LIMIT','MODEL_MISMATCH']);
    throw new Error(safe.has(e.message)?e.message:'PROVIDER_FAILED');
  }
}
