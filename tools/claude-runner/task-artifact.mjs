// Trusted Work manifest; untrusted model data. No commands or executable callbacks.
import { createHash } from 'node:crypto';
import { constants as C, lstatSync, realpathSync, readdirSync, openSync, fstatSync, readSync, closeSync, mkdirSync, writeSync, ftruncateSync } from 'node:fs';
import { join, resolve } from 'node:path';
const deny=()=>{throw new Error('ARTIFACT_REJECTED');};
const need=ok=>{if(!ok)deny();};
function keys(value,wanted){need(value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype);need(JSON.stringify(Object.keys(value).sort())===JSON.stringify([...wanted].sort()));}
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export const sha256=value=>createHash('sha256').update(value).digest('hex');
const validText=s=>typeof s==='string'&&!s.includes('\0')&&!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(s);
function validPath(path){
 need(typeof path==='string'&&path.length<=240&&/^[a-z0-9][a-z0-9_.-]*(\/[a-z0-9][a-z0-9_.-]*)+$/.test(path));
 const parts=path.split('/');
 need(parts.every(p=>!['node_modules','dist','coverage','hooks','build'].includes(p)));
 const file=parts.at(-1);
 need(!/^(agents|claude)\./.test(file)&&!/(^|\.)config\.|^config\.|^tsconfig|^(eslint|prettier|playwright|vite|vitest|webpack|rollup|babel|oxlint|jest)\.config|^(package|package-lock|npm-shrinkwrap|yarn\.lock|pnpm-lock|bun\.lock)|credentials|^\.env/.test(file));
 need(/^app\/src\/.+\.(ts|tsx|js|jsx|css)$/.test(path)||/^app\/e2e\/.+\.(ts|tsx)$/.test(path)||/^docs\/research\/.+\.md$/.test(path));
}
export function validateManifest(m){
 keys(m,['version','taskId','issueNumber','baseSha','branch','files','maxTotalBytes','check']);
 need(m.version===1&&integer(m.issueNumber,1,Number.MAX_SAFE_INTEGER));
 need(typeof m.taskId==='string'&&/^issue-[1-9][0-9]*-[a-z0-9-]{1,60}$/.test(m.taskId)&&m.taskId.startsWith(`issue-${m.issueNumber}-`));
 need(m.branch===`codex/${m.taskId}`&&typeof m.baseSha==='string'&&/^[a-f0-9]{40}$/.test(m.baseSha));
 need(m.check==='npm run check'&&integer(m.maxTotalBytes,1,262144)&&Array.isArray(m.files)&&integer(m.files.length,1,10));
 const seen=[];
 const files=m.files.map(f=>{
  keys(f,['path','beforeSha256','maxBytes']);validPath(f.path);
  need(f.beforeSha256===null||(typeof f.beforeSha256==='string'&&/^[a-f0-9]{64}$/.test(f.beforeSha256)));
  need(integer(f.maxBytes,1,65536)&&!seen.some(p=>p===f.path||p.startsWith(f.path+'/')||f.path.startsWith(p+'/')));seen.push(f.path);
  return {path:f.path,beforeSha256:f.beforeSha256,maxBytes:f.maxBytes};
 });
 return {version:1,taskId:m.taskId,issueNumber:m.issueNumber,baseSha:m.baseSha,branch:m.branch,files,maxTotalBytes:m.maxTotalBytes,check:'npm run check'};
}
export function validateProposal(raw,manifest){
 const m=validateManifest(manifest);need(typeof raw==='string'&&Buffer.byteLength(raw)<=524288);
 let proposal;try{proposal=JSON.parse(raw);}catch{deny();}keys(proposal,['files']);
 need(Array.isArray(proposal.files)&&proposal.files.length===m.files.length);
 const seen=new Map();let total=0;
 for(const f of proposal.files){
  keys(f,['path','content']);need(typeof f.path==='string'&&!seen.has(f.path)&&validText(f.content));
  const target=m.files.find(t=>t.path===f.path);need(target!==undefined);
  const bytes=Buffer.byteLength(f.content);need(bytes<=target.maxBytes);total+=bytes;need(total<=m.maxTotalBytes);
  need(target.beforeSha256===null||sha256(f.content)!==target.beforeSha256);seen.set(f.path,{path:f.path,content:f.content});
 }
 return m.files.map(f=>seen.get(f.path));
}
function statOrAbsent(path){try{return lstatSync(path);}catch(e){if(e.code==='ENOENT')return null;deny();}}
function rootPath(root){need(typeof root==='string'&&resolve(root)===root&&realpathSync(root)===root&&lstatSync(root).isDirectory());return root;}
// Walk each component without following symlinks; case aliases are rejected on Linux too.
function leaf(root,path){
 let current=rootPath(root);const parts=path.split('/');
 for(let i=0;i<parts.length;i++){
  const names=readdirSync(current);need(!names.some(n=>n.toLowerCase()===parts[i].toLowerCase()&&n!==parts[i]));
  current=join(current,parts[i]);const st=statOrAbsent(current);
  if(!st)return {path:join(root,path),stat:null};
  need(!st.isSymbolicLink());
  if(i<parts.length-1)need(st.isDirectory());else return {path:current,stat:st};
 }
 deny();
}
function regular(st,max){need(st?.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=max);}
function readFd(fd,max){
 const chunks=[];let total=0;
 while(true){const buffer=Buffer.alloc(Math.min(8192,max+1-total));const n=readSync(fd,buffer,0,buffer.length,total);if(n===0)break;total+=n;need(total<=max);chunks.push(buffer.subarray(0,n));}
 return Buffer.concat(chunks);
}
function content(root,path,max){
 const item=leaf(root,path);if(!item.stat)return null;regular(item.stat,max);
 const fd=openSync(item.path,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
 try{
  const st=fstatSync(fd);regular(st,max);need(st.dev===item.stat.dev&&st.ino===item.stat.ino);
  const buffer=readFd(fd,max);let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{deny();}
  need(validText(text)&&Buffer.from(text).equals(buffer));return text;
 }finally{closeSync(fd);}
}
export function readContext(root,manifest){
 const m=validateManifest(manifest);rootPath(root);
 return m.files.map(f=>{
  // Existing input may exceed proposed output limit, but never the global 64 KiB cap.
  const text=content(root,f.path,65536);
  need(f.beforeSha256===null?text===null:text!==null&&sha256(text)===f.beforeSha256);
  return {path:f.path,content:text};
 });
}
function ensureParents(root,path){
 let current=rootPath(root);
 for(const part of path.split('/').slice(0,-1)){
  need(!readdirSync(current).some(n=>n.toLowerCase()===part.toLowerCase()&&n!==part));
  current=join(current,part);let st=statOrAbsent(current);
  if(!st){mkdirSync(current,{mode:0o755});st=lstatSync(current);}
  need(st.isDirectory()&&!st.isSymbolicLink());
 }
 need(realpathSync(current)===current);
}
export function applyProposal(root,manifest,files){
 const m=validateManifest(manifest),proposal=validateProposal(JSON.stringify({files}),m);
 readContext(root,m); // Validate EVERY base before any mutation.
 for(let i=0;i<m.files.length;i++){
  const f=m.files[i],data=Buffer.from(proposal[i].content);ensureParents(root,f.path);
  const item=leaf(root,f.path);need(f.beforeSha256===null?item.stat===null:item.stat!==null);
  if(item.stat)regular(item.stat,65536);
  const flags=f.beforeSha256===null?C.O_WRONLY|C.O_CREAT|C.O_EXCL:C.O_RDWR;
  const fd=openSync(item.path,flags|C.O_NOFOLLOW|C.O_NONBLOCK,0o644);
  try{
   const st=fstatSync(fd);regular(st,65536);
   if(item.stat){need(st.dev===item.stat.dev&&st.ino===item.stat.ino);need(sha256(readFd(fd,65536))===f.beforeSha256);}
   let written=0;while(written<data.length){const n=writeSync(fd,data,written,data.length-written,written);need(n>0);written+=n;}
   ftruncateSync(fd,data.length);
  }finally{closeSync(fd);}
 }
 verifyApplied(root,m,proposal);
}
export function verifyApplied(root,manifest,files){
 const m=validateManifest(manifest),proposal=validateProposal(JSON.stringify({files}),m);
 for(let i=0;i<m.files.length;i++){const f=m.files[i];need(content(root,f.path,f.maxBytes)===proposal[i].content);}
}
