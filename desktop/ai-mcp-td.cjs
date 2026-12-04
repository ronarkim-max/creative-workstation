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
print(json.dumps({'made': made}))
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
print(json.dumps({'removed': n}))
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
