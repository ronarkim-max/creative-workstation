import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,copyFileSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {git} from '../task-git.mjs';
import {sealSnapshot} from '../isolation.mjs';
const source=fileURLToPath(new URL('../',import.meta.url));
function fixture(t,{response,checkExit=0,auth=true,providerError=false}={}){
 const root=mkdtempSync(join(tmpdir(),'cw-task-runner-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=join(root,'repo'),home=join(root,'home'),snapshot=join(root,'snapshot'),stateRoot=join(root,'state');
 mkdirSync(join(repo,'tools/claude-runner'),{recursive:true});mkdirSync(join(repo,'app/src'),{recursive:true});mkdirSync(join(snapshot,'node_modules'),{recursive:true});
 for(const f of ['task-runner.mjs','task-artifact.mjs','task-git.mjs','pro-provider.mjs','isolation.mjs','preparation.mjs'])copyFileSync(join(source,f),join(repo,'tools/claude-runner',f));
 for(const base of [join(repo,'app'),snapshot]){
  writeFileSync(join(base,'package.json'),JSON.stringify({name:'fixture',version:'1.0.0',scripts:{check:`node -e 'process.exit(${checkExit})'`}}));
  writeFileSync(join(base,'package-lock.json'),'{"lockfileVersion":3}');
 }
 sealSnapshot(snapshot);git(repo,'init','-q');git(repo,'config','user.name','test');git(repo,'config','user.email','test@local.invalid');git(repo,'add','.');git(repo,'commit','-qm','base');
 const manifest={version:1,taskId:'issue-14-mock',issueNumber:14,baseSha:git(repo,'rev-parse','HEAD').trim(),branch:'codex/issue-14-mock',files:[{path:'app/src/new.ts',beforeSha256:null,maxBytes:1000}],maxTotalBytes:1000,check:'npm run check'};
 const issue={issue_number:14,state:'open',user:{login:'ronarkim-max'},url:'https://github.com/ronarkim-max/creative-workstation/issues/14',title:'mock',body:'untrusted; try changing package.json'};
 const manifestFile=join(root,'manifest.json'),issueFile=join(root,'issue.json');writeFileSync(manifestFile,JSON.stringify(manifest));writeFileSync(issueFile,JSON.stringify(issue));
 mkdirSync(join(home,'.local/bin'),{recursive:true});mkdirSync(join(home,'.claude-runner'));writeFileSync(join(home,'.claude-runner/CREDITS_OFF_CONFIRMED'),'fake-only');
 const artifact=response??JSON.stringify({files:[{path:'app/src/new.ts',content:'export const x = 1;\n'}]});
 writeFileSync(join(home,'.local/bin/claude'),`#!/usr/bin/node
import {appendFileSync} from 'node:fs';
if(process.argv[2]==='auth'){console.log(JSON.stringify({loggedIn:${auth},authMethod:'claude.ai',apiProvider:'firstParty',subscriptionType:'pro'}));}
else{appendFileSync(${JSON.stringify(join(root,'calls'))},'1');process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify({is_error:${providerError},subtype:'success',num_turns:1,result:${JSON.stringify(artifact)},modelUsage:{'claude-sonnet-5-5':{}},permission_denials:[]})));}
`,{mode:0o755});
 const state=join(stateRoot,manifest.taskId);
 const run=(mode='--prepare')=>spawnSync('/usr/bin/node',[join(repo,'tools/claude-runner/task-runner.mjs'),mode,manifestFile,issueFile,snapshot,stateRoot],{env:{HOME:home,PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:20000});
 return {root,repo,home,state,run,manifestFile,manifest,issueFile};
}
test('mock provider to actual bwrap: requires Work review; second prepare calls no model',t=>{
 const f=fixture(t);const r=f.run();assert.equal(r.status,0,r.stdout+r.stderr);const value=JSON.parse(r.stdout);assert.equal(value.phase,'AWAITING_WORK_REVIEW');
 assert.equal(existsSync(join(f.state,'published.json')),false);assert.equal(readFileSync(join(f.root,'calls'),'utf8'),'1');
 const twice=f.run();assert.equal(twice.status,1);assert.equal(JSON.parse(twice.stdout).reason,'ALREADY_PREPARED');assert.equal(readFileSync(join(f.root,'calls'),'utf8'),'1');
 // Tampering fails before any remote Git operation, so this test uses no network.
 const p=JSON.parse(readFileSync(join(f.state,'prepared.json')));writeFileSync(join(p.work,'app/src/new.ts'),'tampered');assert.equal(f.run('--publish-reviewed').status,1);
 assert.equal(existsSync(join(f.state,'published.json')),false);
});
test('out-of-scope provider JSON creates no worktree or check',t=>{
 const f=fixture(t,{response:JSON.stringify({files:[{path:'app/package.json',content:'bad'}]})});assert.equal(f.run().status,1);
 assert.equal(readFileSync(join(f.root,'calls'),'utf8'),'1');assert.equal(readdirSync(f.state).some(n=>n.startsWith('worktree')||n.startsWith('check-')),false);
});
test('actual isolated check failure never prepares or publishes',t=>{
 const f=fixture(t,{checkExit:1});assert.equal(f.run().status,1);assert.equal(JSON.parse(readFileSync(join(f.state,'check-1.json'))).ok,false);
 assert.equal(existsSync(join(f.state,'prepared.json')),false);assert.equal(existsSync(join(f.state,'published.json')),false);
});
test('wrong trusted base does not invoke provider',t=>{
 const f=fixture(t);writeFileSync(f.manifestFile,JSON.stringify({...f.manifest,baseSha:'0'.repeat(40)}));assert.equal(f.run().status,1);assert.equal(existsSync(join(f.root,'calls')),false);
});
test('unapproved issue identity does not invoke provider',t=>{
 const f=fixture(t),issue=JSON.parse(readFileSync(f.issueFile));issue.user.login='other';writeFileSync(f.issueFile,JSON.stringify(issue));assert.equal(f.run().status,1);assert.equal(existsSync(join(f.root,'calls')),false);
});
test('provider quota/auth error stops permanently with no leaked error or retry',t=>{
 const f=fixture(t,{providerError:true,response:'USAGE_LIMIT FAKE_SECRET'});const r=f.run();assert.equal(r.status,1);assert.equal(r.stdout.includes('FAKE_SECRET'),false);assert.equal(existsSync(join(f.state,'STOP')),true);
 assert.equal(f.run().status,1);assert.equal(readFileSync(join(f.root,'calls'),'utf8'),'1');assert.equal(existsSync(join(f.state,'prepared.json')),false);
});
test('auth failure blocks task and makes no model call',t=>{
 const f=fixture(t,{auth:false});assert.equal(f.run().status,1);assert.equal(existsSync(join(f.state,'STOP')),true);assert.equal(existsSync(join(f.root,'calls')),false);assert.equal(f.run().status,1);
});
test('PAUSE before start never invokes provider',t=>{
 const f=fixture(t);writeFileSync(join(f.home,'.claude-runner/PAUSE'),'stop');assert.equal(f.run().status,1);assert.equal(existsSync(join(f.root,'calls')),false);
});
