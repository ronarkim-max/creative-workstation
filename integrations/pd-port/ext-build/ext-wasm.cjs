#!/usr/bin/env node
'use strict';
/**
 * PD-EXT-GEN 4: 앱 안 Pd(wasm)에 생성 External 넣기 = "승인 후 엔진 재빌드"(동적 로드 불가 — wasm에는 dlopen이 없고, 앱 wasm은 WASI 파일·소켓이 막힌 처리기).
 * 사람이 승인한 External만(approvals.json) 같은 C(Pd f009fd8 + libpd + pd_engine.c — build.sh wasm)에 정적으로 링크하고,
 * libpd_init 뒤에 각 setup을 부른다(wasm-ld --wrap=libpd_init — pd_engine.c·build.sh는 안 고침).
 * 산출물은 앱 파일이 아니라 OUT/pd-lite-ext.wasm + manifest.json — 앱의 app/src/worklets/pd/pd-lite.wasm 바꾸기는 사람이 따로(문서 4절).
 * 검사: 새 wasm의 가져오기(import)가 원래 pd-lite.wasm과 같아야 함(생성 코드가 새 바깥 함수를 못 끌어옴).
 * 쓰기: node integrations/pd-port/ext-build/ext-wasm.cjs [--out /home/claude/pd-native-ext/wasm]
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const g = require('./ext-gen.cjs');

const REPO = path.resolve(__dirname, '../../..');
const ENGINE = path.join(REPO, 'engine', 'puredata-lite');
const WASI_SDK = process.env.WASI_SDK || '/home/claude/tools/wasi-sdk-34.0-x86_64-linux';
const APP_WASM = path.join(REPO, 'app', 'src', 'worklets', 'pd', 'pd-lite.wasm');

function sh(cmd, args, o = {}) { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...o }); if (r.status !== 0) throw new Error(`${path.basename(cmd)} 실패: ${(r.stderr || r.stdout || '').slice(-1500)}`); return r.stdout; }
const importsOf = (file) => WebAssembly.Module.imports(new WebAssembly.Module(fs.readFileSync(file))).map((i) => `${i.module}.${i.name}:${i.kind}`).sort();

function buildWasm({ out = '/home/claude/pd-native-ext/wasm', names = null } = {}) {
  const t0 = Date.now();
  const approved = JSON.parse(fs.existsSync(path.join(g.STORE, 'approvals.json')) ? fs.readFileSync(path.join(g.STORE, 'approvals.json'), 'utf8') : '{"approved":[]}').approved
    .filter((a) => !names || names.includes(a.name));
  if (!approved.length) return { ok: false, errors: ['승인된 External 없음 — 사람 승인(ext-approve.cjs) 뒤에만 엔진에 넣음'] };
  const L = sh('bash', [path.join(ENGINE, 'sources.sh')]).trim();
  sh('bash', [path.join(ENGINE, 'build.sh'), 'wasm'], { env: { ...process.env, OUT: out, WASI_SDK } }); // 같은 오브젝트(빠짐 없이 다시 지으면 앱 wasm과 바이트 같음)
  const base = path.join(out, 'pd-lite.wasm');
  const CC = path.join(WASI_SDK, 'bin', 'clang'), SYS = ['--target=wasm32-wasip1', `--sysroot=${path.join(WASI_SDK, 'share', 'wasi-sysroot')}`];
  const DEFS = ['-DPD', '-DUSEAPI_DUMMY', '-DHAVE_UNISTD_H', '-DHAVE_ALLOCA_H', '-DHAVE_ENDIAN_H', `-I${path.join(L, 'pure-data', 'src')}`, '-O2', '-ffp-contract=off', '-include', path.join(ENGINE, 'stub', 'pd_wasm_compat.h'), `-I${path.join(ENGINE, 'stub')}`, '-D_WASI_EMULATED_MMAN', '-D_WASI_EMULATED_SIGNAL', '-D_WASI_EMULATED_PROCESS_CLOCKS'];
  const extDir = path.join(out, 'ext'); fs.mkdirSync(extDir, { recursive: true });
  const objs = [], setups = [];
  for (const a of approved) {
    const src = fs.readFileSync(path.join(g.STORE, a.name, a.hash, `${g.cSym(a.name)}.c`), 'utf8');
    const e = g.checkSource(src); if (e.length) return { ok: false, errors: [`${a.name}: ${e.join(' · ')}`] };
    const c = path.join(extDir, `${g.cSym(a.name)}.c`), o = c.replace(/\.c$/, '.o'); fs.writeFileSync(c, src);
    sh(CC, [...SYS, ...DEFS, '-c', c, '-o', o]); objs.push(o); setups.push(`${g.cSym(a.name)}_setup`);
  }
  const reg = path.join(extDir, 'cw_ext_registry.c');
  fs.writeFileSync(reg, ['/* PD-EXT-GEN: 승인된 External의 setup을 libpd_init 직후에(생성 글 — 사람이 승인한 목록) */', 'int __real_libpd_init(void);',
    ...setups.map((s) => `void ${s}(void);`), 'int __wrap_libpd_init(void) {', '  int r = __real_libpd_init();', ...setups.map((s) => `  ${s}();`), '  return r;', '}', ''].join('\n'));
  sh(CC, [...SYS, '-O2', '-c', reg, '-o', reg.replace(/\.c$/, '.o')]); objs.push(reg.replace(/\.c$/, '.o'));
  // build.sh wasm의 링크 줄과 같게 + 생성 오브젝트 + --wrap
  const engineSrc = fs.readFileSync(path.join(ENGINE, 'pd_engine.c'), 'utf8');
  const exp = [...engineSrc.matchAll(/^(?:int|char|float) \*?(pde_[a-z_]+)/gm)].map((m) => `-Wl,--export=${m[1]}`);
  const baseObjs = fs.readdirSync(path.join(out, 'o')).filter((f) => f.endsWith('.o')).sort().map((f) => path.join(out, 'o', f));
  const outWasm = path.join(out, 'pd-lite-ext.wasm');
  sh(CC, [...SYS, '-mexec-model=reactor', '-Wl,--strip-all', '-Wl,-z,stack-size=1048576', '-Wl,--initial-memory=33554432', '-Wl,--max-memory=268435456', '-Wl,--export=malloc', '-Wl,--export=free', ...exp,
    '-Wl,--wrap=libpd_init', '-lwasi-emulated-mman', '-lwasi-emulated-signal', '-lwasi-emulated-process-clocks', ...baseObjs, ...objs, '-o', outWasm]);
  const before = importsOf(base), after = importsOf(outWasm);
  const extra = after.filter((x) => !before.includes(x));
  if (extra.length) { fs.rmSync(outWasm); return { ok: false, errors: [`새 wasm이 원래에 없는 바깥 함수를 가져옴: ${extra.join(', ')}`] }; }
  const sha = crypto.createHash('sha256').update(fs.readFileSync(outWasm)).digest('hex');
  const manifest = { wasm: outWasm, sha256: sha, externals: approved.map((a) => ({ name: a.name, hash: a.hash, approvedBy: a.by, at: a.at })), base: { file: base, sameAsApp: fs.existsSync(APP_WASM) && Buffer.compare(fs.readFileSync(base), fs.readFileSync(APP_WASM)) === 0 },
    importsSameAsBase: true, builtAt: new Date().toISOString(), install: `사람이 확인 뒤: 이 파일을 ${path.relative(REPO, APP_WASM)} 자리에 — 앱 Pd 트랙·dsptest(wasm)가 이 External을 앎(문서 4절)` };
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return { ok: true, ...manifest, ms: Date.now() - t0 };
}

if (require.main === module) {
  const a = process.argv.slice(2), oi = a.indexOf('--out');
  const r = buildWasm({ out: oi >= 0 ? a[oi + 1] : undefined });
  console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
}
module.exports = { buildWasm, importsOf };
