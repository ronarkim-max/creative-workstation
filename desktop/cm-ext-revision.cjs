'use strict';
/**
 * FX-04(SURVEY_B_G D4 · CM-05 남은 것 · 사용자 11-26 13:3x "모두 코드로"): TD·Max **구조 지문** — Code Mode 쓰기 전 "사람이 그새 TD/Max에서 직접 고쳤나"를 봄.
 * 예전: cm-run-tx revisionOf가 td·max에 ''(모름)을 줘서 broker가 경고(warn)만 하고 덮어 썼다(사람 편집 보호 구멍).
 * 지금: 허브 읽기(앱이 이미 쓰는 도구 그대로 — 새 권한 없음)로 지문을 만들어 broker의 같은 revision 검사(stale-revision 거절)에 넣는다.
 *  - max: get_objects_in_patch 답 → 물체(varname|id · 글|maxclass · 입출구 수) + 연결(보낸 물체·출구·받는 물체·입구)을 정렬해 sha256.
 *         자리(patching_rect)·숫자 상자 값은 넣지 않음(구조 지문 — 옮기기·값 돌리기는 사람 편집이어도 쓰기와 안 부딪힘으로 봄 · ASSUMPTION FX04-MAX-SCOPE).
 *         답이 JSON이 아니면 답 글 전체 지문(더 예민 — 덮지 않는 쪽).
 *  - td:  execute_code로 앱이 쓴 읽기 전용 파이썬(아래 TD_FP_CODE) → 프로젝트(/sys·/ui·/local·/perform 밖) 모든 연산자의 경로·종류·입력 연결·
 *         기본값이 아닌 파라미터(상수 = 값, 식 = 식 글, 그 밖 = 모드 이름만 — 매 프레임 바뀌는 값은 안 넣음)·DAT 글을 TD 안에서 sha256 → {"cw_fp": …}.
 *         연산자 LIMIT개를 넘거나 필수 칸(OPType·family·inputs · COMP children)이 없거나 어느 칸이든(pars()·파라미터 하나·DAT 글) 읽다 오류가 나면 지문 없음(= 모름 · why) → 사용자 결정 11-26 14:4x '모르면 쓰지 않음'(cm-run-tx가 td·max 쓰기를 거절). exec + 새 이름 공간이라 사용자 전역을 건드리지 않음.
 * 못 읽으면 null(모름). 지문 앞글자: 'm:'(max 구조) · 'mr:'(max 답 글 전체) · 't:'(td).
 * 등급 경계: 진짜 TD·Max가 이 VM에 없음 — 가짜 허브 + 이 함수 단위 시험. TD 파이썬 API(.children·.inputs·.pars()·isDefault·mode·expr·text)는
 *   td-python-api 스킬 규칙대로 모두 getattr/try로 감쌌고 PC에서 살아 있는 TD로 확인할 목록에 올림(CODE_MODE_CM05 문서 8절).
 */
const crypto = require('node:crypto');
const sha = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 24);

/** Max get_objects_in_patch 답 글 → 구조 지문(못 하면 null) */
function maxFingerprint(text) {
  if (typeof text !== 'string' || !text) return null;
  let r; try { r = JSON.parse(text); } catch { return `mr:${sha(text)}`; }
  const boxes = (r && (r.boxes || r.objects)) || null;
  if (!Array.isArray(boxes)) return `mr:${sha(text)}`;
  const objs = boxes.map((b) => (b && b.box) || b || {}).map((b) => [String(b.varname ?? ''), String(b.id ?? ''), String(b.text ?? b.maxclass ?? ''), b.numinlets ?? null, b.numoutlets ?? null]);
  const key = (o) => o[0] || o[1];
  const lines = (Array.isArray(r.lines) ? r.lines : []).map((l) => (l && l.patchline) || l || {})
    .map((l) => [String(l.src ?? (l.source && l.source[0]) ?? ''), l.outlet ?? (l.source && l.source[1]) ?? 0, String(l.dst ?? (l.destination && l.destination[0]) ?? ''), l.inlet ?? (l.destination && l.destination[1]) ?? 0]);
  const norm = { o: objs.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)), l: lines.map((x) => JSON.stringify(x)).sort() };
  return `m:${sha(JSON.stringify(norm))}`;
}

const TD_LIMIT = 20000;
/** TD 안에서 도는 읽기 전용 지문 글(바꾸는 것 없음) — 마지막 줄에 {"cw_fp": "<hex>"|null, "ops": n, "why"?: …} */
/**
 * 검토 2차 ⑤⑥: 지문 몸통(파이썬 글). 필수 칸(OPType·family·inputs · COMP의 children)은 **직접** 읽음 — 없거나 예외면 지문 없음(모름 · why).
 * TD에 보내는 글(TD_FP_CODE)은 이 몸통을 **새 이름 공간**에서 exec — 사용자 전역(같은 이름 포함)을 만들지도 덮지도 지우지도 않음.
 */
const TD_FP_BODY = `import json, hashlib
SKIP = ('/sys', '/ui', '/local', '/perform')
LIMIT = ${TD_LIMIT}
st = {'h': hashlib.sha256(), 'n': 0, 'why': None}
def skip(p):
    return any(p == s or p.startswith(s + '/') for s in SKIP)
def bad(what, c, e):
    st['why'] = 'partial read: %s at %s (%s)' % (what, getattr(c, 'path', '?'), type(e).__name__)
def kids(o):
    try:
        if str(o.family) != 'COMP':
            return []
        return sorted(list(o.children), key=lambda x: x.path)
    except Exception as e:
        bad('children', o, e)
        return []
def walk(o):
    for c in kids(o):
        if st['why'] is not None:
            return
        if skip(c.path):
            continue
        st['n'] += 1
        if st['n'] > LIMIT:
            st['why'] = 'too many operators (> %d)' % LIMIT
            return
        try:
            fam = str(c.family)
            row = [c.path, str(c.OPType)]
        except Exception as e:
            return bad('family/OPType', c, e)
        try:
            row.append([i.path for i in list(c.inputs)])
        except Exception as e:
            return bad('inputs', c, e)
        ps = []
        try:
            pars = list(c.pars())
        except Exception as e:
            return bad('pars', c, e)
        for p in pars:
            try:
                if p.isDefault:
                    continue
                m = str(p.mode)
                if m.endswith('CONSTANT'):
                    ps.append([p.name, 'c', str(p.val)])
                elif m.endswith('EXPRESSION'):
                    ps.append([p.name, 'e', str(p.expr)])
                else:
                    ps.append([p.name, m])
            except Exception as e:
                return bad('par ' + str(getattr(p, 'name', '?')), c, e)
        row.append(ps)
        if fam == 'DAT':
            try:
                row.append(hashlib.sha256(str(c.text).encode('utf-8')).hexdigest())
            except Exception as e:
                return bad('text', c, e)
        st['h'].update(json.dumps(row, ensure_ascii=False).encode('utf-8'))
        st['h'].update(b'\\n')
        walk(c)
try:
    r = op('/')
    if r is None:
        raise LookupError('no root')
    kids(r)
    if st['why'] is None:
        walk(r)
except Exception as e:
    st['why'] = 'read failed: ' + type(e).__name__ + ': ' + str(e)[:120]
w = st['why']
print(json.dumps({'cw_fp': None if w else st['h'].hexdigest()[:24], 'ops': st['n'], **({'why': w} if w else {})}))
`;
/** TD에 보내는 한 줄 — 이름을 하나도 묶지 않음(exec + 새 dict) */
const TD_FP_CODE = `exec(${JSON.stringify(TD_FP_BODY)}, {'op': op, '__builtins__': __builtins__})\n`;

/** TD execute_code 답 글 → 지문(못 하면 null) */
function tdFingerprintFrom(text) {
  const all = [...String(text || '').matchAll(/\{"cw_fp":\s*(?:"([0-9a-f]{6,64})"|null)[^{}]*\}/g)];
  const m = all.length ? all[all.length - 1] : null;
  return m && m[1] ? `t:${m[1]}` : null;
}

/** hub(cm-ext-undo와 같은 허브 함수) → 앱 하나의 지금 지문 · 못 읽으면 null */
function extRevision(hub) {
  const why = {}; // 마지막으로 왜 못 읽었나(앱마다) — 거절 글에 보임(사용자 결정 11-26 14:4x)
  const f = async (app) => {
    if (typeof hub !== 'function') { why[app] = '허브 없음'; return null; }
    delete why[app];
    try {
      if (app === 'max') {
        const r = await hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
        const fp = r && r.ok && !r.isError ? maxFingerprint(String(r.text || '')) : null;
        if (!fp) why.max = `Max 허브 읽기 실패(${String((r && (r.error || r.text)) || '답 없음').slice(0, 120)})`;
        return fp;
      }
      if (app === 'td') {
        const r = await hub({ server: 'td', tool: 'execute_code', args: { code: TD_FP_CODE }, timeout: 30 }, 60000);
        const fp = r && r.ok && !r.isError ? tdFingerprintFrom(r.text) : null;
        if (!fp) why.td = r && r.ok && !r.isError ? (tdWhyFrom(r.text) || 'TD 답에 지문이 없음') : `TD 허브 읽기 실패(${String((r && (r.error || r.text)) || '답 없음').slice(0, 120)})`;
        return fp;
      }
    } catch (e) { why[app] = `읽기 예외: ${String((e && e.message) || e).slice(0, 120)}`; return null; }
    return null;
  };
  f.why = (app) => why[app] || null;
  return f;
}
/** TD 답의 why(지문이 없을 때) */
function tdWhyFrom(text) {
  const all = [...String(text || '').matchAll(/\{"cw_fp":\s*null[^{}]*\}/g)];
  if (!all.length) return null;
  try { return JSON.parse(all[all.length - 1][0]).why || null; } catch { return null; }
}

module.exports = { maxFingerprint, tdFingerprintFrom, tdWhyFrom, extRevision, TD_FP_CODE, TD_FP_BODY, TD_LIMIT };
