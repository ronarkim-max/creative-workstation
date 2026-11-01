import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {git,verifyGitWorkspace,verifyCommit} from '../task-git.mjs';
import {validateManifest,applyProposal,sha256} from '../task-artifact.mjs';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'cw-task-git-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 git(root,'init','-q');git(root,'config','user.name','test');git(root,'config','user.email','test@local.invalid');
 mkdirSync(join(root,'app/src'),{recursive:true});writeFileSync(join(root,'app/src/existing.ts'),'export const n = 1;\n');
 writeFileSync(join(root,'.gitignore'),'app/src/ignored.ts\n');git(root,'add','.');git(root,'commit','-qm','base');
 const m=validateManifest({version:1,taskId:'issue-14-fixture',issueNumber:14,baseSha:git(root,'rev-parse','HEAD').trim(),branch:'codex/issue-14-fixture',files:[{path:'app/src/new.ts',beforeSha256:null,maxBytes:1024},{path:'app/src/existing.ts',beforeSha256:sha256('export const n = 1;\n'),maxBytes:1024}],maxTotalBytes:2048,check:'npm run check'});
 const files=[{path:'app/src/new.ts',content:'export const flag = true;\n'},{path:'app/src/existing.ts',content:'export const n = 2;\n'}];
 applyProposal(root,m,files);return {root,m,files};
}
test('exact create/modify diff and committed parent/content pass',t=>{
 const {root,m,files}=fixture(t);verifyGitWorkspace(root,m,files);git(root,'add','--',...files.map(f=>f.path));git(root,'commit','-qm','change');verifyCommit(root,m,files);
});
test('extra tracked or untracked file cannot publish',t=>{
 const {root,m,files}=fixture(t);writeFileSync(join(root,'evil.txt'),'bad');assert.throws(()=>verifyGitWorkspace(root,m,files),/GIT_GATE_REJECTED/);
 git(root,'add','evil.txt');assert.throws(()=>verifyGitWorkspace(root,m,files),/GIT_GATE_REJECTED/);
});
test('unexpected staged intended content cannot bypass review',t=>{
 const {root,m,files}=fixture(t);git(root,'add','app/src/new.ts');assert.throws(()=>verifyGitWorkspace(root,m,files),/GIT_GATE_REJECTED/);
});
test('post-check content change and symlink are rejected',t=>{
 const {root,m,files}=fixture(t);writeFileSync(join(root,'app/src/new.ts'),'changed');assert.throws(()=>verifyGitWorkspace(root,m,files));
 rmSync(join(root,'app/src/new.ts'));symlinkSync(join(root,'.gitignore'),join(root,'app/src/new.ts'));assert.throws(()=>verifyGitWorkspace(root,m,files));
});
test('ignored allowed path is rejected even though hidden from status',t=>{
 const {root,m}=fixture(t);rmSync(join(root,'app/src/new.ts'));git(root,'restore','app/src/existing.ts');
 const manifest={...m,files:[{path:'app/src/ignored.ts',beforeSha256:null,maxBytes:100}]},files=[{path:'app/src/ignored.ts',content:'x'}];
 applyProposal(root,manifest,files);assert.throws(()=>verifyGitWorkspace(root,manifest,files),/GIT_GATE_REJECTED/);
});
test('stale base and commit containing extra file rejected',t=>{
 const {root,m,files}=fixture(t);assert.throws(()=>verifyGitWorkspace(root,{...m,baseSha:'0'.repeat(40)},files),/GIT_GATE_REJECTED/);
 writeFileSync(join(root,'extra'),'x');git(root,'add','.');git(root,'commit','-qm','extra');assert.throws(()=>verifyCommit(root,m,files),/GIT_GATE_REJECTED/);
});
