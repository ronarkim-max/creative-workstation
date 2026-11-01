import { execFileSync, spawnSync } from 'node:child_process';
import { verifyApplied } from './task-artifact.mjs';
export const REMOTE='https://github.com/ronarkim-max/creative-workstation.git';
const config=['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-c','commit.gpgsign=false'];
export const git=(cwd,...args)=>execFileSync('/usr/bin/git',[...config,...args],{cwd,encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});
const requireTrue=ok=>{if(!ok)throw new Error('GIT_GATE_REJECTED');};
export function verifyGitWorkspace(root,manifest,files) {
  requireTrue(git(root,'rev-parse','HEAD').trim()===manifest.baseSha);
  const actual=git(root,'status','--porcelain=v1','-z','--untracked-files=all').split('\0').filter(Boolean).sort();
  const expected=manifest.files.map(f=>(f.beforeSha256===null?'?? ':' M ')+f.path).sort();
  requireTrue(JSON.stringify(actual)===JSON.stringify(expected));
  const ignored=spawnSync('/usr/bin/git',[...config,'check-ignore','--no-index','-z','--stdin'],{cwd:root,encoding:'utf8',input:manifest.files.map(f=>f.path).join('\0')+'\0',timeout:15000});
  requireTrue(ignored.status===1 && ignored.stdout==='');
  verifyApplied(root,manifest,files);
}
export function verifyCommit(root,manifest,files) {
  requireTrue(git(root,'rev-parse','HEAD^').trim()===manifest.baseSha);
  requireTrue(git(root,'status','--porcelain=v1','-z','--untracked-files=all')==='');
  const actual=git(root,'diff','--name-only','-z',manifest.baseSha,'HEAD').split('\0').filter(Boolean).sort();
  requireTrue(JSON.stringify(actual)===JSON.stringify(manifest.files.map(f=>f.path).sort()));
  for(const file of files)requireTrue(git(root,'show','HEAD:'+file.path)===file.content);
  verifyApplied(root,manifest,files);
}
