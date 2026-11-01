// Work-owned adapter: no model tools; same Pro boundary; cumulative reserved budget.
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,writeSync,existsSync,openSync,closeSync,constants} from 'node:fs';
import {StringDecoder} from 'node:string_decoder';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {stopped,verifyPro,providerEnvironment,stateDirectory,blockTask} from './pro-provider.mjs';
export {stopped};
export function reserve(state,{resumeIssue22=false}={}) {
 stateDirectory(state);
 const exception=resumeIssue22&&state.endsWith('/issue-22-command')&&existsSync(join(state,'STOP'))&&!existsSync(join(state,'call-2.json'))&&existsSync(join(state,'call-1.json'));
 if(existsSync(join(state,'STOP'))&&!exception)throw Error('TASK_STOPPED');
 let spent=0;
 for(let i=1;i<=3;i++)if(existsSync(join(state,`call-${i}.json`))){const c=JSON.parse(readFileSync(join(state,`call-${i}.json`)));if(!Number.isInteger(c.reservedMs)||c.reservedMs<1)throw Error('BAD_LEDGER');spent+=c.reservedMs;}
 if(spent>=900000)throw Error('CALL_BUDGET_EXHAUSTED');
 for(let index=1;index<=3;index++){
  const p=join(state,`call-${index}.json`);let fd;
  try{fd=openSync(p,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY,0o600);}catch(e){if(e.code==='EEXIST')continue;throw e;}
  const item={index,reservedMs:Math.min(600000,900000-spent),model:'opus',effort:'medium',started:new Date().toISOString(),stream:true};
  try{writeFileSync(fd,JSON.stringify(item));}finally{closeSync(fd);}return item;
 }throw Error('CALL_BUDGET_EXHAUSTED');
}
export async function collect(command,args,{input,env,signal,timeoutMs,state,index,pauseFile}){
 const started=Date.now(),metrics={inputBytes:Buffer.byteLength(input),firstEventMs:null,firstTextMs:null,firstThinkingMs:null,textBytes:0,stdoutBytes:0,stderrBytes:0,elapsedMs:0,reason:null};
 const partial=join(state,`partial-${index}.txt`),partialFd=openSync(partial,'wx',0o600),decoder=new StringDecoder('utf8');let lastProgress=0;
 return await new Promise((resolve,reject)=>{
  const child=spawn(command,args,{cwd:'/tmp',env,detached:true,stdio:['pipe','pipe','pipe']});let pending='',result,reason=null;
  const halt=why=>{reason??=why;try{if(child.pid)process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')reason='TERMINATION_FAILED';}};
  const delta=text=>{metrics.firstTextMs??=Date.now()-started;metrics.textBytes+=Buffer.byteLength(text);writeSync(partialFd,text);};
  const line=s=>{if(!s.trim())return;let e;try{e=JSON.parse(s);}catch{halt('INVALID_STREAM');return;}
   metrics.firstEventMs??=Date.now()-started;
   if(e.type==='stream_event'&&e.event?.type==='content_block_delta'){
    const d=e.event.delta;if(d?.type==='text_delta'&&typeof d.text==='string')delta(d.text);
    if(d?.type==='thinking_delta')metrics.firstThinkingMs??=Date.now()-started;
   }
   if(e.type==='result')result=e;
   if(Date.now()-lastProgress>1000){lastProgress=Date.now();writeFileSync(join(state,`progress-${index}.json`),JSON.stringify({...metrics,elapsedMs:Date.now()-started}));}
  };
  child.stdout.on('data',buf=>{metrics.stdoutBytes+=buf.length;if(metrics.stdoutBytes+metrics.stderrBytes>8*1024*1024){halt('OUTPUT_LIMIT');return;}pending+=decoder.write(buf);let cut;while((cut=pending.indexOf('\n'))>=0){line(pending.slice(0,cut));pending=pending.slice(cut+1);}});
  child.stderr.on('data',buf=>{metrics.stderrBytes+=buf.length;if(metrics.stdoutBytes+metrics.stderrBytes>8*1024*1024)halt('OUTPUT_LIMIT');});
  const cancel=()=>halt('CANCELLED');signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>halt('PROVIDER_TIMEOUT'),timeoutMs),poll=setInterval(()=>{if(stopped(signal,pauseFile))cancel();},100);
  if(stopped(signal,pauseFile))cancel();
  child.on('error',()=>{reason??='PROVIDER_FAILED';});child.stdin.on('error',()=>halt('PROVIDER_FAILED'));child.stdin.end(input);
  child.on('close',code=>{clearTimeout(timer);clearInterval(poll);signal?.removeEventListener('abort',cancel);pending+=decoder.end();if(pending)line(pending);closeSync(partialFd);metrics.elapsedMs=Date.now()-started;metrics.reason=reason??(code===0?'COMPLETE':'PROVIDER_FAILED');writeFileSync(join(state,`metrics-${index}.json`),JSON.stringify(metrics,null,2));
   if(reason||code!==0||!result)return reject(Error(reason??'PROVIDER_FAILED'));
   resolve({result,metrics});
  });
 });
}
export async function callPro({prompt,state,signal,pauseFile,resumeIssue22=false}){
 if(typeof prompt!=='string'||Buffer.byteLength(prompt)>512*1024)throw Error('INVALID_PROMPT');
 if(stopped(signal,pauseFile))throw Error('CANCELLED');
 const auth=verifyPro(),reservation=reserve(state,{resumeIssue22});
 try{
  const {result:e,metrics}=await collect(join(homedir(),'.local/bin/claude'),['-p','--model','opus','--effort','medium','--safe-mode','--tools','','--strict-mcp-config','--no-session-persistence','--max-turns','1','--output-format','stream-json','--verbose','--include-partial-messages','--permission-mode','dontAsk','--settings','{"autoContinueAtUsageLimit":false}'],{input:prompt,env:providerEnvironment(),signal,pauseFile,timeoutMs:reservation.reservedMs,state,index:reservation.index});
  const models=Object.keys(e.modelUsage??{});
  if(e.is_error!==false||e.subtype!=='success'||e.num_turns!==1||typeof e.result!=='string'||!e.result.trim()||e.permission_denials?.length)throw Error('PROVIDER_FAILED');
  if(models.length!==1||!/^claude-opus-[a-z0-9.-]+$/.test(models[0]))throw Error('MODEL_MISMATCH');
  const metadata={ok:true,index:reservation.index,model:models[0],numTurns:1,...auth,credentialCopy:false,metrics};
  writeFileSync(join(state,`result-${reservation.index}.json`),JSON.stringify(metadata,null,2),{flag:'wx',mode:0o600});return {result:e.result,metadata};
 }catch(e){blockTask(state);throw e;}
}
