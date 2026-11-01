#!/usr/bin/env node
// Explicit one-shot Issue #10 experiment, not a general/unattended runner.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck } from './isolation.mjs';
import { DOCUMENT_PATH, DOCUMENT_CONTENT, runRestrictedBridge } from './restricted-bridge.mjs';

const URL='https://github.com/ronarkim-max/creative-workstation.git';
const BRANCH='codex/one-shot-e2e-issue-11';
const args=process.argv.slice(2);
if(args.length!==5 || args[0]!=='--approved-issue11-once' || !/^[a-f0-9]{40}$/.test(args[4])){
  console.error('EXPLICIT_ISSUE11_APPROVAL_REQUIRED');process.exit(2);
}
const issueFile=resolve(args[1]),snapshot=resolve(args[2]),state=resolve(args[3]),base=args[4];
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const work=join(state,'worktree'),pauseFile=join(homedir(),'.claude-runner/PAUSE');
const controller=new AbortController();
const stop=()=>controller.abort();
process.on('SIGINT',stop);process.on('SIGTERM',stop);
const paused=()=>{
  if(controller.signal.aborted)return true;
  try{lstatSync(pauseFile);return true;}catch(e){return e.code!=='ENOENT';}
};
const gate=()=>{if(paused())throw new Error('CANCELLED');};
const git=(cwd,...a)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-c','commit.gpgsign=false',...a],{cwd,encoding:'utf8',maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});
const assert=(ok)=>{if(!ok)throw new Error('PREFLIGHT_OR_DIFF_REJECTED');};
const proEnv={HOME:homedir(),PATH:join(homedir(),'.local/bin')+':/usr/bin:/bin',LANG:'C.UTF-8',DISABLE_AUTOUPDATER:'1'};
const cli=join(homedir(),'.local/bin/claude');
const cliRead=(...a)=>execFileSync(cli,a,{env:proEnv,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
let mainBefore,summary;
function safeWrite(name,value){writeFileSync(join(state,name),JSON.stringify(value,null,2)+'\n',{mode:0o600});}
async function provider(prompt){
  gate();
  return await new Promise((done,reject)=>{
    const child=spawn(cli,['-p','--safe-mode','--tools','','--strict-mcp-config','--no-session-persistence','--max-turns','1','--output-format','json','--permission-mode','dontAsk','--settings','{"autoContinueAtUsageLimit":false}'],{
      cwd:'/tmp',env:proEnv,detached:true,stdio:['pipe','pipe','pipe']
    });
    let stdout='',stderr='',size=0,failed=false;
    const halt=()=>{failed=true;if(child.pid){try{process.kill(-child.pid,'SIGKILL');}catch{}}};
    const timer=setTimeout(halt,120000),poll=setInterval(()=>{if(paused())halt();},100);
    for(const [stream,key] of [[child.stdout,'stdout'],[child.stderr,'stderr']])stream.on('data',chunk=>{
      size+=chunk.length;if(size>1024*1024){halt();return;}
      if(key==='stdout')stdout+=chunk.toString('utf8');else stderr+=chunk.toString('utf8');
    });
    child.on('error',()=>{failed=true;});
    child.stdin.on('error',()=>{failed=true;});child.stdin.end(prompt);
    child.on('close',code=>{
      clearTimeout(timer);clearInterval(poll);
      if(failed||code!==0){safeWrite('provider-status.json',{ok:false,reason:'PROVIDER_FAILED',exitCode:code,invocations:1});reject(new Error('PROVIDER_FAILED'));return;}
      try{
        const envelope=JSON.parse(stdout);
        assert(envelope.is_error===false&&envelope.num_turns===1&&envelope.subtype==='success'&&typeof envelope.result==='string');
        // Save only operational metadata and the strictly validated artifact in the caller.
        safeWrite('provider-status.json',{ok:true,invocations:1,num_turns:envelope.num_turns,subtype:envelope.subtype,
          models:Object.keys(envelope.modelUsage??{}),costBasis:Object.values(envelope.modelUsage??{}).map(x=>x.costBasis),
          permissionDenials:envelope.permission_denials?.length??0});
        done(envelope.result);
      }catch{reject(new Error('PROVIDER_FAILED'));}
    });
  });
}
try{
  gate();assert(git(repo,'status','--porcelain').trim()==='');assert(git(repo,'rev-parse','HEAD').trim()===base);
  const issue=JSON.parse(readFileSync(issueFile,'utf8'));assert(issue.issue_number===11);
  assert(!existsSync(join(repo,DOCUMENT_PATH)));
  const auth=JSON.parse(cliRead('auth','status'));
  assert(auth.loggedIn===true&&auth.authMethod==='claude.ai'&&auth.apiProvider==='firstParty'&&auth.subscriptionType==='pro');
  assert(existsSync(join(homedir(),'.claude-runner/CREDITS_OFF_CONFIRMED')));
  mkdirSync(state,{recursive:true,mode:0o700});assert(realpathSync(state)===state);
  safeWrite('preflight.json',{base,issue:11,authMethod:auth.authMethod,apiProvider:auth.apiProvider,subscriptionType:auth.subscriptionType,
    version:cliRead('--version').trim(),credentialCopy:false,apiAuthenticationEnvironment:false,
    creditsOff:'existing user confirmation marker; not independent account billing verification'});
  mainBefore=git(repo,'ls-remote',URL,'refs/heads/main').trim().split(/\s/)[0];
  assert(/^[a-f0-9]{40}$/.test(mainBefore));
  const exactUntracked='?? '+DOCUMENT_PATH+'\0';
  const verifyUntracked=()=>assert(git(work,'status','--porcelain=v1','-z','--untracked-files=all')===exactUntracked);
  const r=await runRestrictedBridge({issue,stopped:paused,
    claimAttempt:async()=>{
      try{writeFileSync(join(state,'attempt.json'),JSON.stringify({issue:11,base,started:new Date().toISOString(),maxProviderCalls:1})+'\n',{flag:'wx',mode:0o600});return true;}
      catch(e){if(e.code==='EEXIST')return false;throw e;}
    },
    provider,
    writeArtifact:async artifact=>{
      gate();assert(!existsSync(work));
      git(repo,'worktree','add','-b',BRANCH,work,base);
      const path=join(work,artifact.path),parent=dirname(path);assert(realpathSync(parent)===parent);
      writeFileSync(path,artifact.content,{flag:'wx',mode:0o644});assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink());
      verifyUntracked();safeWrite('artifact.json',artifact);
    },
    check:async()=>{
      gate();verifyUntracked();
      const checked=await runCheck({source:join(work,'app'),snapshot,pauseFile,signal:controller.signal});
      safeWrite('check.json',checked);return checked;
    },
    publish:async()=>{
      gate();verifyUntracked();
      assert(readFileSync(join(work,DOCUMENT_PATH),'utf8')===DOCUMENT_CONTENT);
      git(work,'add','--',DOCUMENT_PATH);
      assert(git(work,'diff','--cached','--numstat').trim()==='1\t0\t'+DOCUMENT_PATH);
      git(work,'commit','-m','docs: restricted Claude Pro bridge smoke test (Refs #11)');
      gate();
      assert(git(work,'diff',base,'HEAD','--numstat').trim()==='1\t0\t'+DOCUMENT_PATH);
      assert(git(work,'show','HEAD:'+DOCUMENT_PATH)===DOCUMENT_CONTENT);
      assert(git(work,'status','--porcelain').trim()==='');
      git(work,'push',URL,'refs/heads/'+BRANCH+':refs/heads/'+BRANCH);
      const head=git(work,'rev-parse','HEAD').trim();
      const mainAfter=git(work,'ls-remote',URL,'refs/heads/main').trim().split(/\s/)[0];
      assert(mainAfter===mainBefore);
      return {branch:BRANCH,head,base,mainBefore,mainAfter,document:DOCUMENT_PATH,diff:{files:1,additions:1,deletions:0},prCreated:false};
    }
  });
  summary={...r,scope:'document-only single invocation',base,authMethod:'claude.ai',subscriptionType:'pro',credentialCopy:false};
  safeWrite('result.json',summary);
  console.log(JSON.stringify(summary));
  process.exitCode=r.ok?0:1;
}catch{
  summary={ok:false,reason:'PREFLIGHT_OR_COORDINATION_FAILED',base,issue:11};
  if(existsSync(state))safeWrite('result.json',summary);
  console.log(JSON.stringify(summary));process.exitCode=1;
}finally{process.off('SIGINT',stop);process.off('SIGTERM',stop);}
