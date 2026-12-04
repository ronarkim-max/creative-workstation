'use strict';
/**
 * DESIGN-VERIFY-01(사용자 2026-12-04 19:34 "AI가 창작하는 과정에서 설계한 대로 구현이 안 되는 게 제일 중요한 거야. 이런 에러가 안 생기게"):
 * P78 PC: TD 담당 AI가 "저음은 붉게 · 고음은 파랗게"를 지었다고 답했지만 붉은·파란 연산자가 **보이는 사슬 밖**에 있어 결과 화면은 흑백이었다.
 * 답("built")만 믿고 '지었음'으로 띄운 것이 원인 — 사람이 보는 것(/cw_probe/out_picture)을 아무도 재지 않았다.
 *
 * 고침: 설계의 각 부분을 **측정할 수 있는 약속(check)** 으로 받고, 앱이 그 신호를 직접 0 → 1로 움직여 보이는 그림을 잰다.
 *  - check = { part, signal, measure, expect } — signal은 /cw_probe의 앱 신호(아래 SIGNALS), measure는 보이는 그림의 한 값(MEASURES), expect 'up'|'down'.
 *  - 재는 동안: 앱 신호 받기(receive_amount)를 잠시 끄고(라이브 값이 덮지 않게) 모든 신호를 0 → 그 신호만 1, 기다렸다(지연·부드럽게 CHOP이 따라오게) 그림 통계를 읽음.
 *  - 끝나면 **반드시** 원래 신호 값과 받기 상태로 되돌림(작품·사람 연산자는 안 건드림 — /cw_probe의 Constant CHOP 값과 받기 스위치만).
 *  - TD 연산자 이름·코드는 이 파일이 만든 고정 글만(AI 글은 JSON 데이터로만 들어감 — 임의 Python 금지 정책 그대로).
 */
const SIGNALS = Object.freeze(['seq_beat', 'seq_note', 'band_level', 'band_low', 'band_mid', 'band_high', 'sound', 'surface', 'swarm', 'wind', 'particles', 'fm', 'hesitate', 'amount', 'motion']);
/** red/green/blue = 그 색이 다른 색보다 얼마나 앞서나(흰색은 0 — 밝기만 오른 것을 '붉어짐'으로 치지 않음) · bright = 평균 밝기 · area = 보이는(밝기>0.15) 넓이 비율 · change = 위 값 중 가장 크게 바뀐 것 */
const MEASURES = Object.freeze(['red', 'green', 'blue', 'bright', 'area', 'change']);
const MIN_DELTA = 0.01;
const WAIT_MS = 800;

function checkProblem(c) {
  if (!c || typeof c !== 'object') return 'check는 {part, signal, measure, expect}';
  if (typeof c.part !== 'string' || !c.part.trim() || c.part.length > 160) return 'part: 요청의 그 부분 글(1~160자)';
  if (!SIGNALS.includes(c.signal)) return `signal: ${SIGNALS.join(' | ')}`;
  if (!MEASURES.includes(c.measure)) return `measure: ${MEASURES.join(' | ')}`;
  if (c.expect !== 'up' && c.expect !== 'down') return "expect: 'up' | 'down'";
  return null;
}
/** 믿지 않는 입력 → 깨끗한 check 목록(최대 8) 또는 { error } */
function readChecks(v) {
  if (!Array.isArray(v) || !v.length || v.length > 8) return { error: 'checks: 1~8개' };
  const out = [];
  for (const c of v) { const p = checkProblem(c); if (p) return { error: p }; out.push({ part: c.part.trim(), signal: c.signal, measure: c.measure, expect: c.expect }); }
  return { checks: out };
}

const NAMES_PY = JSON.stringify(SIGNALS);
/** 신호 값 놓기(처음 한 번 원래 값·받기 상태를 /cw_probe에 저장) */
function setCode(values) {
  const lit = JSON.stringify(JSON.stringify(values));
  return `import json
p = op('/cw_probe')
vals = json.loads(${lit})
names = ${NAMES_PY}
# PC P80: 받기 이름이 다를 수 있음 — /cw_probe 안의 OSC In DAT을 모두 잠시 끔(이름·켜짐을 저장)
rxs = [o for o in p.children if o.OPType == 'oscinDAT' and hasattr(o.par, 'active')]
if p.fetch('cw_meas_hold', None, search=False) is None:
    p.store('cw_meas_hold', {'rxs': {o.name: bool(o.par.active) for o in rxs}, 'v': {k: float(p.op(k).par.value0) for k in names if p.op(k) is not None and hasattr(p.op(k).par, 'value0')}})
for o in rxs:
    o.par.active = False
missing = []
for k in names:
    o = p.op(k)
    if o is not None and hasattr(o.par, 'value0'):
        o.par.value0 = float(vals.get(k, 0.0))
    else:
        missing.append(k)
print('CWM1' + json.dumps({'ok': True, 'missing': missing}))`;
}
/** 보이는 그림(out_picture) 통계 */
const READ_CODE = `import json
o = op('/cw_probe/out_picture')
a = o.numpyArray(delayed=False) if o is not None else None
if a is None or a.size == 0:
    print('CWM1' + json.dumps({'ok': False, 'why': 'out_picture를 못 읽음'}))
else:
    import numpy as np
    if a.ndim == 2:
        a = a[..., None]
    if a.shape[2] < 3:
        a = np.repeat(a[..., :1], 3, axis=2)
    sy = max(1, a.shape[0] // 90); sx = max(1, a.shape[1] // 160)
    a = a[::sy, ::sx, :3]
    r = a[..., 0]; g = a[..., 1]; b = a[..., 2]
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    def lead(x, y, z):
        d = x - ((y > z) * y + (y <= z) * z)
        return float((d * (d > 0)).mean())
    p = op('/cw_probe')
    sig = {k: float(p.op(k)[0].eval()) for k in ${NAMES_PY} if p is not None and p.op(k) is not None and p.op(k).numChans > 0}
    print('CWM1' + json.dumps({'ok': True, 'red': lead(r, g, b), 'green': lead(g, r, b), 'blue': lead(b, r, g), 'bright': float(lum.mean()), 'area': float((lum > 0.15).mean()), 'size': [int(o.width), int(o.height)], 'sig': sig}))`;
/** 되돌리기 — 저장한 값·받기 상태 그대로 */
const RESTORE_CODE = `import json
p = op('/cw_probe')
h = p.fetch('cw_meas_hold', None, search=False)
if h is not None:
    for k, v in h['v'].items():
        o = p.op(k)
        if o is not None and hasattr(o.par, 'value0'):
            o.par.value0 = v
    for n, on in (h.get('rxs') or {}).items():
        o = p.op(n)
        if o is not None:
            o.par.active = on
    if 'rx' in h and p.op('receive_amount') is not None:
        p.op('receive_amount').par.active = h['rx']
    p.unstore('cw_meas_hold')
print('CWM1' + json.dumps({'ok': True, 'restored': h is not None}))`;

const STATS = ['red', 'green', 'blue', 'bright', 'area'];
/**
 * PC P79: TD MCP의 execute_code 답은 우리 print를 **자기 JSON 안의 글**로 싸서 줌 — 맨 끝 {…}을 잡으면 겉 JSON이 잡혀 값이 없었고(NaN) 그것을 '설계대로 안 됨'으로 판정했다.
 * 고침: 우리 줄에 표시(CWM1)를 붙이고, 답 글 그대로와 답 JSON 안의 모든 글에서 그 줄을 찾음. 숫자가 아니면 재기 실패(설계 판정 안 함).
 */
function ourLine(text) {
  const texts = [String(text || '')];
  try { const walk = (v) => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(JSON.parse(String(text))); } catch { /* 그냥 글 */ }
  for (const t of texts) { const m = /CWM1(\{[^\n]*\})/.exec(t); if (m) { try { return JSON.parse(m[1]); } catch { /* 다음 */ } } }
  return null;
}
const statsOk = (x) => STATS.every((k) => typeof x[k] === 'number' && Number.isFinite(x[k]));
function judge(c, a, b) {
  const d = (k) => b[k] - a[k];
  const delta = c.measure === 'change' ? Math.max(...STATS.map((k) => Math.abs(d(k)))) : d(c.measure);
  const ok = c.measure === 'change' ? delta >= MIN_DELTA : c.expect === 'up' ? delta >= MIN_DELTA : -delta >= MIN_DELTA;
  const f = (x) => (Math.round(x * 1000) / 1000).toString();
  const what = { red: '붉은 정도', green: '초록 정도', blue: '파란 정도', bright: '밝기', area: '보이는 넓이', change: '그림' }[c.measure];
  const text = c.measure === 'change'
    ? `${c.signal} 0→1: 그림이 ${ok ? '바뀜' : '거의 안 바뀜'}(가장 큰 변화 ${f(delta)})`
    : `${c.signal} 0→1: 보이는 화면 ${what} ${f(a[c.measure])}→${f(b[c.measure])}${ok ? '' : ` (${c.expect === 'up' ? '올라야' : '내려야'} 하는데 ${Math.abs(delta) < MIN_DELTA ? '그대로' : '반대로'})`}`;
  return { part: c.part, signal: c.signal, measure: c.measure, expect: c.expect, ok, text, before: a[c.measure] ?? null, after: b[c.measure] ?? null };
}

/**
 * 재기: hub(body, ms) = connections-mcp hubRequest · 답 { ok, results:[{part, ok, text, …}] } 또는 { ok:false, why }.
 * sleep·wait는 시험용.
 */
/** 검토 반영: 같은 앱 안의 재기는 한 번에 하나(두 재기가 서로의 신호를 덮거나 되돌리지 않게 — 에이전트의 td_measure와 앱의 다시 재기 모두 이 줄) */
let queue = Promise.resolve();
function tdMeasure(hub, rawChecks, opts = {}) {
  const job = queue.then(() => measureOnce(hub, rawChecks, opts), () => measureOnce(hub, rawChecks, opts));
  queue = job.catch(() => null);
  return job;
}
/** 1로 놓은 뒤 읽는 때(ms, 누적) — 박마다 1 → 감쇠하는 반응(Trigger·Lag)도 잡게 여러 번 읽고 기대 방향으로 가장 크게 벗어난 것을 씀 */
const READ_AT = Object.freeze([100, 300, 800]);
function best(c, a, reads) {
  const score = (b) => { const j = judge(c, a, b); const d = (j.after ?? 0) - (j.before ?? 0); return c.measure === 'change' ? Math.max(...STATS.map((k) => Math.abs(b[k] - a[k]))) : c.expect === 'up' ? d : -d; };
  return reads.reduce((x, y) => (score(y) > score(x) ? y : x));
}
async function measureOnce(hub, rawChecks, { wait = WAIT_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), deadlineMs = 60000, now = Date.now } = {}) {
  const rc = readChecks(rawChecks);
  if (rc.error) return { ok: false, why: rc.error };
  const end = now() + deadlineMs;
  const py = async (code) => {
    const r = await hub({ server: 'td', tool: 'execute_code', args: { code }, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
    if (!r || !r.ok || r.isError) throw new Error(String((r && (r.error || r.text)) || 'TD 답 없음').slice(0, 300));
    const j = ourLine(r.text);
    if (!j || j.ok === false) throw new Error((j && j.why) || `TD 답을 못 읽음: ${String(r.text).slice(0, 120)}`);
    return j;
  };
  const results = [];
  let why = null;
  try {
    await py(RESTORE_CODE); // 검토 반영: 앞에서 재다가 끊겨 남은 붙잡기(받기 꺼짐·0/1 값)를 먼저 원래대로
    const base = await py(setCode({}));
    const missing = new Set(base.missing || []);
    for (const c of rc.checks) {
      if (missing.has(c.signal)) { why = `TD의 /cw_probe에 ${c.signal} 신호가 없어요(예전 연결 — 앱이 다시 연결하면 생김) · 설계 탓이 아님`; break; }
      if (now() > end) { why = `재는 시간(${Math.round(deadlineMs / 1000)}초)을 넘어 나머지 ${rc.checks.length - results.length}개는 못 잼`; break; }
      await py(setCode({})); await sleep(wait); const a = await py(READ_CODE);
      if (!statsOk(a)) { why = `보이는 그림 값을 못 읽음(${JSON.stringify(a).slice(0, 120)}) · 설계 판정 안 함`; break; }
      await py(setCode({ [c.signal]: 1 }));
      const reads = [];
      let t = 0; for (const at of (wait ? READ_AT : [0])) { await sleep(at - t); t = at; reads.push(await py(READ_CODE)); }
      if (!reads.every(statsOk)) { why = '보이는 그림 값을 못 읽음 · 설계 판정 안 함'; break; }
      // PC P80: 놓은 신호가 정말 1로 남았는지(다른 것이 덮으면 '그대로'를 설계 탓으로 볼 수 없음)
      const held = reads.filter((x) => x.sig && typeof x.sig[c.signal] === 'number');
      if (held.length && held.some((x) => Math.abs(x.sig[c.signal] - 1) > 0.05)) { why = `${c.signal}을(를) 1로 놓았는데 TD에서 ${held.map((x) => (Math.round(x.sig[c.signal] * 100) / 100)).join('·')}로 읽힘 — 다른 것이 계속 덮어써서 못 잼 · 설계 판정 안 함`; break; }
      results.push(judge(c, a, best(c, a, reads)));
    }
  } catch (e) { why = `재다가 멈춤: ${e.message}`; }
  finally {
    try { await py(RESTORE_CODE); } catch (e) { why = `${why ? `${why} · ` : ''}신호 되돌리기 실패: ${e.message}`; }
  }
  return why ? { ok: false, why, results } : { ok: true, results };
}
/** 결과 → 사람 말 한 줄씩 */
const resultLines = (rs) => rs.map((r) => `${r.ok ? '✓' : '✗'} ${r.part} — ${r.text}`);

module.exports = { ourLine, SIGNALS, MEASURES, MIN_DELTA, readChecks, setCode, READ_CODE, RESTORE_CODE, judge, tdMeasure, resultLines };
