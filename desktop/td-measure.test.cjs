'use strict';
// DESIGN-VERIFY-01: 앱이 보이는 TD 그림(out_picture)을 신호 0→1로 직접 재서 설계대로인지 판정 — 생성된 파이썬 틀을 작은 가짜 TD(fixtures/fake_td_measure.py)에서 실제로 돌림.
// 'good' = 킥에 원이 커지고 저음에 붉어짐 · 'gray' = 원만 커지고 흑백(P78 PC 결함: 붉은·파란 연산자가 보이는 사슬 밖)
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { tdMeasure, readChecks } = require('./td-measure.cjs');

const py = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import numpy']).status === 0);
function fakeHub(model, { failRead = false, missing = '', seed = null } = {}) {
  const state = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tdm-')), 's.json');
  if (seed) fs.writeFileSync(state, JSON.stringify(seed));
  const calls = [];
  const hub = async (body) => {
    calls.push(body.args.code);
    if (failRead && /numpyArray/.test(body.args.code)) return { ok: false, error: 'TD 답 없음' };
    const driver = `import sys\nsys.path.insert(0, ${JSON.stringify(path.join(__dirname, 'fixtures'))})\nimport fake_td_measure as T\nexec(open(sys.argv[1], encoding='utf-8').read(), {'op': T.op})`;
    const f = state + `.${calls.length}.py`; fs.writeFileSync(f, body.args.code);
    const r = spawnSync(py, ['-I', '-c', driver, f], { encoding: 'utf8', env: { ...process.env, FAKE_TD_STATE: state, FAKE_TD_MODEL: model, FAKE_TD_MISSING: missing } });
    return r.status === 0 ? { ok: true, text: r.stdout } : { ok: true, isError: true, text: r.stderr };
  };
  return { hub, calls, state: () => JSON.parse(fs.readFileSync(state, 'utf8')) };
}
const CHECKS = [
  { part: '킥이 칠 때마다 원이 커짐', signal: 'seq_beat', measure: 'area', expect: 'up' },
  { part: '저음이 커지면 붉게', signal: 'band_low', measure: 'red', expect: 'up' },
];
const fast = { wait: 0, sleep: async () => {} };

test('설계대로 지은 그림은 두 약속 모두 통과 · 끝나면 신호·받기 원래대로', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const f = fakeHub('good');
  const r = await tdMeasure(f.hub, CHECKS, fast);
  assert.equal(r.ok, true, r.why);
  assert.deepEqual(r.results.map((x) => x.ok), [true, true]);
  const s = f.state();
  assert.equal(s.rx, true, '받기 다시 켬'); assert.equal(s.rx2, true, '이름이 다른 받기도 다시 켬');
  assert.equal(s.v.band_low, 0.3); assert.equal(s.v.seq_beat, 0.3);
  assert.deepEqual(s.st, {}, '저장한 것 지움');
});

test('P78 결함(흑백): 원 크기는 통과 · "붉게"는 안 맞음으로 잡고 숫자를 보임', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const r = await tdMeasure(fakeHub('gray').hub, CHECKS, fast);
  assert.deepEqual(r.results.map((x) => x.ok), [true, false]);
  assert.match(r.results[1].text, /붉은 정도 0→0 \(올라야 하는데 그대로\)/);
});

test('재다가 TD가 답을 안 해도 신호 되돌리기는 함', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const f = fakeHub('good', { failRead: true });
  const r = await tdMeasure(f.hub, CHECKS, fast);
  assert.equal(r.ok, false); assert.match(r.why, /재다가 멈춤/);
  assert.match(f.calls.at(-1), /cw_meas_hold/); assert.equal(f.state().rx, true); assert.equal(f.state().v.band_low, 0.3);
});

test('약속 검사: 모르는 신호·잴 값은 거절(TD에 아무것도 안 보냄)', async () => {
  assert.match(readChecks([{ part: 'x', signal: 'os.system', measure: 'red', expect: 'up' }]).error, /signal/);
  assert.match(readChecks([{ part: 'x', signal: 'band_low', measure: 'hue', expect: 'up' }]).error, /measure/);
  assert.match(readChecks([]).error, /1~8/);
  let n = 0; const r = await tdMeasure(async () => { n++; return { ok: true, text: '{}' }; }, [{ part: 'x', signal: 'nope', measure: 'red', expect: 'up' }]);
  assert.equal(r.ok, false); assert.equal(n, 0);
});

test('검토: 박마다 1 → 0.6초 감쇠하는 반응도 잡음(1 뒤 여러 번 읽음)', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const r = await tdMeasure(fakeHub('decay').hub, [CHECKS[0]], { wait: 800 });
  assert.equal(r.results[0].ok, true, r.results[0].text);
});
test('검토: 단색(1채널) 그림도 읽음 · 흑백이면 붉게는 안 맞음', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const r = await tdMeasure(fakeHub('mono').hub, CHECKS, fast);
  assert.equal(r.why, undefined); assert.deepEqual(r.results.map((x) => x.ok), [true, false]);
});
test('검토: 예전 연결이라 신호가 없으면 설계 탓으로 안 함(why) · 되돌림', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const f = fakeHub('good', { missing: 'band_low' });
  const r = await tdMeasure(f.hub, CHECKS, fast);
  assert.equal(r.ok, false); assert.match(r.why, /band_low 신호가 없어요/); assert.deepEqual(r.results.map((x) => x.ok), [true], '있는 신호(seq_beat)는 잼 · 없는 것은 판정 안 함');
  assert.equal(f.state().rx, true);
});
test('검토: 앞 재기가 끊겨 남은 붙잡기(받기 꺼짐·0/1)는 시작할 때 먼저 원래대로', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const v = { seq_beat: 1, seq_note: 0, band_level: 0, band_low: 1, band_mid: 0, band_high: 0, sound: 0, surface: 0, swarm: 0, wind: 0, particles: 0, fm: 0, hesitate: 0, amount: 0, motion: 0 };
  const orig = Object.fromEntries(Object.keys(v).map((k) => [k, 0.7]));
  const f = fakeHub('good', { seed: { v, rx: false, rx2: true, st: { cw_meas_hold: { rx: true, v: orig } } } });
  const r = await tdMeasure(f.hub, [CHECKS[0]], fast);
  assert.equal(r.ok, true); assert.equal(f.state().v.band_low, 0.7, '남은 붙잡기의 원래 값'); assert.equal(f.state().rx, true);
});
test('검토: 동시에 두 번 불러도 차례로(서로의 신호를 덮지 않음)', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const f = fakeHub('good');
  let live = 0, peak = 0;
  const hub = async (b, ms) => { live++; peak = Math.max(peak, live); try { return await f.hub(b, ms); } finally { live--; } };
  const [a, b] = await Promise.all([tdMeasure(hub, [CHECKS[0]], fast), tdMeasure(hub, [CHECKS[1]], fast)]);
  assert.equal(a.ok && b.ok, true); assert.equal(peak, 1);
  const rs = f.calls.map((c, i) => (/restored/.test(c) ? i : -1)).filter((i) => i >= 0);
  assert.equal(rs.length, 4); assert.equal(rs[2], rs[1] + 1, '첫 재기의 끝 되돌림 바로 다음이 둘째의 시작 되돌림');
});

test('PC P79: TD MCP가 우리 줄을 자기 JSON 글로 싸서 줘도 찾음 · 값이 없으면 설계 판정 대신 재기 실패', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const { ourLine } = require('./td-measure.cjs');
  assert.deepEqual(ourLine(JSON.stringify({ success: true, data: { result: null, stdout: 'x\nCWM1{"ok": true, "red": 0.1}\n' } })), { ok: true, red: 0.1 });
  assert.equal(ourLine('{"success":true}'), null);
  const f = fakeHub('good');
  const wrap = async (b, ms) => { const r = await f.hub(b, ms); return { ...r, text: JSON.stringify({ success: true, data: { stdout: r.text } }) }; };
  const r = await tdMeasure(wrap, CHECKS, fast);
  assert.equal(r.ok, true, r.why); assert.deepEqual(r.results.map((x) => x.ok), [true, true]);
  const blank = async (b) => (/numpyArray/.test(b.args.code) ? { ok: true, text: 'CWM1{"ok": true}' } : { ok: true, text: 'CWM1{"ok": true, "missing": []}' });
  const z = await tdMeasure(blank, CHECKS, fast);
  assert.equal(z.ok, false); assert.equal(z.results.length, 0); assert.match(z.why, /못 읽음.*설계 판정 안 함/);
});

test('PC P80: 이름이 다른 OSC 받기도 끄고 재기 · 무언가 계속 덮으면 설계 판정 대신 재기 실패(되읽기)', { skip: !py && '파이썬+numpy 없음' }, async () => {
  const r = await tdMeasure(fakeHub('good').hub, CHECKS, fast);
  assert.equal(r.ok, true, r.why);
  const z = await tdMeasure(fakeHub('stuck').hub, CHECKS, fast);
  assert.equal(z.ok, false); assert.equal(z.results.length, 0); assert.match(z.why, /seq_beat을\(를\) 1로 놓았는데 TD에서 0.*설계 판정 안 함/);
});
