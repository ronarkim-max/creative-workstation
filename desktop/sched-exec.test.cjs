'use strict';
// EXP-SAMPLE-SCHED-01: Electron 메인 쪽 중계(sched-exec.cjs) — ① 같은 견본으로 요청·결과 검사(앱 TS·Rust와 같은 판정) ② 진짜 Rust 실행기를 띄워 실시간 모드에서 왕복:
// 앞 100ms 예약은 모두 목표 샘플 · 보내기 전에 40ms 막히면 늦음 → 정책대로 · 장치 재시작 → 기다리던 예약 stale-epoch · 시계 왕복 시간(IPC 지연) 기록.
// 실행기 파일: CW_SCHED_EXEC 또는 공유 빌드 폴더의 debug 실행 파일. 없으면 ② 는 이유와 함께 건너뜀(통과로 세지 않게 skip).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSchedExec, checkRequest, checkResult } = require('./sched-exec.cjs');

const FIX = path.join(__dirname, '..', 'experiments', 'sample-sched', 'contract', 'fixtures');
const BIN = process.env.CW_SCHED_EXEC || '/home/claude/cargo-target/debug/cw-sched-exec';
const SR = 48000, BEAT = SR / 2;

test('견본: 좋은 요청·결과는 통과 · 틀린 견본은 모두 거절(앱 TS·Rust와 같은 파일)', () => {
  const files = fs.readdirSync(FIX).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 18);
  for (const f of files) {
    const x = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
    const why = f.includes('req-') ? checkRequest(x) : checkResult(x);
    if (f.startsWith('bad-')) assert.notEqual(why, null, `${f}: 거절돼야 함`); else assert.equal(why, null, `${f}: ${why}`);
  }
});

const hold = (ms) => { const t = Date.now(); while (Date.now() - t < ms) { /* 메인 막힘 */ } };
const req = (id, targetFrame, value, late = 'defer') => ({ v: 1, kind: 'schedule', requestId: id, graphVersion: 1, clockEpoch: 0, targetFrame, nodeId: 'fm1', change: { param: 'modRatio', value }, late, boundaryFrames: BEAT });

test('진짜 실행기(실시간 흉내): 앞 100ms 예약 = 목표 샘플 · 40ms 막혀 늦게 보내면 정책대로 · 재시작 → stale-epoch · 시계 왕복', { skip: fs.existsSync(BIN) ? false : `실행기 파일 없음: ${BIN}` }, async () => {
  const got = [], bad = [];
  const ex = startSchedExec(BIN, { args: ['--realtime', '--sr', String(SR)], onResult: (r) => got.push(r), onBad: (w, l) => bad.push([w, l]) });
  const waitFor = async (id, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { const r = got.find((x) => x.requestId === id); if (r) return r; await new Promise((s) => setTimeout(s, 5)); } return null; };
  const rtt = [], rows = [];
  try {
    ex.graph(1);
    for (let k = 0; k < 15; k++) {
      const c = await ex.clock(); rtt.push(c.rttMs);
      const target = c.frame + Math.round(0.1 * SR), id = `on-${k}`;
      assert.equal(ex.send(req(id, target, 1 + (k % 4))).ok, true);
      const r = await waitFor(id); rows.push({ case: '앞 100ms', id, target, status: r?.status, actual: r?.actualFrame ?? null });
      assert.equal(r?.status, 'applied', id); assert.equal(r.actualFrame, target, `${id}: 실제 = 목표`);
    }
    for (const late of ['defer', 'cancel', 'asap']) for (let k = 0; k < 4; k++) {
      const c = await ex.clock(), target = c.frame + Math.round(0.005 * SR), id = `late-${late}-${k}`;
      hold(40); // 목표를 정한 뒤 보내기 전에 메인이 막힘
      ex.send(req(id, target, 2 + k, late));
      const r = await waitFor(id, 2000); rows.push({ case: `40ms 막힘 · ${late}`, id, target, status: r?.status, actual: r?.actualFrame ?? null, deferred: r?.deferred });
      if (late === 'defer') { assert.equal(r?.status, 'deferred-applied', id); assert.equal((r.actualFrame - target) % BEAT, 0); }
      if (late === 'cancel') { assert.equal(r?.status, 'late-cancelled', id); assert.equal(r.actualFrame, null); }
      if (late === 'asap') { assert.equal(r?.status, 'applied', id); assert.ok(r.actualFrame > target, `${id}: 목표보다 늦게`); }
    }
    // 장치 재시작 전 예약 무효화: 1초 뒤 예약 → 재시작 → stale-epoch(새 세대 번호로 옮기지 않음)
    const c = await ex.clock();
    ex.send(req('far', c.frame + SR, 9)); await new Promise((s) => setTimeout(s, 30)); ex.restart();
    const far = await waitFor('far'); rows.push({ case: '재시작 전 예약', id: 'far', status: far?.status });
    assert.equal(far?.status, 'stale-epoch');
    const c2 = await ex.clock(); assert.equal(c2.clockEpoch, 1);
    // 새 세대로는 다시 적용됨
    const t2 = c2.frame + Math.round(0.1 * SR); ex.send({ ...req('after', t2, 3), clockEpoch: 1 });
    const af = await waitFor('after'); assert.equal(af?.actualFrame, t2);
    // 옛 세대 번호로 보내면 거절
    ex.send(req('old', c2.frame + SR, 3)); const old = await waitFor('old'); assert.equal(old?.status, 'stale-epoch');
    assert.deepEqual(bad, [], '실행기가 낸 줄은 모두 v1 결과 검사를 지나야 함');
  } finally { await ex.close(); }
  rtt.sort((a, b) => a - b);
  const out = path.join(__dirname, '..', 'experiments', 'sample-sched', 'bench', 'rust-ipc.json');
  fs.writeFileSync(out, JSON.stringify({ when: new Date().toISOString(), grade: 'node:test 실험(진짜 Rust 실행기 · 실시간 흉내 · 장치 없음 · 이 기계)', clockRttMs: { min: rtt[0], p50: rtt[Math.floor(rtt.length / 2)], max: rtt[rtt.length - 1] }, rows }, null, 1));
});
