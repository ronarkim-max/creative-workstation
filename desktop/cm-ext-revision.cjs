'use strict';
/**
 * FX-04(SURVEY_B_G D4 · CM-05 남은 것 · 사용자 11-26 13:3x "모두 코드로"): TD·Max **구조 지문** — Code Mode 쓰기 전 "사람이 그새 TD/Max에서 직접 고쳤나"를 봄.
 * 예전: cm-run-tx revisionOf가 td·max에 ''(모름)을 줘서 broker가 경고(warn)만 하고 덮어 썼다(사람 편집 보호 구멍).
 * 지금: 허브 읽기(앱이 이미 쓰는 도구 그대로 — 새 권한 없음)로 지문을 만들어 broker의 같은 revision 검사(stale-revision 거절)에 넣는다.
 *  - max: get_objects_in_patch 답 → 물체(varname|id · 글|maxclass · 입출구 수) + 연결(보낸 물체·출구·받는 물체·입구)을 정렬해 sha256(구조를 못 읽은 답 = 모름 · maxRead).
 *         자리(patching_rect)·숫자 상자 값은 넣지 않음(구조 지문 — 옮기기·값 돌리기는 사람 편집이어도 쓰기와 안 부딪힘으로 봄 · ASSUMPTION FX04-MAX-SCOPE).
 *  - td:  execute_code로 앱이 쓴 읽기 전용 파이썬(아래 TD_FP_CODE) → 프로젝트(/sys·/ui·/local·/perform 밖) 모든 연산자의 경로·종류·입력 연결·
 *         기본값이 아닌 파라미터(상수 = 값, 식 = 식 글, 그 밖 = 모드 이름만 — 매 프레임 바뀌는 값은 안 넣음)·DAT 글을 TD 안에서 sha256 → {"cw_fp": …}.
 *         연산자 LIMIT개를 넘거나 필수 칸(OPType·family·inputs · COMP children)이 없거나 어느 칸이든(pars()·파라미터 하나·DAT 글) 읽다 오류가 나면 지문 없음(= 모름 · why) → 사용자 결정 11-26 14:4x '모르면 쓰지 않음'(cm-run-tx가 td·max 쓰기를 거절). exec + 새 이름 공간이라 사용자 전역을 건드리지 않음.
 * 못 읽으면 null(모름). 지문 앞글자: 'm:'(max 구조) · 'mr:'(max 답 글 전체) · 't:'(td).
 * 등급 경계: 진짜 TD·Max가 이 VM에 없음 — 가짜 허브 + 이 함수 단위 시험. TD 파이썬 API(.children·.inputs·.pars()·isDefault·mode·expr·text)는
 *   td-python-api 스킬 규칙대로 모두 getattr/try로 감쌌고 PC에서 살아 있는 TD로 확인할 목록에 올림(CODE_MODE_CM05 문서 8절).
 */
const crypto = require('node:crypto');
const sha = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 24);

/**
 * Max get_objects_in_patch 답 글 → {fp, why}. 검토3 P1(사용자 결정 '모르면 쓰지 않음'): 구조를 실제로 읽은 답만 지문으로 —
 * JSON 객체 · error 칸 없음 · boxes 배열 · lines 배열 · 상자마다 box(또는 그 자체)가 객체이고 maxclass나 text가 글이며 varname·id 중 하나가 비지 않은 글 ·
 * 연결마다 출발·도착 식별자(글)와 포트(0 이상 정수) — {patchline:{source:[id,n], destination:[id,n]}} 또는 {src, outlet, dst, inlet}. ASSUMPTION FX04-MAX-ID: 실 Max가 사람이 만든 상자에도 varname이나 id를 준다(PC 기록의 상자는 모두 varname) — 아니면 Max 쓰기가 늘 거절됨(PC 확인).
 * 실 Max 답 꼴(PC 벤치 기록 2026-11-25-pc-real-3 maxRaw): {boxes:[{box:{maxclass, varname, patching_rect}}], lines:[{patchline:{source:[id,n], destination:[id,n]}}]}.
 * 그 밖(오류 글·JSON 아님·칸 없음)은 fp null + why(답 글 전체 지문을 '안다'로 쓰지 않음).
 * 한계: 실 답에는 상자 글(인자)이 없어 'cycle~ 220 → 330' 같은 인자 바꿈은 지문에 안 잡힘(maxclass·varname·연결만) — PC 확인 목록.
 */
function maxRead(text) {
  if (typeof text !== 'string' || !text) return { fp: null, why: 'Max 답이 비었어요' };
  let r; try { r = JSON.parse(text); } catch { return { fp: null, why: `Max 답이 JSON이 아니에요(${text.slice(0, 80)})` }; }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { fp: null, why: 'Max 답이 객체가 아니에요' };
  if (r.error !== undefined) return { fp: null, why: `Max가 오류를 답함: ${String(r.error).slice(0, 120)}` };
  if (!Array.isArray(r.boxes) || !Array.isArray(r.lines)) return { fp: null, why: 'Max 답에 boxes·lines 목록이 없어요(구조를 못 읽음)' };
  const boxes = r.boxes.map((b) => (b && typeof b === 'object' && b.box && typeof b.box === 'object' ? b.box : b));
  if (boxes.some((b) => !b || typeof b !== 'object' || (typeof b.maxclass !== 'string' && typeof b.text !== 'string'))) return { fp: null, why: 'Max 답의 상자 모양이 달라요(maxclass·text 없음)' };
  // 검토4 P1: 상자 식별자(varname 또는 id — 글, 비지 않음)와 연결 항목(출발·도착 식별자 글 + 포트 0 이상 정수)까지 — 하나라도 못 읽으면 모름
  const ident = (v) => typeof v === 'string' && v.length > 0;
  if (boxes.some((b) => !ident(b.varname) && !ident(b.id))) return { fp: null, why: 'Max 답에 식별자(varname·id) 없는 상자가 있어요(구조를 다 못 읽음)' };
  const port = (n) => Number.isInteger(n) && n >= 0;
  const lines = [];
  for (const raw of r.lines) {
    const l = raw && typeof raw === 'object' && raw.patchline && typeof raw.patchline === 'object' ? raw.patchline : raw;
    let e = null;
    if (l && typeof l === 'object' && Array.isArray(l.source) && Array.isArray(l.destination) && l.source.length === 2 && l.destination.length === 2) e = [l.source[0], l.source[1], l.destination[0], l.destination[1]];
    else if (l && typeof l === 'object' && l.src !== undefined && l.dst !== undefined) e = [l.src, l.outlet, l.dst, l.inlet];
    if (!e || !ident(e[0]) || !port(e[1]) || !ident(e[2]) || !port(e[3])) return { fp: null, why: `Max 답의 연결 항목을 못 읽었어요(${JSON.stringify(raw).slice(0, 80)}) — 연결 구조를 모름` };
    lines.push(e);
  }
  const objs = boxes.map((b) => [String(b.varname ?? ''), String(b.id ?? ''), String(b.text ?? b.maxclass), b.numinlets ?? null, b.numoutlets ?? null]);
  const key = (o) => o[0] || o[1];
  const norm = { o: objs.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)), l: lines.map((x) => JSON.stringify(x)).sort() };
  return { fp: `m:${sha(JSON.stringify(norm))}`, why: null };
}
/** 지문만(모르면 null) */
const maxFingerprint = (text) => maxRead(text).fp;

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

/**
 * hub(cm-ext-undo와 같은 허브 함수) → 앱 하나의 지금 지문. 검토3: 지문과 이유를 **한 결과**로(detailed) — 공유 상태 없음(동시 읽기끼리 섞이지 않음).
 * revision(app) = 지문만(모르면 null) · detailed(app) = {fp, why}
 */
function extRevision(hub) {
  async function detailed(app) {
    if (typeof hub !== 'function') return { fp: null, why: '허브 없음' };
    try {
      if (app === 'max') {
        const r = await hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
        if (!r || !r.ok || r.isError) return { fp: null, why: `Max 허브 읽기 실패(${String((r && (r.error || r.text)) || '답 없음').slice(0, 120)})` };
        return maxRead(String(r.text || ''));
      }
      if (app === 'td') {
        const r = await hub({ server: 'td', tool: 'execute_code', args: { code: TD_FP_CODE }, timeout: 30 }, 60000);
        if (!r || !r.ok || r.isError) return { fp: null, why: `TD 허브 읽기 실패(${String((r && (r.error || r.text)) || '답 없음').slice(0, 120)})` };
        const fp = tdFingerprintFrom(r.text);
        return fp ? { fp, why: null } : { fp: null, why: tdWhyFrom(r.text) || 'TD 답에 지문이 없음' };
      }
    } catch (e) { return { fp: null, why: `읽기 예외: ${String((e && e.message) || e).slice(0, 120)}` }; }
    return { fp: null, why: `지문을 만들지 않는 앱: ${app}` };
  }
  const f = async (app) => (await detailed(app)).fp;
  f.detailed = detailed;
  return f;
}
/** TD 답의 why(지문이 없을 때) */
function tdWhyFrom(text) {
  const all = [...String(text || '').matchAll(/\{"cw_fp":\s*null[^{}]*\}/g)];
  if (!all.length) return null;
  try { return JSON.parse(all[all.length - 1][0]).why || null; } catch { return null; }
}

module.exports = { maxFingerprint, maxRead, tdFingerprintFrom, tdWhyFrom, extRevision, TD_FP_CODE, TD_FP_BODY, TD_LIMIT };
