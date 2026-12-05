'use strict';
/** ai-mcp.cjs에서 나눔(파일 크기 상한 — 책임별): td_build 목록 검사 → TD 틀 코드 · 되돌림 코드. 동작은 그대로. */
const { TD_SEQ_ENSURE_PY } = require('./td-seq-link.cjs'); // SEQ-LINK-01
const TD_TYPE = /^[a-z][A-Za-z0-9]{1,40}(TOP|CHOP|SOP|DAT|COMP|MAT|POP)$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const PAR = /^[a-z][a-z0-9]{0,30}$/;
/** td_build 목록 검사 → 틀 코드(앱이 검토한 것). 안 되면 { error } */
function tdBuildCode(spec) {
  if (!spec || typeof spec !== 'object' || !Array.isArray(spec.nodes) || !spec.nodes.length || spec.nodes.length > 40) return { error: 'nodes(1~40개) 목록이 필요해요' };
  const names = new Set();
  for (const n of spec.nodes) {
    if (!n || typeof n.type !== 'string' || !TD_TYPE.test(n.type)) return { error: `type은 TD 연산자 이름(예: noiseTOP·lfoCHOP): ${n && n.type}` };
    if (typeof n.name !== 'string' || !NAME.test(n.name) || names.has(n.name)) return { error: `name(영문·숫자·_, 겹치지 않게): ${n && n.name}` };
    names.add(n.name);
    for (const [k, v] of Object.entries(n.params ?? {})) {
      if (!PAR.test(k)) return { error: `파라미터 이름: ${k}` };
      if (!(typeof v === 'number' && Number.isFinite(v)) && typeof v !== 'boolean' && !(typeof v === 'string' && v.length <= 200 && !/[\r\n]/.test(v))) return { error: `파라미터 값(숫자·참거짓·한 줄 글): ${k}` };
    }
  }
  const connect = spec.connect ?? [];
  if (!Array.isArray(connect) || connect.length > 80) return { error: 'connect는 80개까지' };
  for (const c of connect) {
    if (!c || !NAME.test(c.from ?? '') || !NAME.test(c.to ?? '') || !(c.input === undefined || (Number.isInteger(c.input) && c.input >= 0 && c.input < 16))) return { error: 'connect 항목은 {from, to, input?}' };
  }
  const clean = { nodes: spec.nodes.map((n) => ({ type: n.type, name: n.name, params: n.params ?? {} })), connect: connect.map((c) => ({ from: c.from, to: c.to, input: c.input ?? 0 })) };
  // TD-SHOW-01(PC 12-04: Claude가 /cw_ai에 TD 그림을 지었는데 앱 결과 화면(/cw_probe/out_picture)에 안 이어져 화면이 비었음):
  // 보일 TOP = spec.show(이 목록의 TOP 이름) 또는 이 목록에서 다른 노드로 나가지 않는 마지막 TOP. 그것을 /cw_probe의 Select TOP 'ai_in_live'로 out_picture에 잇는다
  // (처음 한 번 원래 입력을 out_picture에 저장 → 되돌리기 때 다시 잇기 · 사람이 만든 노드는 안 지움 · mcp-ai-build tdBuildCode의 ai_in_<표시>와 같은 길).
  if (spec.show !== undefined && (typeof spec.show !== 'string' || !names.has(spec.show) || !/TOP$/.test(spec.nodes.find((n) => n.name === spec.show).type))) return { error: 'show는 이 목록 안 TOP 이름' };
  const fromSet = new Set(clean.connect.map((c) => c.from));
  const tops = clean.nodes.filter((n) => /TOP$/.test(n.type));
  clean.show = spec.show ?? ([...tops].reverse().find((n) => !fromSet.has(n.name)) || {}).name ?? null;
  const literal = JSON.stringify(JSON.stringify(clean)); // JSON 문자열 = 그대로 Python 문자열 글자
  const code = `import json
spec = json.loads(${literal})
${TD_SEQ_ENSURE_PY}
root = op('/cw_ai')
if root is None:
    root = op('/').create(baseCOMP, 'cw_ai')
made = []
try:
    for n in spec['nodes']:
        if root.op(n['name']) is not None:
            raise Exception('already exists: ' + n['name'])
        t = globals().get(n['type'])
        if t is None:
            import td
            t = getattr(td, n['type'], None)
        if t is None:
            raise Exception('unknown operator type: ' + n['type'])
        o = root.create(t, n['name'])
        made.append(o.path)
        for k, v in n['params'].items():
            p = getattr(o.par, k, None)
            if p is None:
                raise Exception('no parameter %s on %s' % (k, n['name']))
            p.val = v
    for c in spec['connect']:
        a, b = root.op(c['from']), root.op(c['to'])
        if a is None or b is None:
            raise Exception('connect: no %s or %s in /cw_ai' % (c['from'], c['to']))
        b.inputConnectors[c['input']].connect(a)
except Exception:
    for p in reversed(made):
        o = op(p)
        if o is not None:
            o.destroy()
    raise
shown = ''
probe = op('/cw_probe')
out = probe.op('out_picture') if probe is not None else None
if spec.get('show') and out is not None:
    try:
        sel = probe.op('ai_in_live') or probe.create(selectTOP, 'ai_in_live')
        cur = out.inputs[0].path if out.inputs else ''
        if cur != sel.path:
            out.store('cw_ai_prev', cur)  # 처음이거나 사람이 그새 다시 이었으면 지금 것이 돌아갈 곳
        tgt = root.op(spec['show']).path
        out.store('cw_ai_shows', [p for p in out.fetch('cw_ai_shows', [], search=False) if op(p) is not None] + [tgt])
        sel.par.top = tgt
        out.inputConnectors[0].connect(sel)
        shown = tgt
    except Exception as e:
        shown = 'error: ' + str(e)[:120]  # 지은 노드는 남음(기록·되돌리기 됨) — 보이기만 실패
print(json.dumps({'made': made, 'shown': shown}))
`;
  return { code, paths: clean.nodes.map((n) => `/cw_ai/${n.name}`) };
}
function tdUndoCode(paths) {
  const literal = JSON.stringify(JSON.stringify(paths.filter((p) => /^\/cw_ai\/[A-Za-z][A-Za-z0-9_]{0,40}$/.test(p))));
  return `import json
n = 0
for p in json.loads(${literal}):
    o = op(p)
    if o is not None and o.parent() is not None and o.parent().path == '/cw_ai':
        o.destroy()
        n += 1
restored = ''
out, sel = op('/cw_probe/out_picture'), op('/cw_probe/ai_in_live')
if out is not None and sel is not None and sel.par.top.eval() is None:
    stack = [p for p in out.fetch('cw_ai_shows', [], search=False) if op(p) is not None]
    if stack:
        sel.par.top = stack[-1]  # 아직 남은 가장 최근에 보인 것으로
        out.store('cw_ai_shows', stack)
        restored = stack[-1]
    else:
        prev = out.fetch('cw_ai_prev', '', search=False)
        if out.inputs and out.inputs[0].path == sel.path:  # 사람이 그새 다시 이었으면 그대로 둠
            if prev and op(prev) is not None:
                out.inputConnectors[0].connect(op(prev))
                restored = prev
            else:
                out.inputConnectors[0].disconnect()
        for c in op('/').children:  # 앱 정해진 짓기(/cw_ai_<표시>)가 ai_in_live를 prev로 기억했으면 우리 prev로 바꿔 줌
            if c.name.startswith('cw_ai_') and c.fetch('prev', '', search=False) == sel.path:
                c.store('prev', prev)
        out.unstore('cw_ai_prev')
        out.unstore('cw_ai_shows')
        sel.destroy()
print(json.dumps({'removed': n, 'restored': restored}))
`;
}

/** CMO-CAPS: /cw_ai 안 그 경로들이 아직 있는가(읽기만 — 앱이 쓴 글) → print {left:[…]} */
function tdExistsCode(paths) {
  const literal = JSON.stringify(JSON.stringify(paths.filter((p) => /^\/cw_ai\/[A-Za-z][A-Za-z0-9_]{0,40}$/.test(p))));
  return `import json
print(json.dumps({'left': [p for p in json.loads(${literal}) if op(p) is not None]}))
`;
}

module.exports = { tdBuildCode, tdUndoCode, tdExistsCode };
