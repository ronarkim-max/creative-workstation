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
 *         연산자 LIMIT개를 넘거나 **어느 칸이든**(inputs·pars()·파라미터 하나·DAT 글) 읽다 오류가 나면 지문 없음(= 모름 → broker warn, 지어내지 않음 · why에 무엇을 못 읽었는지). 실행 전역에 아무것도 남기지 않음(함수 _cw_fp 안에서 돌고 지움).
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
const TD_FP_CODE = `def _cw_fp():
    import json, hashlib
    SKIP = ('/sys', '/ui', '/local', '/perform')
    LIMIT = ${TD_LIMIT}
    st = {'h': hashlib.sha256(), 'n': 0, 'why': None}
    def skip(p):
        return any(p == s or p.startswith(s + '/') for s in SKIP)
    def bad(what, c, e):
        # 검토 FX-04②: 필요한 칸을 못 읽으면 지문 없음(모름) — 예외 이름을 해시에 넣으면 사람 편집 전후가 같은 지문이 될 수 있음
        st['why'] = 'partial read: %s at %s (%s)' % (what, getattr(c, 'path', '?'), type(e).__name__)
    def walk(o):
        for c in sorted(getattr(o, 'children', []) or [], key=lambda x: x.path):
            if st['why'] is not None:
                return
            if skip(c.path):
                continue
            st['n'] += 1
            if st['n'] > LIMIT:
                st['why'] = 'too many operators (> %d)' % LIMIT
                return
            row = [c.path, str(getattr(c, 'OPType', getattr(c, 'type', '')))]
            try:
                row.append([getattr(i, 'path', '') for i in (getattr(c, 'inputs', []) or [])])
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
            if str(getattr(c, 'family', '')) == 'DAT':
                try:
                    row.append(hashlib.sha256(str(c.text).encode('utf-8')).hexdigest())
                except Exception as e:
                    return bad('text', c, e)
            st['h'].update(json.dumps(row, ensure_ascii=False).encode('utf-8'))
            st['h'].update(b'\\n')
            walk(c)
    try:
        walk(op('/'))
    except Exception as e:
        st['why'] = 'read failed: ' + type(e).__name__ + ': ' + str(e)[:120]
    w = st['why']
    print(json.dumps({'cw_fp': None if w else st['h'].hexdigest()[:24], 'ops': st['n'], **({'why': w} if w else {})}))
_cw_fp()
del _cw_fp
`;

/** TD execute_code 답 글 → 지문(못 하면 null) */
function tdFingerprintFrom(text) {
  const all = [...String(text || '').matchAll(/\{"cw_fp":\s*(?:"([0-9a-f]{6,64})"|null)[^{}]*\}/g)];
  const m = all.length ? all[all.length - 1] : null;
  return m && m[1] ? `t:${m[1]}` : null;
}

/** hub(cm-ext-undo와 같은 허브 함수) → 앱 하나의 지금 지문 · 못 읽으면 null */
function extRevision(hub) {
  return async (app) => {
    if (typeof hub !== 'function') return null;
    try {
      if (app === 'max') {
        const r = await hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
        return r && r.ok && !r.isError ? maxFingerprint(String(r.text || '')) : null;
      }
      if (app === 'td') {
        const r = await hub({ server: 'td', tool: 'execute_code', args: { code: TD_FP_CODE }, timeout: 30 }, 60000);
        return r && r.ok && !r.isError ? tdFingerprintFrom(r.text) : null;
      }
    } catch { return null; }
    return null;
  };
}

module.exports = { maxFingerprint, tdFingerprintFrom, extRevision, TD_FP_CODE, TD_LIMIT };
