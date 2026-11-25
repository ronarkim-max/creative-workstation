'use strict';
// cw-outside-file-timeout: 900000 — 파일 전체(격리 gcc·pd-serve·wasm 짓기 여럿)가 30초를 넘음: check:outside가 이 파일만 이 한도로 따로 돌림(app/tools/run-outside.ts)
// PD-EXT-GEN(가이드 6E) 시험: 생성기·정적 검사(엔진 없이) + 격리 빌드·기호 검사(gcc) + 격리 pd-serve 로드·DSP 검증(진짜 Pd) + 승인 문 + MCP 도구.
// External을 받는 pd-serve가 없으면 엔진 시험은 이유와 함께 건너뜀(짓기: OUT=/home/claude/pd-native-ext PD_SERVE_DLOPEN=1 bash engine/puredata-lite/build-serve.sh).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-ext-store-'));
process.env.PD_EXT_STORE = STORE;
const EXT = path.join(__dirname, '..', 'integrations', 'pd-port', 'ext-build');
const g = require(path.join(EXT, 'ext-gen.cjs'));
const { EXAMPLES, DANGER, WAVEFOLD, chain } = require(path.join(EXT, 'examples.cjs'));
const HAVE_CC = spawnSync('sh', ['-c', 'command -v gcc && command -v nm']).status === 0;
const NOCC = HAVE_CC ? false : 'gcc·nm 없음';
const NOENG = !HAVE_CC ? NOCC : fs.existsSync(g.PD_SERVE_EXT) ? false : `External을 받는 pd-serve 없음(${g.PD_SERVE_EXT}) — PD_SERVE_DLOPEN=1 build-serve.sh`;
after(() => fs.rmSync(STORE, { recursive: true, force: true }));

test('PD-EXT-GEN 이름 규칙·본문 낱말 허용 목록: cw_ 접두·신호는 ~ · system/문자열/첨자/주소/포인터/모르는 이름은 거절, 수학 함수·CLIP·AT는 통과', () => {
  assert.match(g.checkSpec({ ...WAVEFOLD, name: 'wavefold~' }).join(), /cw_/);
  assert.match(g.checkSpec({ ...WAVEFOLD, name: 'cw_wavefold' }).join(), /~로 끝나야/);
  assert.match(g.checkSpec({ name: 'cw_ctl~', kind: 'control', onFloat: 'OUT(0, f);' }).join(), /~ 없이/);
  const bad = g.checkSpec(DANGER.systemInBody).join('\n');
  assert.match(bad, /모르는 이름 'system'/); assert.match(bad, /허용 안 된 글자 '"'/);
  for (const body of ['out0 = x->p_fold;', 'float *p = 0; out0 = in0;', 'out0 = in0; buf[3] = 1;', 'float q = 1; out0 = *&q;', 'out0 = getenv(0);', 'goto end;']) assert.ok(g.checkSpec({ ...WAVEFOLD, perform: body }).length > 0, body);
  assert.deepEqual(g.checkSpec(WAVEFOLD), []);
  assert.deepEqual(g.checkSpec({ ...WAVEFOLD, arrays: [{ name: 'buf', size: 1024 }], state: [{ name: 'k', init: 0 }], perform: 'AT(buf, k) = in0; k = k + 1.0f; out0 = CLIP(tanhf(AT(buf, k - 512.0f)), -1.0f, 1.0f);' }), []);
  assert.match(g.checkSpec({ ...WAVEFOLD, arrays: [{ name: 'buf', size: 1000 }] }).join(), /2의 거듭제곱/);
});

test('PD-EXT-GEN 생성 글: 허용 헤더만 · 정적 검사 통과 · 사람이 읽을 수 있는 꼴(본문이 그대로 들어감) / 전체 글 검사는 stdlib·system·수→포인터를 거절', () => {
  const src = g.generate(WAVEFOLD);
  assert.deepEqual(g.checkSource(src), []);
  assert.deepEqual([...src.matchAll(/#include\s*[<"]([^>"]+)/g)].map((m) => m[1]), ['math.h', 'string.h', 'm_pd.h']);
  assert.ok(src.includes('float t = WRAP01((v + 1.0f) * 0.25f);') && src.includes('CW_EXPORT void cw_wavefold_tilde_setup(void)'));
  const e1 = g.checkSource(DANGER.systemInSource.source).join('\n'); assert.match(e1, /stdlib\.h/); assert.match(e1, /'system'/);
  assert.match(g.checkSource(DANGER.pointerMath.source).join(), /포인터/);
  assert.match(g.checkSource('#include "m_pd.h"\n#pragma once\n').join(), /전처리/);
  assert.match(g.checkSource('x'.repeat(70000)).join(), /크기/);
});

test('PD-EXT-GEN 짓기 dryRun(기본): 글·계획만, 폴더에 아무것도 안 생김 · 격리 수단을 정직하게 알림', () => {
  const r = g.build({ spec: WAVEFOLD });
  assert.equal(r.ok, true); assert.equal(r.dryRun, true); assert.ok(r.source.includes('cw_wavefold_tilde_perform'));
  assert.match(r.plan.isolation.network, /unshare|격리 못 함/);
  assert.equal(fs.existsSync(path.join(STORE, 'cw_wavefold~')), false);
});

test('PD-EXT-GEN 격리 빌드: 토큰 붙이기로 정적 검사를 피한 system도 지은 .so의 바깥 기호 검사가 거절 · 빌드는 네트워크 없는 namespace', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOCC }, () => {
  const r = g.build({ name: DANGER.pastedSystem.name, source: DANGER.pastedSystem.source }, { dryRun: false });
  assert.equal(r.ok, false); assert.equal(r.phase, 'symbols'); assert.match(r.errors[0], /system/);
  const net = spawnSync('unshare', ['-rn', 'sh', '-c', 'cat /proc/net/dev | wc -l']);
  if (net.status === 0) assert.ok(Number(String(net.stdout).trim()) <= 3, 'namespace 안에는 lo만');
});

for (const ex of EXAMPLES) {
  test(`PD-EXT-GEN 진짜 Pd: ${ex.spec.name} 짓기 → 격리 pd-serve 로드 → "${ex.intent}" 통과 · 틀린 쓰기(${ex.wrong.why})는 실패`, { skip: NOENG }, () => {
    const b = g.build({ spec: ex.spec }, { dryRun: false });
    assert.equal(b.ok, true, JSON.stringify(b.errors)); assert.equal(b.warnings, 0);
    const w = g.verify(b.name, b.hash, { patch: ex.wrong.patch, spec: ex.test.spec });
    assert.equal(w.pass, false); assert.ok(w.verdicts.some((v) => !v.pass && v.kind !== 'healthy'));
    const v = g.verify(b.name, b.hash, ex.test);
    assert.equal(v.pass, true, JSON.stringify(v)); assert.equal(v.engine, 'native');
    assert.equal(v.load.cls, ex.spec.name); assert.equal(v.load.in, 1 + ex.spec.params.length); assert.deepEqual(v.load.sigout, [1]);
    assert.match(v.isolation.network, /none/);
  });
}

test('PD-EXT-GEN 진짜 Pd: 제어 External(수 하나 본문 · 출구 2 · 상태) — [r trig] 5.5 → cw_wrapscale 0.5 → sig~ = 0.75(2.75의 소수 부분)', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG }, () => {
  const { WRAPSCALE, CONTROL_TEST } = require(path.join(EXT, 'examples.cjs'));
  const b = g.build({ spec: WRAPSCALE }, { dryRun: false }); assert.equal(b.ok, true, JSON.stringify(b.errors)); assert.equal(b.warnings, 0);
  const v = g.verify(b.name, b.hash, CONTROL_TEST);
  assert.equal(v.pass, true, JSON.stringify(v)); assert.deepEqual([v.load.in, v.load.out, v.load.sigout], [2, 2, [0, 0]]);
  assert.equal(v.verdicts[0].measured.dc, 0.75);
});

test('PD-EXT-GEN 진짜 Pd: 무한 반복은 격리 pd-serve의 CPU·시간 제한이 끊고 · 0 나누기 충돌·NaN도 격리 안에서만(이 프로세스는 그대로)', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG }, () => {
  const run = (spec, lim) => { const b = g.build({ spec }, { dryRun: false }); assert.equal(b.ok, true, JSON.stringify(b.errors)); return g.verify(b.name, b.hash, { patch: chain('osc~ 220', spec.name), spec: { seconds: 1, checks: [{ kind: 'healthy' }] } }, lim); };
  const t0 = Date.now(), spin = run(DANGER.infiniteLoop, { seconds: 6, cpu: 2 });
  assert.equal(spin.pass, false); assert.match(spin.errors[0], /제한/); assert.ok(Date.now() - t0 < 15000);
  const crash = run(DANGER.crash, {}); assert.equal(crash.pass, false); assert.match(crash.errors[0], /충돌|SIGFPE/);
  const nan = run(DANGER.nan, {}); assert.equal(nan.pass, false); assert.match(nan.verdicts.find((v) => v.kind === 'healthy').reason, /NaN/);
  assert.ok(process.pid > 0); // 여기까지 왔다 = 시험 프로세스는 살아 있음
});

test('PD-EXT-GEN 승인 문: 검증 전 요청 거절 · AI 도구(pd_ext_approve)는 요청만 · ext-approve.cjs는 터미널 아니면 거절 · 사람 승인 뒤에만 쓰는 Pd(PD_EXT_USE)에 보임', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG }, async () => {
  const ex = EXAMPLES[0];
  const b = g.build({ spec: { ...ex.spec, name: 'cw_wavefold_a~' } }, { dryRun: false });
  assert.equal(g.approvalStatus(b.name, b.hash).ok, false); // 검증 전
  assert.equal(g.verify(b.name, b.hash, { ...ex.test, patch: ex.test.patch.replace(/cw_wavefold~/g, 'cw_wavefold_a~') }).pass, true);
  const { createServer } = require('./pd-mcp-server.cjs');
  const srv0 = createServer();
  try {
    const st = JSON.parse((await srv0.callTool('pd_ext_approve', { name: b.name, hash: b.hash })).text);
    assert.equal(st.status, 'awaiting-approval'); assert.match(st.human, /ext-approve\.cjs/);
    assert.equal(g.approvalOf(b.name, b.hash), null); // 요청만 — 승인 아님
  } finally { await srv0.close(); }
  const tty = spawnSync(process.execPath, [path.join(EXT, 'ext-approve.cjs'), b.name, b.hash], { input: `${b.name}\n`, env: { ...process.env } });
  assert.equal(tty.status, 2); assert.match(String(tty.stderr), /TTY/); assert.equal(g.approvalOf(b.name, b.hash), null);
  g.recordApproval(b.name, b.hash, 'test-human'); // 사람이 터미널에서 이름을 친 것과 같은 기록
  process.env.PD_EXT_USE = '1';
  const srv = createServer();
  try {
    const made = JSON.parse((await srv.callTool('pd_create_object', { type: b.name, args: ['3', '0.5'] })).text);
    assert.equal(made.ok, true, JSON.stringify(made));
    const other = await srv.callTool('pd_create_object', { type: 'cw_bitcrush~' }); // 승인 안 된 것(다른 시험에서 지음)은 안 보임
    assert.equal(other.isError, true);
  } finally { delete process.env.PD_EXT_USE; await srv.close(); }
});

test('PD-EXT-GEN MCP: 도구 4개 · 기존 도구 그대로 · pd_ext_search는 기존 객체(degrade~ → cyclone)를 먼저 보여 줌 · pd_ext_build는 기본 dryRun', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG }, async () => {
  const { createServer, TOOLS } = require('./pd-mcp-server.cjs');
  const names = TOOLS.map((t) => t[0]);
  for (const n of ['pd_ext_search', 'pd_ext_build', 'pd_ext_verify', 'pd_ext_approve', 'pd_apply', 'pd_run_code', 'pd_create_object']) assert.ok(names.includes(n), n);
  const srv = createServer();
  try {
    const s = JSON.parse((await srv.callTool('pd_ext_search', { query: 'degrade bit reduction sample rate' })).text);
    assert.ok(s.objects.some((o) => o.max === 'degrade~'), JSON.stringify(s.objects.slice(0, 3)));
    const d = JSON.parse((await srv.callTool('pd_ext_build', { spec: { ...WAVEFOLD, name: 'cw_dry~' } })).text);
    assert.equal(d.dryRun, true); assert.equal(fs.existsSync(path.join(STORE, 'cw_dry~')), false);
    const bad = await srv.callTool('pd_ext_build', { spec: DANGER.systemInBody, dryRun: false });
    assert.equal(bad.isError, true);
  } finally { await srv.close(); }
});

// ---- Windows(PC) 길 — VM에서 할 수 있는 만큼(PC 실제 실행은 docs/working/PD_EXT_GEN_20261125.md 5절 순서로 PC에서) ----
const W = require(path.join(EXT, 'ext-win.cjs'));
const HAVE_WINCC = spawnSync('sh', ['-c', 'command -v clang && command -v lld-link && command -v llvm-dlltool']).status === 0;
const VANILLA = '/home/claude/pd-native-ext/vanilla/pd';

test('PD-EXT-GEN Windows 길(VM 교차 짓기): 같은 생성 글이 x86_64 Windows DLL로 지어지고 · PE 가져오기 = 허용 Pd API(def→가져오기 lib) + 수학뿐 · setup 내보냄 · system을 가져오는 DLL은 거절', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: !HAVE_WINCC ? 'clang·lld-link·llvm-dlltool 없음' : !fs.existsSync(path.join(process.env.PD_SRC || '/home/claude/ext/pure-data_pure-data/src', 'm_pd.h')) ? 'Pd 소스(m_pd.h) 없음 — bash engine/puredata-lite/sources.sh' : false }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-ext-win-')), inc = path.join(d, 'inc');
  try {
    // VM 전용 막대 헤더(MSVC 대상 · CRT 없음) — PC에서는 zig가 mingw 헤더를 가짐
    fs.mkdirSync(inc); fs.copyFileSync(path.join(process.env.PD_SRC || '/home/claude/ext/pure-data_pure-data/src', 'm_pd.h'), path.join(inc, 'm_pd.h'));
    fs.writeFileSync(path.join(inc, 'math.h'), 'float sinf(float); float cosf(float); float fabsf(float); float floorf(float); float powf(float, float); float tanhf(float); float sqrtf(float);\n');
    fs.writeFileSync(path.join(inc, 'string.h'), 'typedef unsigned long long size_t; void *memset(void *, int, size_t); void *memcpy(void *, const void *, size_t); int system(const char *);\n');
    fs.writeFileSync(path.join(inc, 'stdio.h'), 'typedef struct _iobuf FILE;\n'); fs.writeFileSync(path.join(inc, 'assert.h'), '#define assert(x) ((void)0)\n');
    const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: d, encoding: 'utf8' }); assert.equal(r.status, 0, `${cmd}: ${r.stderr}`); };
    run(process.execPath, [path.join(EXT, 'ext-win.cjs'), 'def', 'pd.def']);
    fs.writeFileSync(path.join(d, 'crt.def'), 'LIBRARY msvcrt.dll\r\nEXPORTS\r\nsinf\r\ncosf\r\nfabsf\r\nfloorf\r\npowf\r\ntanhf\r\nsqrtf\r\nmemset\r\nmemcpy\r\nsystem\r\n');
    run('llvm-dlltool', ['-d', 'pd.def', '-l', 'pd.lib', '-m', 'i386:x86-64']); run('llvm-dlltool', ['-d', 'crt.def', '-l', 'crt.lib', '-m', 'i386:x86-64']);
    fs.writeFileSync(path.join(d, 'f.c'), 'int _fltused = 0;\n'); run('clang', ['--target=x86_64-pc-windows-msvc', '-c', 'f.c', '-o', 'f.obj']);
    const dll = (name, src) => { fs.writeFileSync(path.join(d, 'e.c'), src); run('clang', ['--target=x86_64-pc-windows-msvc', '-ffreestanding', '-O2', '-std=c99', '-Iinc', '-c', 'e.c', '-o', 'e.obj']);
      run('lld-link', ['/dll', '/noentry', `/out:${name}.dll`, 'e.obj', 'f.obj', 'pd.lib', 'crt.lib']); return W.checkImports(path.join(d, `${name}.dll`), name); };
    for (const ex of EXAMPLES) {
      const r = dll(g.cSym(ex.spec.name), g.generate(ex.spec)); const r2 = W.checkImports(path.join(d, `${g.cSym(ex.spec.name)}.dll`), ex.spec.name);
      assert.equal(r2.ok, true, JSON.stringify(r2)); assert.equal(r2.machine, 'x86_64'); assert.ok(r2.exports.includes(`${g.cSym(ex.spec.name)}_setup`));
      assert.ok(r2.imports['pd.dll'].every((f) => W.PD_IMPORTS.includes(f) || W.PD_DATA.includes(f))); assert.ok(r2.imports['pd.dll'].includes('dsp_add')); void r;
    }
    const evil = dll('cw_evil5', '#include <string.h>\n__declspec(dllexport) void cw_evil5_setup(void) { system("calc"); }\n');
    assert.equal(evil.ok, false); assert.ok(evil.bad.some((b) => /system/.test(b)));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('PD-EXT-GEN Windows 길 시험 패치: 진짜 Pd 0.56.5 `pd -nogui -batch`가 패치 폴더의 External을 로드해 1초를 WAV로 쓰고 · wavcheck가 의도(배음·양자화)를 판정(PC test-ext.ps1과 같은 패치·판정)', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG || (fs.existsSync(VANILLA) ? false : `바닐라 pd 없음 — build-vanilla-pd.sh`) }, () => {
  for (const ex of EXAMPLES) {
    const b = g.build({ spec: ex.spec }, { dryRun: false }); assert.equal(b.ok, true);
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-ext-batch-'));
    try {
      fs.copyFileSync(path.join(b.dir, 'lib', `${ex.spec.name}.pd_linux`), path.join(d, `${ex.spec.name}.pd_linux`));
      const args = /cw_\w+~ ([^;]*);/.exec(ex.test.patch)[1];
      fs.writeFileSync(path.join(d, 'test.pd'), W.testPatch(ex.spec.name, args, 'out.wav'));
      const pre = g.sandboxPrefix({ seconds: 20, cpu: 10, fsizeMB: 8 }).pre;
      const r = spawnSync(pre[0], [...pre.slice(1), VANILLA, '-nogui', '-batch', '-noprefs', '-nosound', '-nomidi', '-open', 'test.pd'], { cwd: d, encoding: 'utf8', timeout: 30000 });
      assert.equal(r.status, 0, r.stderr); assert.ok(fs.existsSync(path.join(d, 'out.wav')), r.stderr);
      const v = W.wavCheck(path.join(d, 'out.wav'), ex.spec.name);
      assert.equal(v.pass, true, JSON.stringify(v)); assert.equal(v.frames, 48000);
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
});

test('PD-EXT-GEN 앱 안 Pd(wasm) = 승인 후 엔진 재빌드: 승인 없으면 거절 · 승인된 External만 정적 링크(--wrap=libpd_init) · 가져오기 원래 그대로 · 앱 wasm 파일은 안 바뀜 · 새 wasm에서 의도 통과 + 네이티브 .so와 출력 비트 같음', { timeout: 180000 /* 격리 gcc·pd-serve·CPU 제한 시험 — 전체 검사 부하에서 30초를 넘음(11-25) */, skip: NOENG || (!fs.existsSync('/home/claude/tools/wasi-sdk-34.0-x86_64-linux/bin/clang') ? 'wasi-sdk 없음' : !fs.existsSync('/home/claude/pd-native-ext/wasm/o/pd_engine.o') ? 'wasm 오브젝트 없음(30초 시험 시간 안에 못 지음) — 먼저 OUT=/home/claude/pd-native-ext/wasm bash engine/puredata-lite/build.sh wasm' : false) }, () => {
  const { buildWasm } = require(path.join(EXT, 'ext-wasm.cjs'));
  const appWasm = path.join(__dirname, '..', 'app', 'src', 'worklets', 'pd', 'pd-lite.wasm'), appBefore = fs.readFileSync(appWasm);
  const out = '/home/claude/pd-native-ext/wasm';
  const prevAp = path.join(STORE, 'approvals.json'), saved = fs.existsSync(prevAp) ? fs.readFileSync(prevAp) : null;
  try {
    fs.rmSync(prevAp, { force: true });
    assert.equal(buildWasm({ out }).ok, false); // 승인 없음
    const ex = EXAMPLES[0], b = g.build({ spec: ex.spec }, { dryRun: false }); assert.equal(g.verify(b.name, b.hash, ex.test).pass, true);
    g.recordApproval(b.name, b.hash, 'test-human');
    const r = buildWasm({ out, names: [b.name] });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.importsSameAsBase, true); assert.deepEqual(r.externals.map((e) => e.name), [b.name]);
    assert.ok(Buffer.compare(appBefore, fs.readFileSync(appWasm)) === 0, '앱 wasm 그대로');
    const env = { ...process.env, PD_DSPTEST_WASM: r.wasm, PD_SERVE: g.sandboxServe(b.dir).sh, NODE_NO_WARNINGS: '1' };
    const v = spawnSync(process.execPath, ['tools/pd-dsptest/cli.ts', 'verify-stdin'], { cwd: path.join(__dirname, '..', 'app'), input: JSON.stringify({ patch: ex.test.patch, spec: ex.test.spec }), encoding: 'utf8', env });
    const j = JSON.parse(v.stdout); assert.equal(j.pass, true, v.stdout); assert.equal(j.run.engine, 'wasm');
    const cmp = spawnSync(process.execPath, ['--input-type=module', '-e', `import { runPatch } from './tools/pd-dsptest/engine.ts'; const p = ${JSON.stringify(ex.test.patch)};
      const a = runPatch(p, { seconds: 1, engine: 'wasm' }).out[0], n = runPatch(p, { seconds: 1, engine: 'native' }).out[0]; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== n[i]) d++; console.log(JSON.stringify({ frames: a.length, diff: d }))`],
      { cwd: path.join(__dirname, '..', 'app'), encoding: 'utf8', env });
    assert.deepEqual(JSON.parse(cmp.stdout.trim()), { frames: 48000, diff: 0 }, cmp.stderr);
  } finally { if (saved) fs.writeFileSync(prevAp, saved); }
});
