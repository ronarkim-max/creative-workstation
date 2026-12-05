#!/usr/bin/env node
'use strict';
/**
 * CM-07 — 사람 PC(Windows, 저장소 없음)용 벤치 묶음 만들기. 저장소 맨 위에서: node tools/cm-bench-bundle.cjs [--out <폴더>]
 * 만드는 것: <out>/cm-bench-pc.zip + <out>/install-cm-bench.ps1(zip 옆에 두고 실행 → Documents\Creative-Workstation\cm-bench 로 풂)
 * zip 안(저장소와 같은 자리 — 하네스가 저장소에서와 똑같이 돎):
 *   tools/cm-bench*.cjs · desktop/*.cjs(시험 아닌 것 전부 — 포장 스크립트와 같은 규칙) · integrations/*.py(사이드카)
 *   app/node_modules/{quickjs-emscripten-core, @jitl/quickjs-singlefile-browser-release-sync, @jitl/quickjs-ffi-types}(Code Mode worker — MIT, 이미 앱 의존성)
 *   app/e2e/assets/blend/gn-a.blend(시험 장면 — 사용자 작품 아님) · run-bench.ps1 · run-hidden.vbs · README.txt
 *   2차(CMO): app/src 중 Renat 시험 작품 모듈의 import 닫힘(history·seed·ai-plan·cm-work·expr) + app/node_modules/immer + app/package.json(type:module만)
 *   ps1은 UTF-8 BOM으로 다시 씀(PS 5.1이 BOM 없는 UTF-8을 ANSI로 읽어 한글 주석이 깨지는 것 막음 · 11-25 PC 결함 고침 유지)
 * 설치·관리자 권한·레지스트리 없음. 사용자 파일을 덮지 않음(그 폴더 안에만).
 */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : path.join(require('node:os').tmpdir(), 'cm-bench-pc'); // 저장소 밖(만든 것을 커밋하지 않음)
const stage = path.join(OUT, 'stage', 'cm-bench');
fs.rmSync(path.join(OUT, 'stage'), { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
const put = (rel, from = path.join(ROOT, rel)) => { const to = path.join(stage, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(from, to, { recursive: true, dereference: true }); };

for (const f of fs.readdirSync(path.join(ROOT, 'tools')).filter((f) => /^cm-bench.*\.cjs$/.test(f) && !f.endsWith('.test.cjs') && f !== 'cm-bench-bundle.cjs')) put(`tools/${f}`);
for (const f of fs.readdirSync(path.join(ROOT, 'desktop')).filter((f) => f.endsWith('.cjs') && !f.endsWith('.test.cjs'))) put(`desktop/${f}`);
put('desktop/package.json');
for (const f of fs.readdirSync(path.join(ROOT, 'integrations')).filter((f) => f.endsWith('.py'))) put(`integrations/${f}`);
for (const p of ['quickjs-emscripten-core', '@jitl/quickjs-singlefile-browser-release-sync', '@jitl/quickjs-ffi-types']) put(`app/node_modules/${p}`, fs.realpathSync(path.join(ROOT, 'app', 'node_modules', p)));
put('app/e2e/assets/blend/gn-a.blend');
// 2차(CMO): Renat 시험 작품(M01·M03) — 앱 TS 원본 중 벤치가 읽는 모듈과 그 import 닫힘만 + immer(MIT, 이미 앱 의존성) + type:module 한 줄
const SRC_ROOTS = ['model/history.ts', 'model/seed.ts', 'loop/ai-plan.ts', 'app/cm-work.ts', 'model/expr.ts'];
const seen = new Set(), bare = new Set();
const walk = (f) => {
  if (seen.has(f)) return; seen.add(f);
  if (!/\.(ts|js|mjs)$/.test(f)) return;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (!spec.startsWith('.')) { bare.add(spec.split('/')[0]); continue; }
    const p = path.normalize(path.join(path.dirname(f), spec));
    if (fs.existsSync(p) && fs.statSync(p).isFile()) walk(p);
  }
};
for (const r of SRC_ROOTS) walk(path.join(ROOT, 'app', 'src', r));
for (const f of seen) put(path.relative(ROOT, f).split(path.sep).join('/'));
for (const b of bare) { if (b.startsWith('node:')) continue; put(`app/node_modules/${b}`, fs.realpathSync(path.join(ROOT, 'app', 'node_modules', b))); }
fs.writeFileSync(path.join(stage, 'app', 'package.json'), JSON.stringify({ private: true, type: 'module', note: 'cm-bench 묶음 — app/src TS 모듈을 ESM으로 읽게(원래 app/package.json의 type 한 줄만)' }, null, 1));
for (const f of ['app/tools/pd-dsptest', 'app/src/worklets/pd-kernel.ts', 'app/src/worklets/cardinal-kernel.ts', 'app/src/worklets/pd/pd-lite.wasm', 'app/src/model/music-pd.ts']) put(f); // Pd render_check 검사기(wasm Pd) — Windows pd-serve가 생기면 쓰임
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const withBom = (from, to) => { const b = fs.readFileSync(from); fs.writeFileSync(to, b.subarray(0, 3).equals(BOM) ? b : Buffer.concat([BOM, b])); };
for (const f of ['run-bench.ps1', 'run-hidden.vbs', 'README.txt']) (f.endsWith('.ps1') ? withBom : fs.copyFileSync)(path.join(__dirname, 'cm-bench-pc', f), path.join(stage, f));
withBom(path.join(__dirname, 'cm-bench-pc', 'install-cm-bench.ps1'), path.join(OUT, 'install-cm-bench.ps1'));
const head = cp.spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() || 'unknown';
fs.writeFileSync(path.join(stage, 'BUNDLE.json'), JSON.stringify({ made: new Date().toISOString(), commit: head, note: 'Code Mode 벤치 묶음(2차 CMO) — 저장소 사본 일부(시험 아닌 desktop/*.cjs 전부 · 사이드카 .py · integrations(허브) · QuickJS 3 패키지 · immer · app/src 일부 · 시험 장면)' }, null, 1));
const zip = path.join(OUT, 'cm-bench-pc.zip');
fs.rmSync(zip, { force: true });
const z = cp.spawnSync('python3', ['-m', 'zipfile', '-c', zip, 'cm-bench'], { cwd: path.join(OUT, 'stage'), encoding: 'utf8' });
if (z.status !== 0) { console.error(z.stderr); process.exit(1); }
const n = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((k, e) => k + (e.isDirectory() ? n(path.join(d, e.name)) : 1), 0);
console.log(JSON.stringify({ zip, bytes: fs.statSync(zip).size, files: n(stage), commit: head, install: path.join(OUT, 'install-cm-bench.ps1') }, null, 1));
