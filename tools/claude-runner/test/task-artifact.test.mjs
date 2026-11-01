import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync,linkSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {validateManifest,validateProposal,readContext,applyProposal,verifyApplied,sha256} from '../task-artifact.mjs';
const manifest=()=>({version:1,taskId:'issue-14-test',issueNumber:14,baseSha:'a'.repeat(40),branch:'codex/issue-14-test',files:[{path:'app/src/a.ts',beforeSha256:null,maxBytes:1024}],maxTotalBytes:1024,check:'npm run check'});
const proposal=(path='app/src/a.ts',content='export const x = 1;\n')=>JSON.stringify({files:[{path,content}]});
function fixture(t){const root=mkdtempSync(join(tmpdir(),'cw-artifact-'));t.after(()=>rmSync(root,{recursive:true,force:true}));mkdirSync(join(root,'app/src'),{recursive:true});return root;}
test('create Unicode and modify existing file; input reads never write',t=>{
 const root=fixture(t),m=manifest(),f=validateProposal(proposal('app/src/a.ts','// 한글🙂\n'),m);
 assert.deepEqual(readContext(root,m),[{path:'app/src/a.ts',content:null}]);assert.equal(existsSync(join(root,'app/src/a.ts')),false);
 applyProposal(root,m,f);verifyApplied(root,m,f);assert.equal(readFileSync(join(root,'app/src/a.ts'),'utf8'),'// 한글🙂\n');
 const next=manifest();next.files[0].beforeSha256=sha256(f[0].content);const edit=validateProposal(proposal('app/src/a.ts','// changed\n'),next);
 applyProposal(root,next,edit);verifyApplied(root,next,edit);
});
for(const path of ['../a.ts','app/src/../a.ts','app/src//a.ts','/app/src/a.ts','app\\src\\a.ts','app/src/a b.ts','app/src/a\nb.ts','app/src/.env.ts','app/src/Foo.ts','app/src/.git/a.ts','app/src/node_modules/a.ts','app/src/vite.config.ts','app/src/tsconfig.ts','app/src/package.json','app/src/package-lock.ts','app/src/config.js','app/src/agents.ts','tools/claude-runner/a.ts','docs/archive/a.md','docs/working/decisions.md'])test(`reject protected/ambiguous path ${JSON.stringify(path)}`,()=>{
 const m=manifest();m.files[0].path=path;assert.throws(()=>validateManifest(m));
});
test('schema/base/branch/task/limits cannot expand authority',()=>{
 const cases=[{extra:true},{baseSha:'main'},{branch:'main'},{taskId:'issue-15-test'},{check:'echo arbitrary'},{maxTotalBytes:262145},{files:[]},{files:[{path:'app/src/a.ts',beforeSha256:null,maxBytes:65537}]}];
 for(const change of cases)assert.throws(()=>validateManifest({...manifest(),...change}));
 const m=manifest();m.files.push({...m.files[0]});assert.throws(()=>validateManifest(m));
 const n=manifest();n.files[0].extra=true;assert.throws(()=>validateManifest(n));
});
test('strict proposal keys, exact set and UTF8 size',()=>{
 const m=manifest();for(const raw of ['bad','```json\n'+proposal()+'\n```','x'.repeat(524289),JSON.stringify({files:[],extra:1}),JSON.stringify({files:[]}),JSON.stringify({files:[{path:'app/src/a.ts',content:'a',extra:1}]}),JSON.stringify({files:[{path:'app/src/a.ts',content:'a'},{path:'app/src/a.ts',content:'b'}]}),proposal('app/src/b.ts'),proposal('app/src/a.ts','\0'),proposal('app/src/a.ts','\uD800')])assert.throws(()=>validateProposal(raw,m));
 m.files[0].maxBytes=4;assert.throws(()=>validateProposal(proposal('app/src/a.ts','한글'),m));
 m.files[0].maxBytes=20;m.maxTotalBytes=4;assert.throws(()=>validateProposal(proposal('app/src/a.ts','한글'),m));
 m.files[0].beforeSha256=sha256('unchanged');assert.throws(()=>validateProposal(proposal('app/src/a.ts','unchanged'),m));
});
test('all bases validated before any writes; wrong hash leaves new target absent',t=>{
 const root=fixture(t),m=manifest();writeFileSync(join(root,'app/src/b.ts'),'old');m.files.push({path:'app/src/b.ts',beforeSha256:'0'.repeat(64),maxBytes:100});
 const files=[{path:'app/src/a.ts',content:'new'},{path:'app/src/b.ts',content:'edit'}];assert.throws(()=>applyProposal(root,m,files));
 assert.equal(existsSync(join(root,'app/src/a.ts')),false);assert.equal(readFileSync(join(root,'app/src/b.ts'),'utf8'),'old');
});
test('existing unexpected target and missing expected target rejected',t=>{
 const root=fixture(t),m=manifest();writeFileSync(join(root,'app/src/a.ts'),'old');assert.throws(()=>readContext(root,m));
 rmSync(join(root,'app/src/a.ts'));m.files[0].beforeSha256=sha256('old');assert.throws(()=>readContext(root,m));
});
test('symlink leaf/parent and hardlinks do not modify external target',t=>{
 const root=fixture(t),outside=join(root,'outside.ts');writeFileSync(outside,'original');const m=manifest();
 symlinkSync(outside,join(root,'app/src/a.ts'));assert.throws(()=>applyProposal(root,m,JSON.parse(proposal()).files));rmSync(join(root,'app/src/a.ts'));
 linkSync(outside,join(root,'app/src/a.ts'));m.files[0].beforeSha256=sha256('original');assert.throws(()=>readContext(root,m));rmSync(join(root,'app/src/a.ts'));
 rmSync(join(root,'app/src'),{recursive:true});symlinkSync(root,join(root,'app/src'));assert.throws(()=>readContext(root,m));assert.equal(readFileSync(outside,'utf8'),'original');
});
test('FIFO rejected without read/hang',t=>{
 const root=fixture(t),m=manifest();execFileSync('/usr/bin/mkfifo',[join(root,'app/src/a.ts')]);assert.throws(()=>readContext(root,m));
});
test('case alias and invalid UTF8 rejected',t=>{
 const root=fixture(t),m=manifest();writeFileSync(join(root,'app/src/A.ts'),'x');assert.throws(()=>readContext(root,m));rmSync(join(root,'app/src/A.ts'));
 const bytes=Buffer.from([0xff]);writeFileSync(join(root,'app/src/a.ts'),bytes);m.files[0].beforeSha256=sha256(bytes);assert.throws(()=>readContext(root,m));
});
test('postapply content mutation and leaf link fail verification',t=>{
 const root=fixture(t),m=manifest(),files=validateProposal(proposal(),m);applyProposal(root,m,files);
 writeFileSync(join(root,'app/src/a.ts'),'changed');assert.throws(()=>verifyApplied(root,m,files));rmSync(join(root,'app/src/a.ts'));symlinkSync('/dev/null',join(root,'app/src/a.ts'));assert.throws(()=>verifyApplied(root,m,files));
});
