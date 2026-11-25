'use strict';
// CODE-MODE-HYBRID-01 CM-04 — Pd/TD/Max 어댑터 등록 · 기존 직접 길과 같은 인자·같은 거절 · CM-T04(Pd Code Mode 격리: env 0 · 네트워크 막힘).
// 등급: 진짜 격리 프로세스(QuickJS worker · 옛 vm 길) · 진짜 Pd 엔진(pd-serve, 없으면 그 시험만 건너뜀) · 가짜 TD/Max 허브(실TD·실Max 아님 — PC 실앱 미검증).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opsFromCode, opsFromCodeIsolated, legacyIsolated } = require('./patch-control-code.cjs');
const { findQuickJs, netnsAvailable } = require('./cm-sandbox.cjs');

const NOQJS = findQuickJs() ? false : 'QuickJS 파일 없음';
const LINUX_NETNS = process.platform === 'linux' && netnsAvailable();

test('CM-T04 Pd Code Mode는 CM-02 worker(QuickJS)에서: 같은 연산 목록 · env·process·require·SDK 없음 · 앱 비밀 env가 안 넘어감 · (Linux) 네트워크 없는 이름공간', { skip: NOQJS }, async () => {
  process.env.CM_T04_SECRET = 'must-not-leak';
  try {
    const code = 'const d = obj("dac~", 10, 300); for (const i of range(100)) { const o = obj("osc~ " + (100 + i)); connect(o, 0, d, i % 2); } send("freq", 440, "x"); dsp(1); move(0, 5, 5); edit(1, "osc~ 3"); del(2); disconnect(3, 0, 1, 0);';
    const a = opsFromCode(code); const b = await opsFromCodeIsolated(code, { graph: { objects: [] } });
    assert.equal(b.error, undefined, b.error);
    assert.deepEqual(b.ops, a.ops, '두 길이 같은 API 글 → 같은 연산 목록');
    assert.equal(b.isolation.engine, 'quickjs');
    if (LINUX_NETNS) assert.equal(b.isolation.netns, true);
    const probe = await opsFromCodeIsolated('obj([typeof process, typeof require, typeof globalThis.fetch, typeof tools, typeof project, typeof capabilities, typeof artifacts, typeof setTimeout].join(","))');
    assert.equal(probe.ops[0].text, 'undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined');
    const fn = await opsFromCodeIsolated('const p = obj.constructor("return process")(); obj(String(Object.keys(p.env).length));');
    assert.match(fn.error, /not defined|not a function|cannot read/i, '엔진 안 Function에는 호스트 process가 없음');
    const imp = await opsFromCodeIsolated('import("node:net").then(() => 0); obj("x");');
    assert.equal(imp.error === undefined ? imp.ops.length : 0, 1, '동적 import는 결과에 안 닿음(연산만 남음)');
    const tool = await opsFromCodeIsolated('globalThis.tools; obj("ok")');
    assert.equal(tool.ops[0].text, 'ok');
  } finally { delete process.env.CM_T04_SECRET; }
});

test('CM-T04 옛 vm 길(QuickJS 없는 설치본용)도 같은 바깥 겹: vm을 빠져나와 process를 얻어도 env 0 · net·dgram·dns·http·https·tls·fs·child_process throw · process.binding·stdout(소켓 constructor) 막힘', async () => {
  process.env.CM_T04_SECRET = 'must-not-leak';
  try {
    // graph는 호스트 JSON.parse로 만든 객체 → graph.constructor.constructor = vm 밖 Function(탈출 실측 경로, CM-00 T-03)
    const esc = 'const p = graph.constructor.constructor("return process")(); obj("env=" + Object.keys(p.env).length);'
      + ' for (const m of ["net","dgram","dns","http","https","tls","fs","child_process","worker_threads"]) { try { p.mainModule.require(m); obj(m + " OPEN") } catch (e) { obj(m + ":" + e.message) } }'
      + ' for (const k of ["binding","_linkedBinding","_getActiveHandles"]) { try { p[k]("tcp_wrap"); obj(k + " OPEN") } catch (e) { obj(k + ":blocked") } }'
      + ' try { const S = p.stdout.constructor; new S().connect(80, "1.1.1.1"); obj("SOCKET OPEN") } catch (e) { obj("socket:" + e.message) }';
    for (const netns of [false, true]) {
      if (netns && !LINUX_NETNS) continue;
      const r = await legacyIsolated(esc, { graph: { objects: [] }, netns });
      assert.equal(r.error, undefined, r.error);
      const t = r.ops.map((o) => o.text);
      assert.equal(t[0], 'env=0', `env 비어 있음(예전 228개) — netns ${netns}`);
      assert.ok(!t.some((x) => /OPEN/.test(x)), `열린 것 없음: ${t.join(' | ')}`);
      assert.ok(t.some((x) => /^net:blocked module: net/.test(x)) && t.some((x) => /^socket:blocked: process\.stdout/.test(x)));
      assert.equal(r.isolation.engine, 'vm-legacy'); assert.equal(r.isolation.netns, netns);
    }
    const ok = await legacyIsolated('for (const i of range(50)) obj("osc~ " + i)', {});
    assert.equal(ok.ops.length, 50, '옛 길도 정상 실행');
  } finally { delete process.env.CM_T04_SECRET; }
});

test('CM-T04 Linux 네트워크 이름공간: 옛 길의 바깥 프로세스에서 실제 연결 시도 → 닿지 않음(ENETUNREACH 등)', { skip: LINUX_NETNS ? false : 'unshare -rn 안 됨/리눅스 아님' }, async () => {
  // lockDown 전에 net을 잡아 둔 탐침을 같은 childSpawn(netns) 명령으로 — 겹 하나(이름공간)만 따로 확인
  const { spawn } = require('node:child_process');
  const { childSpawn } = require('./cm-sandbox.cjs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cmt04-'));
  const probe = path.join(dir, 'probe.cjs');
  fs.writeFileSync(probe, 'const net=require("node:net");const s=net.connect({host:"1.1.1.1",port:443});s.on("connect",()=>{console.log("CONNECTED");process.exit(0)});s.on("error",(e)=>{console.log("ERR "+e.code);process.exit(0)});setTimeout(()=>{console.log("TIMEOUT");process.exit(0)},3000);');
  try {
    const s = childSpawn({ heapMb: 64, quickjs: null, netns: true, entry: probe });
    const out = await new Promise((res) => { const c = spawn(s.cmd, s.argv, { env: s.env }); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', () => res(o.trim())); });
    assert.match(out, /^ERR (ENETUNREACH|EACCES|EAI_AGAIN|ECONNREFUSED)|^TIMEOUT$/, out);
    assert.doesNotMatch(out, /CONNECTED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('CM-T04 한도: 연산 2만 개까지(조각으로 옮김) · 넘으면 거절 · 무한 반복 cpu-limit · 큰 graph(5000 상자) 읽힘 · 스크립트 오류는 이유와 함께', { skip: NOQJS }, async () => {
  const big = await opsFromCodeIsolated('for (const i of range(20000)) obj("osc~ " + i, i % 1000, 10);');
  assert.equal(big.error, undefined, big.error); assert.equal(big.ops.length, 20000); assert.equal(big.ops[19999].text, 'osc~ 19999');
  const over = await opsFromCodeIsolated('for (const i of range(20001)) obj("osc~ " + i);');
  assert.match(over.error, /20000개 넘음/);
  const loop = await opsFromCodeIsolated('while (true) {}');
  assert.match(loop.error, /cpu-limit/);
  const g = await opsFromCodeIsolated('obj("n " + graph.objects.length + " " + graph.objects[4999].text)', { graph: { objects: Array.from({ length: 5000 }, (_, i) => ({ i, text: `osc~ ${i} "q"` })) } });
  assert.equal(g.ops[0].text, 'n 5000 osc~ 4999 "q"');
  const bad = await opsFromCodeIsolated('obj("a"); nope();');
  assert.match(bad.error, /^스크립트: .*nope/); assert.equal(bad.ops, 1);
});
