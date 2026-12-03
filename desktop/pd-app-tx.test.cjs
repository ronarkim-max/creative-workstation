'use strict';
// PD-INTEG: 앱 안 Pd 트랙 거래(pd-app-tx.cjs) — 진짜 Pd(pd-serve)로 구조를 읽고, 화면(ask)은 작품의 Pd 트랙 글을 가진 흉내.
// 확인: 거래 하나 = 화면에 'set' 한 번(앱 실행 취소 한 칸) · 실패·미리 보기는 아무것도 안 넣음 · CAS(사람이 그새 고치면 안 덮음) ·
//       넣은 뒤 진짜 소리 검사(dsptest verify, 따로 프로세스) · 앱 wasm 길(신호 정보 없음)도 같은 결과 · Code Mode.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { appPdTx, PdText, graphToFudi, serveEngine, verifyLine } = require('./pd-app-tx.cjs');
const { DEFAULT_BIN, PdServe } = require('./patch-control-pd.cjs');

const NOPD = fs.existsSync(DEFAULT_BIN) ? false : `pd-serve 없음(${DEFAULT_BIN})`;
const BASE = 'obj 20 20 r cw_pitch;\nobj 20 50 mtof;\nobj 20 80 osc~;\nobj 20 110 *~ 0.2;\nobj 20 140 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nconnect 3 0 4 0;\nconnect 3 0 4 1;';

/** 화면 흉내: Pd 트랙 글 하나 + 'set'마다 실행 취소 기록 한 칸 */
function fakeScreen(patch, probePd) {
  const s = { patch, history: [], sent: [] };
  s.ask = async (q) => {
    if (q.op === 'patch') return { ok: true, track: 't1', patch: s.patch };
    if (q.op === 'probe') { await probePd.fudi(`clear;\n${q.patch}`) /* 화면 흉내: 맨 위는 평평한 글(엔진이 __send pd-canvas를 막음) */; const g = await probePd.graph(); return { ok: true, graph: JSON.stringify({ dsp: 1, objects: g.objects.map(({ i, kind, x, y, in: a, out, ok, text }) => ({ i, kind, x, y, in: a, out, ok, text })), connections: g.connections }) }; } // 앱 wasm 그래프 꼴(신호 정보 없음)
    if (q.op === 'set') { if (q.expect !== s.patch) return { ok: false, error: '사람이 그새 Pd 패치를 고쳤어요' }; s.history.push(s.patch); s.patch = q.patch; return { ok: true, track: 't1' }; }
    return { ok: false, error: q.op };
  };
  s.inject = (t) => { s.sent.push(t); return 1; };
  s.undo = () => { s.patch = s.history.pop(); };
  return s;
}

test('PD-INTEG 앱 Pd 거래: 만들기·잇기·고치기·지우기·옮기기 한 거래 = 화면 set 한 번 · 실행 취소 한 번에 원래 글 · 넣은 뒤 소리 검사', { skip: NOPD }, async () => {
  const probePd = new PdServe(); const s = fakeScreen(BASE, probePd);
  try {
    const r = await appPdTx({ ask: s.ask, inject: s.inject, ops: [
      { op: 'create', id: 'lp', text: 'lop~ 800', x: 120, y: 110 }, { op: 'disconnect', from: 3, to: 4 }, { op: 'connect', from: 3, to: 'lp' }, { op: 'connect', from: 'lp', to: 4 },
      { op: 'edit', ref: 3, text: '*~ 0.25' }, { op: 'move', ref: 1, x: 60, y: 50 }, { op: 'send', receiver: 'cw_pitch', atoms: [69] }],
      spec: { seconds: 1, before: '__send cw_pitch 69;', checks: [{ kind: 'sine', hz: 440, tolHz: 2, maxHarmDb: -20 }] } });
    assert.equal(r.ok, true, JSON.stringify(r.errors)); assert.equal(r.committed, true); assert.equal(r.engine, 'pd-serve(같은 C)');
    assert.equal(s.history.length, 1, '작품에는 한 번만 넣음(실행 취소 한 칸)');
    assert.deepEqual(r.diff, { added: 1, removed: 0, moved: 1, edited: 1, connAdded: 2, connRemoved: 1 }); // 고친 상자는 원래 번호로 대응 — 다시 이은 선은 '더함'이 아님
    assert.match(s.patch, /lop~ 800/); assert.match(s.patch, /\*~ 0\.25/);
    assert.deepEqual(s.sent, ['__send cw_pitch 69;'], '실시간 값은 넣은 뒤 다리로');
    assert.equal(r.verify.pass, true, verifyLine(r.verify)); assert.equal(r.verify.verdicts.length, 2, '명세 + 늘 healthy');
    s.undo(); assert.equal(s.patch, BASE);
  } finally { await probePd.close(); }
});

test('PD-INTEG 앱 Pd 거래: 사전 거절(없는 상자·신호→제어) · 미리 보기 · 적용 뒤 비교 실패 · CAS — 모두 작품 그대로', { skip: NOPD }, async () => {
  const probePd = new PdServe(); const s = fakeScreen(BASE, probePd);
  try {
    const bad = await appPdTx({ ask: s.ask, ops: [{ op: 'create', id: 'x', text: 'nosuch~' }, { op: 'connect', from: 2, to: 1 }], verify: null });
    assert.equal(bad.ok, false); assert.equal(bad.phase, 'check'); assert.match(bad.errors.join(' '), /nosuch~/); assert.match(bad.errors.join(' '), /신호 출구/);
    const pv = await appPdTx({ ask: s.ask, ops: [{ op: 'delete', ref: 4 }], dryRun: true, verify: null });
    assert.equal(pv.ok, true); assert.equal(pv.phase, 'preview'); assert.equal(pv.diff.removed, 1);
    // 앱 wasm 길(pd-serve 없음 — engine:null): 신호 정보가 없어 신호→제어 규칙을 못 봄. Pd 0.56도 FUDI connect로는 받아 준다(DSP 때 문제) →
    // 정직하게 경고를 붙이고 미리 보기로만 확인(한계 — 문서 PD_INTEG). 입출구 수 검사는 wasm 길에서도 됨.
    const loose = await appPdTx({ ask: s.ask, ops: [{ op: 'connect', from: 2, to: 1 }], engine: null, dryRun: true, verify: null });
    assert.equal(loose.ok, true); assert.match(loose.warnings.join(' '), /신호/); assert.equal(loose.engine, '앱 안 Pd(wasm)');
    const port = await appPdTx({ ask: s.ask, ops: [{ op: 'connect', from: 2, to: 1, inlet: 5 }], engine: null, verify: null });
    assert.equal(port.ok, false); assert.match(port.errors[0], /입구 5 없음/);
    // CAS: 거래 도중 사람이 고침 → 안 덮음
    const human = { ...s, ask: async (q) => { if (q.op === 'set') s.patch = `${s.patch}\nobj 300 300 f;`; return s.ask(q); } };
    const cas = await appPdTx({ ask: human.ask, ops: [{ op: 'create', text: 'osc~ 1' }], verify: null });
    assert.equal(cas.ok, false); assert.equal(cas.phase, 'commit'); assert.match(cas.errors[0], /사람이/);
    assert.equal(s.history.length, 0);
  } finally { await probePd.close(); }
});

test('PD-INTEG 앱 Pd 거래: wasm 길 = pd-serve 길 같은 글 · Code Mode 상자 40+선 40 = 부름 1번 · 하위 캔버스는 이유와 거절', { skip: NOPD }, async () => {
  const probePd = new PdServe(); const a = fakeScreen(BASE, probePd), b = fakeScreen(BASE, probePd);
  try {
    const ops = [{ op: 'create', id: 'n', text: 'noise~' }, { op: 'connect', from: 'n', to: 4, inlet: 1 }, { op: 'delete', ref: 0 }];
    const r1 = await appPdTx({ ask: a.ask, ops, verify: null }), r2 = await appPdTx({ ask: b.ask, ops, engine: null, verify: null });
    assert.equal(r1.ok && r2.ok, true, JSON.stringify([r1.errors, r2.errors])); assert.equal(a.patch, b.patch);
    const c = await appPdTx({ ask: a.ask, code: 'const d = 3; for (const i of range(40)) { const o = obj("osc~ " + (100 + i), 300, 20 + i * 20); connect(o, 0, d, 0); }', verify: null });
    assert.equal(c.ok, true, JSON.stringify(c.errors)); assert.equal(c.diff.added, 40); assert.equal(c.diff.connAdded, 40); assert.equal(a.history.length, 2);
    const sub = await appPdTx({ ask: a.ask, ops: [{ op: 'create', text: 'f', canvas: 'pd-voice' }], verify: null });
    assert.equal(sub.ok, false); assert.match(sub.errors.join(' '), /pd-voice/);
  } finally { await probePd.close(); }
});

test('PD-INTEG graphToFudi는 앱 music-pd.ts와 같은 규칙 · PdText 지우기 = 번호 당김', async () => {
  const g = { objects: [{ kind: 'obj', x: 1, y: 2, text: 'osc~ 3' }, { kind: 'msg', x: 4, y: 5, text: '\\$1 15' }, { kind: 'atom', x: 6, y: 7, text: '' }, { kind: 'text', x: 8, y: 9, text: 'hi' }], connections: [[0, 0, 1, 0]] };
  assert.equal(graphToFudi(g), 'obj 1 2 osc~ 3;\nmsg 4 5 \\$1 15;\nfloatatom 6 7 5 0 0 0 - - - 0;\ntext 8 9 hi;\nconnect 0 0 1 0;');
  const t = new PdText('', async () => ({ objects: g.objects.map((o, i) => ({ ...o, i })), connections: [[0, 0, 3, 0], [2, 0, 3, 0]] }));
  await t.del('pd-canvas', 1); assert.equal(t.patch, 'obj 1 2 osc~ 3;\nfloatatom 6 7 5 0 0 0 - - - 0;\ntext 8 9 hi;\nconnect 0 0 2 0;\nconnect 1 0 2 0;');
  await t.fudi('__send pd-canvas obj 5 5 f;\n__send freq 3;\n__dsp 1;'); assert.match(t.patch, /obj 5 5 f;$/); assert.deepEqual(t.sends, [{ receiver: 'freq', atoms: '3' }]);
  assert.equal(serveEngine('/nope/pd-serve'), null);
});
