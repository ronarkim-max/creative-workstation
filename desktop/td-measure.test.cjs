'use strict';
// DESIGN-VERIFY-01: 앱이 보이는 TD 그림(out_picture)을 신호 0→1로 직접 재서 설계대로인지 판정 — 생성된 파이썬 틀을 작은 가짜 TD(fixtures/fake_td_measure.py)에서 실제로 돌림.
// 'good' = 킥에 원이 커지고 저음에 붉어짐 · 'gray' = 원만 커지고 흑백(P78 PC 결함: 붉은·파란 연산자가 보이는 사슬 밖)
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { tdMeasure, readChecks } = require('./td-measure.cjs');

const py = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import numpy']).status === 0);
function fakeHub(model, { failRead = false } = {}) {
  const state = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tdm-')), 's.json');
  const calls = [];
  const hub = async (body) => {
    calls.push(body.args.code);
    if (failRead && /numpyArray/.test(body.args.code)) return { ok: false, error: 'TD 답 없음' };
    const driver = `import sys\nsys.path.insert(0, ${JSON.stringify(path.join(__dirname, 'fixtures'))})\nimport fake_td_measure as T\nexec(open(sys.argv[1], encoding='utf-8').read(), {'op': T.op})`;
    const f = state + `.${calls.length}.py`; fs.writeFileSync(f, body.args.code);
    const r = spawnSync(py, ['-I', '-c', driver, f], { encoding: 'utf8', env: { ...process.env, FAKE_TD_STATE: state, FAKE_TD_MODEL: model } });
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
  assert.equal(s.rx, true, '받기 다시 켬');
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
