'use strict';
// TD-SHOW-01(PC 12-04 · 독립 검토 A–D): td_build가 지은 마지막 TOP을 결과 화면(out_picture)에 보이고, 되돌리기는 남은 것 → 원래 입력 차례로 · 사람이 다시 이은 배선은 덮지 않음.
// 등급: 생성된 파이썬 틀을 **작은 가짜 TD**(fixtures/fake_td_show.py — op·store/fetch·Select TOP·inputConnectors만)에서 실제로 돌림. 진짜 TD 확인은 PC 몫.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { tdBuildCode, tdUndoCode } = require('./ai-mcp-td.cjs');
const { TD_SEQ_ENSURE_PY } = require('./td-seq-link.cjs');

const py = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'print(1)']).status === 0);
function run(steps) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdshow-'));
  const files = steps.map((code, i) => { const f = path.join(dir, `${i}.py`); fs.writeFileSync(f, code); return f; });
  const driver = `import sys, json
sys.path.insert(0, ${JSON.stringify(path.join(__dirname, 'fixtures'))})
import fake_td_show as T
g = {'op': T.op, 'selectTOP': 'selectTOP', 'baseCOMP': 'baseCOMP', 'circleTOP': 'circleTOP', 'nullTOP': 'nullTOP'}
root = T.Op('/', 'root'); probe = root.create('baseCOMP', 'cw_probe'); comb = probe.create('compTOP', 'combine'); out = probe.create('nullTOP', 'out_picture'); out._in = [comb]
res = []
for f in sys.argv[1:]:
    exec(open(f, encoding='utf-8').read(), dict(g))
    sel = T.OPS.get('/cw_probe/ai_in_live')
    res.append({'out': [i.path for i in out.inputs], 'sel': sel.par._v.get('top') if sel else None})
print('RES' + json.dumps(res))`;
  const r = spawnSync(py, ['-I', '-c', driver, ...files], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.split('RES').pop());
}
const build = (name) => tdBuildCode({ nodes: [{ type: 'circleTOP', name }] }).code.replace(TD_SEQ_ENSURE_PY, '');
const human = 'op("/cw_probe").create("nullTOP", "mine"); op("/cw_probe/out_picture").inputConnectors[0].connect(op("/cw_probe/mine"))';

test('TD-SHOW-01 짓기 → 보임 · 되돌리기 → 원래 그림(combine)', { skip: !py && '파이썬 없음' }, () => {
  const r = run([build('A'), tdUndoCode(['/cw_ai/A'])]);
  assert.deepEqual(r[0], { out: ['/cw_probe/ai_in_live'], sel: '/cw_ai/A' });
  assert.deepEqual(r[1], { out: ['/cw_probe/combine'], sel: null });
});

test('TD-SHOW-01 검토 C·A: A·B 짓고 B 되돌리면 A · 사람이 다시 이은 뒤 A 되돌려도 사람 배선 그대로', { skip: !py && '파이썬 없음' }, () => {
  const r = run([build('A'), build('B'), tdUndoCode(['/cw_ai/B']), human, tdUndoCode(['/cw_ai/A'])]);
  assert.equal(r[1].sel, '/cw_ai/B');
  assert.deepEqual(r[2], { out: ['/cw_probe/ai_in_live'], sel: '/cw_ai/A' });
  assert.deepEqual(r[3].out, ['/cw_probe/mine']);
  assert.deepEqual(r[4], { out: ['/cw_probe/mine'], sel: null });
});

test('TD-SHOW-01 검토 B: 사람이 다시 이은 뒤 새로 지으면 되돌릴 곳 = 사람 배선', { skip: !py && '파이썬 없음' }, () => {
  const r = run([build('A'), human, build('B'), tdUndoCode(['/cw_ai/A', '/cw_ai/B'])]);
  assert.deepEqual(r[2], { out: ['/cw_probe/ai_in_live'], sel: '/cw_ai/B' });
  assert.deepEqual(r[3], { out: ['/cw_probe/mine'], sel: null });
});
