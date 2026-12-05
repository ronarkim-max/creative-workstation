'use strict';
// FX-04(SURVEY_B_G D4 · CM-05 남은 것): TD·Max 구조 지문 → Code Mode 쓰기 전 revision 검사. 사람이 TD/Max에서 직접 고친 뒤 run 쓰기 = stale 거절(덮지 않음).
// 등급: 제품 길(createAiMcp → 쓰기 고리 → 진짜 broker·QuickJS worker → mcp 길) + **상태 있는 가짜 허브**(진짜 TD·Max 아님) ·
//       TD 지문 파이썬은 진짜 python3로 **가짜 td 객체** 위에서 돌림(TD API 자체는 PC 확인 목록).
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createAiMcp } = require('./ai-mcp.cjs');
const R = require('./cm-ext-revision.cjs');

function world() {
  const max = new Map([['human_dial', 'dial']]), td = new Set(['/project1/human']);
  const pending = []; // '시간이 지남'(max.signal.check 부름) 때 사람이 하는 편집
  const counts = { maxRead: 0, tdFp: 0, add: 0, build: 0 };
  const car = { status: () => ({ kind: 'embedded', state: 'ready' }), internal: async (r) => (r.action === 'log' ? { ok: true, entries: [], pins: [], hash: 'h0' } : r.action === 'pin' ? { ok: true, pin: 1, from: 1, hash: 'h0' } : r.action === 'command' ? { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [] } } } : { ok: true }) };
  const hub = async (b) => {
    if (b.list) {
      if (b.server === 'max') return { ok: true, tools: ['get_objects_in_patch', 'add_max_object', 'connect_max_objects', 'set_number', 'set_message_text', 'set_object_attribute', 'remove_max_object', 'check_signal_safety'], schemas: {} };
      if (b.server === 'td') return { ok: true, tools: ['get_td_info', 'execute_code'], schemas: {} };
      return { ok: false, error: 'no' };
    }
    if (b.server === 'max' && b.remove) { for (const v of b.remove) max.delete(v); return { ok: true, text: 'removed' }; }
    if (b.server === 'max') {
      if (b.tool === 'check_signal_safety') { while (pending.length) pending.shift()(); return { ok: true, text: '{"safe": true}' }; }
      if (b.tool === 'get_objects_in_patch') { counts.maxRead++; return { ok: true, text: JSON.stringify({ boxes: [...max].map(([v, text]) => ({ box: { varname: v, text, patching_rect: [Math.random() * 100, 0, 40, 20] } })), lines: [] }) }; }
      if (b.tool === 'add_max_object') { counts.add++; max.set(b.args.varname, `${b.args.obj_type}`); return { ok: true, text: '{"success": true}' }; }
      if (b.tool === 'set_number') return { ok: true, text: '{"success": true}' };
      if (b.tool === 'remove_max_object') { max.delete(b.args.varname); return { ok: true, text: '{"success": true}' }; }
      return { ok: true, text: '{"success": true}' };
    }
    if (b.server === 'td' && b.tool === 'get_td_info') return { ok: true, text: '{"version": "fake"}' };
    if (b.server === 'td' && b.tool === 'execute_code') {
      const code = b.args.code;
      if (code === R.TD_FP_CODE) { counts.tdFp++; return { ok: true, text: `textport noise\n${JSON.stringify({ cw_fp: crypto.createHash('sha256').update([...td].sort().join('|')).digest('hex').slice(0, 24), ops: td.size })}` }; }
      const lits = (() => { const m = /json\.loads\(("(?:[^"\\]|\\.)*")\)/.exec(code); return m ? JSON.parse(JSON.parse(m[1])) : null; })();
      if (code.includes("'left'")) return { ok: true, text: JSON.stringify({ left: lits.filter((p) => td.has(p)) }) };
      if (code.includes("'removed'")) { let n = 0; for (const p of lits) if (td.delete(p)) n++; return { ok: true, text: JSON.stringify({ removed: n }) }; }
      if (code.includes('spec = json.loads')) { counts.build++; for (const n of lits.nodes) td.add(`/cw_ai/${n.name}`); return { ok: true, text: JSON.stringify({ made: lits.nodes.map((n) => `/cw_ai/${n.name}`) }) }; }
      return { ok: true, text: '{}' };
    }
    return { ok: false, error: 'x' };
  };
  return { max, td, pending, counts, car, hub };
}

async function rig(t, w) {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  cmw.setCmStore(createDocumentStore(createSeedProject()));
  const ai = createAiMcp({ hub: w.hub, ensure: async () => ({ ok: true }), car: w.car, work: { ask: (q) => cmw.answerCm(q) }, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['max', 'td'] });
  const runs = [];
  t.after(async () => { for (const id of runs) await ai.codeModeWrite.rollback(id).catch(() => null); await p.finish(); }); // 미리 보기 run은 lock을 쥠(CM05-LOCK-HOLD) — 다음 시험을 위해 버림
  const run = ai._run();
  return async (code) => { const r = JSON.parse((await ai._call(run, run.servers, 'cm_execute', { code })).text); if (r.runId) runs.push(r.runId); return r; };
}

test('Max 구조 지문: 같은 구조 = 같은 지문(자리·순서 무시) · 물체·글·연결이 바뀌면 다름 · JSON 아님 = 답 글 지문', () => {
  const a = JSON.stringify({ boxes: [{ box: { varname: 'x', text: 'cycle~ 220', numinlets: 2, numoutlets: 1, patching_rect: [1, 2, 3, 4] } }, { box: { id: 'obj-2', maxclass: 'dial' } }], lines: [{ patchline: { source: ['obj-2', 0], destination: ['x', 0] } }] });
  const b = JSON.stringify({ boxes: [{ box: { id: 'obj-2', maxclass: 'dial' } }, { box: { varname: 'x', text: 'cycle~ 220', numinlets: 2, numoutlets: 1, patching_rect: [90, 9, 3, 4] } }], lines: [{ patchline: { source: ['obj-2', 0], destination: ['x', 0] } }] });
  assert.equal(R.maxFingerprint(a), R.maxFingerprint(b)); assert.match(R.maxFingerprint(a), /^m:/);
  assert.notEqual(R.maxFingerprint(a), R.maxFingerprint(a.replace('cycle~ 220', 'cycle~ 330')));
  assert.notEqual(R.maxFingerprint(a), R.maxFingerprint(a.replace(/"lines":\[.*\]/, '"lines":[]')));
  // 검토3 P1: 구조를 못 읽은 답(오류·JSON 아님·boxes/lines 없음·상자 모양 틀림)은 지문이 아니라 모름(사용자 결정: 그 Max 쓰기 거절)
  // 검토4 P1: 연결 항목·상자 식별자 모양까지 — 못 읽은 부분이 있으면 모름
  const okBox = '{"box":{"maxclass":"cycle~","varname":"a"}}';
  for (const bad of [`{"boxes":[${okBox}],"lines":[{}]}`, `{"boxes":[${okBox}],"lines":[{"patchline":{"unrecognized":true}}]}`, `{"boxes":[${okBox}],"lines":[{"patchline":{"source":["a"],"destination":["b",0]}}]}`,
    `{"boxes":[${okBox}],"lines":[{"patchline":{"source":["a",-1],"destination":["b",0]}}]}`, `{"boxes":[${okBox}],"lines":[{"patchline":{"source":["",0],"destination":["b",0]}}]}`, `{"boxes":[${okBox}],"lines":[{"patchline":{"source":["a","0"],"destination":["b",0]}}]}`,
    '{"boxes":[{"box":{"maxclass":"cycle~"}}],"lines":[]}', `{"boxes":[${okBox}],"lines":[null]}`]) {
    assert.equal(R.maxFingerprint(bad), null, bad); assert.ok(R.maxRead(bad).why, bad);
  }
  assert.match(R.maxFingerprint(`{"boxes":[${okBox},{"box":{"maxclass":"dac~","id":"obj-2"}}],"lines":[{"patchline":{"source":["a",0],"destination":["obj-2",1]}},{"src":"a","outlet":0,"dst":"obj-2","inlet":0}]}`), /^m:/);
  for (const bad of ['not json', '', '{"error":"patch unavailable"}', '{"boxes":[]}', '{"lines":[]}', '{"boxes":[{"box":{}}],"lines":[]}', '{"boxes":"x","lines":[]}', '[1,2]', '{"boxes":[],"lines":[],"error":"x"}']) {
    assert.equal(R.maxFingerprint(bad), null, bad); assert.ok(R.maxRead(bad).why, bad);
  }
  // 실 Max 답 꼴(PC 벤치 기록 cm-bench-results/2026-11-25-pc-real-3 maxRaw): boxes[{box:{maxclass,varname,patching_rect}}] · lines[{patchline:{source,destination}}]
  const real = JSON.stringify({ boxes: [{ box: { maxclass: 'cycle~', varname: 'a', patching_rect: [1, 2, 3, 4] } }], lines: [{ patchline: { source: ['a', 0], destination: ['b', 0] } }] });
  assert.match(R.maxFingerprint(real), /^m:/);
  assert.equal(R.tdFingerprintFrom('x\n{"cw_fp": "abcdef012345", "ops": 3}'), 't:abcdef012345');
  assert.equal(R.tdFingerprintFrom('{"cw_fp": null, "ops": 20001, "why": "too many"}'), null);
  assert.equal(R.tdFingerprintFrom('에러'), null);
});

test('TD 지문 파이썬(진짜 python3 · 가짜 td 객체): 읽기만 · 같은 상태 = 같은 지문 · 프레임 값(내보내기 모드)은 무시 · 구조·상수·식·DAT 글·연결이 바뀌면 다름 · /sys 밖 · 상한 넘으면 null', () => {
  const prelude = `
import json, sys
class M:
    def __init__(s, n): s.n = n
    def __str__(s): return 'ParMode.' + s.n
class P:
    def __init__(s, name, mode='CONSTANT', val=0, expr='', default=False): s.name, s.mode, s.val, s.expr, s.isDefault = name, M(mode), val, expr, default
class O:
    def __init__(s, path, t, fam, pars=(), kids=(), inputs=(), text=None):
        s.path, s.OPType, s.family, s._p, s.children, s.inputs = path, t, fam, list(pars), list(kids), list(inputs)
        if text is not None: s.text = text
    def pars(s): return s._p
S = json.loads(sys.argv[1])
noise = O('/project1/noise1', 'noiseTOP', 'TOP', [P('period', val=S['period']), P('seed', default=True), P('tx', 'EXPRESSION', expr=S['expr']), P('ty', 'EXPORT', val=S['frame'])])
dat = O('/project1/text1', 'textDAT', 'DAT', text=S['text'])
lvl = O('/project1/level1', 'levelTOP', 'TOP', inputs=[noise] if S['wire'] else [])
kids = [noise, dat, lvl] + ([O('/project1/extra', 'nullTOP', 'TOP')] if S['extra'] else [])
proj = O('/project1', 'containerCOMP', 'COMP', kids=kids)
sysop = O('/sys', 'containerCOMP', 'COMP', kids=[O('/sys/x', 'nullCHOP', 'CHOP', [P('v', val=S['frame'])])])
root = O('/', 'containerCOMP', 'COMP', kids=[proj, sysop])
def op(p): return root
`;
  const run = (s, code = R.TD_FP_CODE) => R.tdFingerprintFrom(execFileSync('python3', ['-I', '-c', prelude + code, JSON.stringify(s)], { encoding: 'utf8' }));
  const base = { period: 1, expr: 'absTime.seconds', frame: 1, text: 'hi', wire: true, extra: false };
  const f0 = run(base);
  assert.match(f0, /^t:[0-9a-f]{24}$/);
  assert.equal(run(base), f0, '같은 상태 = 같은 지문');
  assert.equal(run({ ...base, frame: 999 }), f0, '내보내기 모드 값·/sys 안은 지문에 없음(매 프레임 바뀌는 것)');
  for (const [k, v] of [['period', 2], ['expr', 'absTime.frame'], ['text', 'bye'], ['wire', false], ['extra', true]]) assert.notEqual(run({ ...base, [k]: v }), f0, `${k}가 바뀌면 다름`);
  assert.equal(run(base, R.TD_FP_CODE.replace(`LIMIT = ${R.TD_LIMIT}`, 'LIMIT = 2')), null, '상한을 넘으면 지문 없음(모름)');
  assert.ok(!/\.(destroy|create|copy|save)\(|\.val\s*=|\.expr\s*=|\.text\s*=/.test(R.TD_FP_CODE), '읽기 전용(바꾸는 부름 없음)');
  // 검토 FX-04②: 부분 읽기 예외(inputs·pars()·파라미터 하나·DAT text)면 지문을 내지 않음(모름) — 예외 이름을 해시에 넣어 '같은 지문'이 되면 사람 편집을 못 봄
  const runP = (patch) => R.tdFingerprintFrom(execFileSync('python3', ['-I', '-c', `${prelude}\n${patch}\n${R.TD_FP_CODE}`, JSON.stringify(base)], { encoding: 'utf8' }));
  assert.equal(runP("def _bad(s):\n    raise RuntimeError('cook')\nO.pars = _bad"), null, 'pars() 예외 → 모름');
  assert.equal(runP("type(noise).inputs = property(lambda s: (_ for _ in ()).throw(RuntimeError('x')))"), null, 'inputs 예외 → 모름');
  assert.equal(runP("P.isDefault = property(lambda s: (_ for _ in ()).throw(RuntimeError('x')))"), null, '파라미터 하나 예외 → 모름');
  assert.equal(runP("type(dat).text = property(lambda s: (_ for _ in ()).throw(RuntimeError('x')))"), null, 'DAT text 예외 → 모름');
  const out = execFileSync('python3', ['-I', '-c', `${prelude}\nO.pars = lambda s: (_ for _ in ()).throw(RuntimeError('cook'))\n${R.TD_FP_CODE}`, JSON.stringify(base)], { encoding: 'utf8' });
  assert.match(out, /"why": "partial read: pars/, '왜 모르는지 적음');
  const g = execFileSync('python3', ['-I', '-c', `${prelude}\n${R.TD_FP_CODE}\nprint(sorted(k for k in globals() if not k.startswith('__') and k not in ('json','sys','M','P','O','S','noise','dat','lvl','kids','proj','sysop','root','op')))`, JSON.stringify(base)], { encoding: 'utf8' });
  assert.match(g.trim().split('\n').at(-1), /^\[\]$/, '실행 전역에 남기는 이름 없음(h·n·why·walk·hashlib 안 흘림)');
  // 검토 2차 ⑤: 필수 칸(COMP children · inputs · family · OPType)이 없으면 기본값으로 지문을 내지 않고 모름
  assert.equal(runP("del root.children"), null, '루트 children 없음 → 모름(빈 프로젝트 지문 아님)');
  assert.equal(runP("del dat.family"), null, 'family 없음 → 모름(DAT 글이 지문에서 빠지지 않게)');
  assert.equal(runP("del lvl.inputs"), null, 'inputs 없음 → 모름');
  assert.equal(runP("del noise.OPType"), null, 'OPType 없음 → 모름');
  // 검토 2차 ⑥: 사용자 전역 이름(같은 이름 포함)을 덮거나 지우지 않음
  const keep = execFileSync('python3', ['-I', '-c', `${prelude}\n_cw_fp = '사용자 값'\nh = 7\nwalk = 'mine'\nbefore = dict((k, v) for k, v in globals().items() if not k.startswith('__'))\n${R.TD_FP_CODE}\nafter = dict((k, v) for k, v in globals().items() if not k.startswith('__') and k != 'before')\nprint(json.dumps({'same': before == after, 'v': _cw_fp}, ensure_ascii=False))`, JSON.stringify(base)], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(keep.trim().split('\n').at(-1)), { same: true, v: '사용자 값' });
});

test('제품 길: 사람이 Max에서 직접 고친 뒤 → Code Mode 다음 쓰기 = stale 거절(보내지 않음) · 자리만 옮긴 것은 안 부딪힘', async (t) => {
  const w = world();
  const exec = await rig(t, w);
  // 한 run: 자리만 바뀜(가짜 허브는 읽을 때마다 patching_rect가 바뀜) = 구조가 아니라 쓰기 통과 → 사람이 Max에 물체 하나 더함 → 다음 쓰기 거절 · 보내지 않음
  w.pending.push(() => w.max.set('human_new', 'gain~'));
  const st = await exec(`const a = await tools.call('max.object.add', { varname: 'cwai_a', obj_type: 'cycle~', args: [220], position: [10, 10] });
    const b = await tools.call('max.object.set_number', { varname: 'cwai_a', value: 3 });
    await tools.call('max.signal.check', {});
    const c = await tools.call('max.object.add', { varname: 'cwai_c', obj_type: 'cycle~', position: [10, 90] });
    return [a.status, b.status, [...(a.warnings || []), ...(b.warnings || [])].join('|'), c.status, c.error && c.error.code, c.error && c.error.detail];`);
  const v = st.worker && st.worker.value;
  assert.ok(v, JSON.stringify(st).slice(0, 1500));
  assert.deepEqual(v.slice(0, 2), ['ok', 'ok']);
  assert.doesNotMatch(v[2], /revision-unknown/, '지문이 있으니 "모름" 경고 없음');
  assert.equal(v[4], 'stale-revision', JSON.stringify(v)); assert.match(v[5], /덮지 않음/);
  assert.equal(w.counts.add, 1, 'stale 쓰기는 Max에 안 감');
  assert.ok(w.counts.maxRead >= 3, '쓰기 앞뒤로 허브 읽기 지문');
  assert.ok(!w.max.has('cwai_c') && w.max.has('human_new'), '사람 것 그대로');
});

test('제품 길: 사람이 TD에서 직접 고친 뒤 → Code Mode 다음 td 쓰기 = stale 거절', async (t) => {
  const w = world();
  const exec = await rig(t, w);
  w.pending.push(() => w.td.add('/project1/human_noise'));
  const builds = w.counts.build;
  const st = await exec(`const a = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    await tools.call('max.signal.check', {});
    const b = await tools.call('td.network.build', { nodes: [{ type: 'levelTOP', name: 'n2' }] });
    return [a.status, b.status, b.error && b.error.code];`);
  assert.ok(st.worker, JSON.stringify(st).slice(0, 1500));
  assert.deepEqual(st.worker.value, ['ok', 'rejected', 'stale-revision'], JSON.stringify(st).slice(0, 1500));
  assert.equal(w.counts.build, builds + 1); assert.ok(!w.td.has('/cw_ai/n2') && w.td.has('/project1/human_noise'));
  assert.ok(w.counts.tdFp >= 2);
});

test('사용자 결정 11-26 14:4x "모르면 쓰지 않음": TD 지문을 못 읽으면 그 TD 쓰기는 거절(이유 보임 · TD에 안 감) · 읽기·Max 쓰기·사람 정리 길은 그대로', async (t) => {
  const w = world();
  const orig = w.hub;
  w.hub = async (b) => (b.server === 'td' && b.tool === 'execute_code' && b.args.code === R.TD_FP_CODE ? { ok: true, text: '{"cw_fp": null, "ops": 3, "why": "partial read: pars at /project1/x (RuntimeError)"}' } : orig(b));
  const exec = await rig(t, w);
  const builds = w.counts.build;
  const r = await exec(`const a = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 'n1' }] });
    const s = await tools.call('max.signal.check', {});
    const m = await tools.call('max.object.add', { varname: 'cwai_ok', obj_type: 'cycle~', position: [0, 0] });
    return [a.status, a.error && a.error.code, a.error && a.error.detail, s.status, m.status];`);
  const v = r.worker && r.worker.value;
  assert.ok(v, JSON.stringify(r).slice(0, 1200));
  assert.equal(v[0], 'rejected'); assert.equal(v[1], 'revision-unknown');
  assert.match(v[2], /쓰지 않음/); assert.match(v[2], /partial read: pars/, '왜 못 읽었는지 보임');
  assert.equal(w.counts.build, builds, 'TD에 안 감');
  assert.equal(v[3], 'ok', '읽기는 그대로'); assert.equal(v[4], 'ok', 'Max는 지문을 읽으니 그대로 씀');
});

test('사용자 결정 (c): 정상 지문으로 후보 생성 → 지문을 못 읽게 됨 → cm_rollback·사람 정리가 실제로 되고(물체 지워짐) lock이 풀림 · Max 모름 = Max 쓰기 거절 · 같은 Max 읽기는 됨', async (t) => {
  const w = world();
  const orig = w.hub; let broken = false;
  w.hub = async (b) => (broken && b.server === 'max' && b.tool === 'get_objects_in_patch' ? { ok: true, text: '{"error":"patch unavailable"}' } : orig(b));
  const { createAiMcp: mk } = require('./ai-mcp.cjs');
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  const ai = mk({ hub: w.hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['max'] });
  t.after(() => p.finish());
  const run = ai._run();
  const ex = async (code) => JSON.parse((await ai._call(run, run.servers, 'cm_execute', { code })).text);
  const a = await ex("const r = await tools.call('max.object.add', { varname: 'cwai_c1', obj_type: 'cycle~', position: [0, 0] }); return r.status;");
  assert.equal(a.state, 'preview', JSON.stringify(a).slice(0, 800)); assert.ok(w.max.has('cwai_c1'));
  broken = true; // 이제 Max 구조를 못 읽음
  const rb = await ai._call(run, run.servers, 'cm_rollback', { runId: a.runId });
  assert.equal(rb.isError, false, rb.text);
  assert.ok(!w.max.has('cwai_c1'), 'AI 정리 길: 후보 물체가 실제로 지워짐');
  // 다른 후보를 정상 지문으로 → 지문 실패 → 사람 정리 길
  broken = false;
  const b2 = await ex("const r = await tools.call('max.object.add', { varname: 'cwai_c2', obj_type: 'cycle~', position: [0, 0] }); return r.status;");
  assert.equal(b2.state, 'preview', JSON.stringify(b2).slice(0, 800));
  broken = true;
  const h = await ai.codeModeWrite.rollback(b2.runId);
  assert.notEqual(h && h.status, 'rejected', JSON.stringify(h)); assert.ok(!w.max.has('cwai_c2'), '사람 정리 길: 실제로 지워짐');
  // lock이 풀렸는지: 새 run이 기다리지 않고 시작 · 지문 모름이라 Max 쓰기는 거절(이유) · 같은 Max 읽기는 됨
  const t0 = Date.now();
  const c = await ex("const r = await tools.call('max.object.add', { varname: 'cwai_c3', obj_type: 'cycle~', position: [0, 0] }); const s = await tools.call('max.signal.check', {}); return [r.status, r.error && r.error.code, r.error && r.error.detail, s.status];");
  assert.ok(Date.now() - t0 < 9000, 'lock 기다림 한도(10 s)보다 짧음 = 풀림(부하 여유 — 오류 종류가 locked가 아닌 것이 진짜 근거)');
  const v = c.worker && c.worker.value; assert.ok(v, JSON.stringify(c).slice(0, 800));
  assert.deepEqual(v.slice(0, 2), ['rejected', 'revision-unknown']); assert.match(v[2], /쓰지 않음 · 이유: Max가 오류를 답함: patch unavailable/); assert.equal(v[3], 'ok');
  assert.ok(!w.max.has('cwai_c3'));
});

test('why는 그 읽기 결과와 한 묶음(maxRead/tdRead — 동시 읽기끼리 섞이지 않음)', async () => {
  let n = 0;
  const hub = async (b) => { const k = ++n; await new Promise((r) => setTimeout(r, k === 1 ? 30 : 1)); return b.server === 'max' ? { ok: true, text: k === 1 ? '{"error":"A"}' : '{"error":"B"}' } : { ok: false }; };
  const rev = R.extRevision(hub);
  const [x, y] = await Promise.all([rev.detailed('max'), rev.detailed('max')]);
  assert.equal(x.fp, null); assert.equal(y.fp, null);
  assert.match(x.why, /A/); assert.match(y.why, /B/);
});

test('검토4 P1 제품 길: Max 답의 연결 항목이 깨지면(lines:[{}]) Max 쓰기는 거절되고 Max에 안 감', async (t) => {
  const w = world();
  const orig = w.hub;
  w.hub = async (b) => (b.server === 'max' && b.tool === 'get_objects_in_patch' ? { ok: true, text: JSON.stringify({ boxes: [...w.max].map(([v, text]) => ({ box: { varname: v, text } })), lines: [{}] }) } : orig(b));
  const exec = await rig(t, w);
  const r = await exec("const a = await tools.call('max.object.add', { varname: 'cwai_p', obj_type: 'cycle~', position: [0, 0] }); return [a.status, a.error && a.error.code, a.error && a.error.detail];");
  const v = r.worker && r.worker.value; assert.ok(v, JSON.stringify(r).slice(0, 800));
  assert.deepEqual(v.slice(0, 2), ['rejected', 'revision-unknown']); assert.match(v[2], /연결/);
  assert.equal(w.counts.add, 0, 'Max에 안 감'); assert.ok(!w.max.has('cwai_p'));
});

test('TD 대응(검토4): TD 지문을 못 읽어도 같은 TD 읽기는 됨 · 정상 지문으로 만든 TD 후보는 지문 실패 뒤에도 cm_rollback·사람 정리로 실제로 지워짐', async (t) => {
  const w = world();
  const orig = w.hub; let broken = false;
  w.hub = async (b) => (broken && b.server === 'td' && b.tool === 'execute_code' && b.args.code === R.TD_FP_CODE ? { ok: true, text: '{"cw_fp": null, "ops": 1, "why": "partial read: pars at /x (RuntimeError)"}' } : orig(b));
  const { createAiMcp: mk } = require('./ai-mcp.cjs');
  const ai = mk({ hub: w.hub, ensure: async () => ({ ok: true }), work: null, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['td'] });
  t.after(() => p.finish());
  const run = ai._run();
  const ex = async (code) => JSON.parse((await ai._call(run, run.servers, 'cm_execute', { code })).text);
  const a = await ex("const r = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 't1' }] }); return r.status;");
  assert.equal(a.state, 'preview', JSON.stringify(a).slice(0, 800)); assert.ok(w.td.has('/cw_ai/t1'));
  broken = true;
  const rb = await ai._call(run, run.servers, 'cm_rollback', { runId: a.runId });
  assert.equal(rb.isError, false, rb.text); assert.ok(!w.td.has('/cw_ai/t1'), 'AI 정리 길: TD 후보 실제로 지워짐');
  broken = false;
  const b2 = await ex("const r = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 't2' }] }); return r.status;");
  assert.equal(b2.state, 'preview'); broken = true;
  const h = await ai.codeModeWrite.rollback(b2.runId);
  assert.notEqual(h && h.status, 'rejected', JSON.stringify(h)); assert.ok(!w.td.has('/cw_ai/t2'), '사람 정리 길: 실제로 지워짐');
  const c = await ex("const r = await tools.call('td.network.build', { nodes: [{ type: 'noiseTOP', name: 't3' }] }); const q = await tools.call('td.mcp.get_td_info', {}); return [r.status, r.error && r.error.code, r.error && r.error.detail, q.status];");
  const v = c.worker && c.worker.value; assert.ok(v, JSON.stringify(c).slice(0, 800));
  assert.deepEqual(v.slice(0, 2), ['rejected', 'revision-unknown']); assert.match(v[2], /partial read: pars/); assert.equal(v[3], 'ok', '같은 TD 읽기는 됨');
  assert.ok(!w.td.has('/cw_ai/t3'));
});

