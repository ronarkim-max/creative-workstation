'use strict';
/**
 * PD-MCP-PORT-01 공통 조작 계층(Common Patch Control Layer) — 가이드 4절·6C·7절(docs/working/PD_MCP_PORT_GUIDE_20261125.md).
 * 엔진 중립 연산 목록 + 거래(트랜잭션): 사전 검사 → 미리 보기 diff → 적용 → 실패 시 되돌림 → 전후 비교.
 * 어댑터(patch-control-pd.cjs · patch-control-max.cjs)가 엔진마다 실제 조작을 한다. MCP 도구·Code Mode·프로그램 API가 모두 이 runTx 하나를 쓴다.
 *
 * 구조 모양(model)은 앱의 PdGraph(app/src/model/music-pd.ts — pde_graph JSON)를 넓힌 것: 상자 {kind, cls, text, x, y, in, out, sigin, sigout, ok, sub?}
 * + connections [a, 출구, b, 입구]. 새 IR을 만들지 않고 이미 있는 꼴을 공통 꼴로 씀.
 *
 * 연산(op) — 참조(ref): 숫자 = **거래 시작 때의** 그 캔버스 차례 번호, 글 = 이 거래에서 만든 상자의 id(그리고 Max에서는 varname).
 *   create {id?, kind?:'obj'|'msg'|'floatatom'|'text', text, x?, y?, canvas?}  · delete {ref} · move {ref, x, y} · edit {ref, text}
 *   connect / disconnect {from, outlet, to, inlet}  · send {receiver, atoms[]}  · dsp {on}
 *   canvas: 생략 = 주 캔버스('main'), 하위 패치는 그 캔버스 이름(Pd: 'pd-voice') 또는 이 거래에서 만든 [pd voice]의 id.
 * 의미 차이는 숨기지 않는다: 엔진이 못 하는 연산은 어댑터가 caps로 알리고 사전 검사가 이유와 함께 거절한다.
 */

const KINDS = new Set(['obj', 'msg', 'floatatom', 'text']);
const OPS = new Set(['create', 'delete', 'move', 'edit', 'connect', 'disconnect', 'send', 'dsp']);
const ATOM_TEXT = /^[^;\r\n\0]*$/; // 상자 글: 탈출 안 한 ; 없음(\; 는 허락)
const RECEIVER = /^[A-Za-z0-9_.~$#-][A-Za-z0-9_.~$#/-]{0,127}$/;
const MAX_OPS = 20000;

const clone = (m) => ({ objects: m.objects.map((o) => ({ ...o, sigin: [...(o.sigin || [])], sigout: [...(o.sigout || [])] })), connections: m.connections.map((c) => [...c]) });
const unescapedSemi = (t) => /(^|[^\\]);/.test(t);

/** 고정 꼴 상자(엔진에 묻지 않아도 아는 것) */
function fixedSpec(kind) {
  if (kind === 'msg' || kind === 'floatatom') return { ok: 1, in: 1, out: 1, sigin: [0], sigout: [0] };
  if (kind === 'text') return { ok: 1, in: 0, out: 0, sigin: [], sigout: [] };
  return null;
}

/** 거래 상태: 캔버스마다 지금 모델 + 시작 차례→지금 차례 / id→지금 차례 */
class TxState {
  constructor(models) {
    this.canvases = new Map();
    for (const [name, m] of Object.entries(models)) this.addCanvas(name, m);
    this.subOf = new Map(); // 만든 [pd 이름]의 id → 캔버스 이름
  }
  addCanvas(name, m) {
    const model = clone(m);
    const origin = model.objects.map((_, i) => i); // 지금 차례 j의 원래 번호(새 상자는 null)
    this.canvases.set(name, { model, origin, ids: new Map(), start: clone(m) });
  }
  canvas(name) { return this.canvases.get(name); }
  /** ref → 지금 차례(없으면 -1) */
  index(cv, ref) {
    if (typeof ref === 'number') return Number.isInteger(ref) ? cv.origin.indexOf(ref) : -1;
    if (typeof ref === 'string') { const j = cv.ids.get(ref); return j === undefined ? -1 : j; }
    return -1;
  }
  remove(cv, j) {
    cv.model.objects.splice(j, 1); cv.origin.splice(j, 1);
    cv.model.connections = cv.model.connections.filter((c) => c[0] !== j && c[2] !== j).map(([a, o, b, i]) => [a > j ? a - 1 : a, o, b > j ? b - 1 : b, i]);
    for (const [k, v] of cv.ids) { if (v === j) cv.ids.delete(k); else if (v > j) cv.ids.set(k, v - 1); }
  }
}

/** 연산 모양만 검사(엔진 불필요) */
function shapeErrors(op, n) {
  const at = `op ${n}`;
  if (!op || typeof op !== 'object' || !OPS.has(op.op)) return [`${at}: op는 ${[...OPS].join('·')} 중 하나`];
  const e = [];
  const isRef = (r) => (Number.isInteger(r) && r >= 0) || (typeof r === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(r));
  const isPort = (p) => Number.isInteger(p) && p >= 0 && p < 1024;
  if (op.canvas !== undefined && !(typeof op.canvas === 'string' && /^[A-Za-z0-9_.~-]{1,96}$/.test(op.canvas))) e.push(`${at}: canvas 이름`);
  if (op.x !== undefined && !(Number.isInteger(op.x) && Math.abs(op.x) <= 100000)) e.push(`${at}: x는 정수`);
  if (op.y !== undefined && !(Number.isInteger(op.y) && Math.abs(op.y) <= 100000)) e.push(`${at}: y는 정수`);
  switch (op.op) {
    case 'create':
      if (op.kind !== undefined && !KINDS.has(op.kind)) e.push(`${at}: kind는 obj·msg·floatatom·text`);
      if ((op.kind ?? 'obj') !== 'floatatom' && (typeof op.text !== 'string' || !op.text.trim() || op.text.length > 4000 || !ATOM_TEXT.test(op.text.replace(/\\;/g, '')) || unescapedSemi(op.text))) e.push(`${at}: text(상자 글 — 탈출 안 한 ; 와 줄바꿈 없이)`);
      if (op.id !== undefined && !(typeof op.id === 'string' && /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(op.id))) e.push(`${at}: id는 글자로 시작하는 이름`);
      break;
    case 'delete': if (!isRef(op.ref)) e.push(`${at}: ref`); break;
    case 'move': if (!isRef(op.ref) || op.x === undefined || op.y === undefined) e.push(`${at}: ref·x·y`); break;
    case 'edit': if (!isRef(op.ref) || typeof op.text !== 'string' || !op.text.trim() || unescapedSemi(op.text) || !ATOM_TEXT.test(op.text.replace(/\\;/g, ''))) e.push(`${at}: ref·text`); break;
    case 'connect': case 'disconnect':
      if (!isRef(op.from) || !isRef(op.to) || !isPort(op.outlet ?? 0) || !isPort(op.inlet ?? 0)) e.push(`${at}: from·outlet·to·inlet`); break;
    case 'send':
      if (typeof op.receiver !== 'string' || !RECEIVER.test(op.receiver)) e.push(`${at}: receiver 이름`);
      if (!Array.isArray(op.atoms) || op.atoms.length > 4096 || !op.atoms.every((a) => (typeof a === 'number' && Number.isFinite(a)) || (typeof a === 'string' && a.length <= 256 && !/[\s;\\,]/.test(a)))) e.push(`${at}: atoms(수·빈칸 없는 낱말)`);
      break;
    case 'dsp': if (typeof op.on !== 'boolean') e.push(`${at}: on(참/거짓)`); break;
  }
  return e;
}

/**
 * 사전 검사 + 결과 모델 계산(엔진을 바꾸지 않음). specOf(text, kind) → {ok,in,out,sigin,sigout} (Pd: 진짜 엔진에서 미리 만들어 봄).
 * 돌려줌: { errors[], warnings[], state(TxState — 적용 후 예상 모델), plan[](어댑터가 쓸 풀린 연산) }
 */
async function preflight(adapter, ops, startModels) {
  const errors = []; const warnings = []; const plan = [];
  if (!Array.isArray(ops) || !ops.length) return { errors: ['ops(연산 목록)가 비었어요'], warnings, state: null, plan };
  if (ops.length > MAX_OPS) return { errors: [`연산은 ${MAX_OPS}개까지`], warnings, state: null, plan };
  ops.forEach((op, n) => errors.push(...shapeErrors(op, n)));
  if (errors.length) return { errors, warnings, state: null, plan };
  const caps = adapter.caps;
  const st = new TxState(startModels);
  const specCache = new Map();
  // 엔진이 글을 바로잡아 줄 수 있으면(caps.canonical — Pd CANON: 1.50→1.5, 빈칸 하나, $1 꼴) 모든 꼴을 엔진에 묻고 그 글을 예상 글로 쓴다
  const spec = async (kind, text) => {
    const f = caps.canonical ? null : fixedSpec(kind); if (f) return { ...f, text };
    const k = `${kind}\u0000${text}`;
    if (!specCache.has(k)) specCache.set(k, await adapter.specOf(text, kind));
    return specCache.get(k);
  };
  const ids = new Set();
  const canvasOf = async (op, n) => {
    const name = op.canvas ?? 'main';
    if (st.canvas(name)) return name;
    if (st.subOf.has(name)) return st.subOf.get(name);
    const m = await adapter.canvasModel?.(name); // 이미 있는 하위 패치
    if (m) { st.addCanvas(name, m); return name; }
    errors.push(`op ${n}: 캔버스 ${name} 없음`); return null;
  };
  let autoY = 0;
  for (let n = 0; n < ops.length; n++) {
    const op = ops[n]; const at = `op ${n}`;
    if (!caps.ops.has(op.op)) { errors.push(`${at}: ${adapter.engine}는 ${op.op}를 못 함 — ${caps.why?.[op.op] ?? '어댑터가 지원 안 함'}`); continue; }
    if (op.op === 'send' || op.op === 'dsp') { plan.push({ ...op }); continue; }
    const cname = await canvasOf(op, n); if (!cname) continue;
    const cv = st.canvas(cname);
    if (op.op === 'create') {
      const kind = op.kind ?? 'obj';
      const text = kind === 'floatatom' ? '' : op.text.trim();
      if (op.id !== undefined) { if (ids.has(op.id)) { errors.push(`${at}: id ${op.id} 두 번`); continue; } ids.add(op.id); }
      const s = await spec(kind, text);
      if (!s || !s.ok) { errors.push(`${at}: ${adapter.engine}가 "${text}" 상자를 못 만듦(이름·인자 확인)`); continue; }
      const x = op.x ?? 20 + 160 * Math.floor(autoY / 40), y = op.y ?? 20 + 30 * (autoY++ % 40);
      const j = cv.model.objects.length;
      cv.model.objects.push({ i: j, kind: kind === 'floatatom' ? 'atom' : kind, cls: s.cls, text: s.text ?? text, x, y, in: s.in, out: s.out, ok: 1, sigin: [...(s.sigin || [])], sigout: [...(s.sigout || [])], ...(s.sub ? { sub: s.sub } : {}) });
      cv.origin.push(null);
      if (op.id !== undefined) cv.ids.set(op.id, j);
      if (s.sub && op.id !== undefined) { st.subOf.set(op.id, s.sub); if (!st.canvas(s.sub)) st.addCanvas(s.sub, { objects: [], connections: [] }); }
      plan.push({ op: 'create', canvas: cname, kind, text, x, y, id: op.id });
      if (cname !== 'main') syncParent(st, cname);
      continue;
    }
    if (op.op === 'delete' || op.op === 'move' || op.op === 'edit') {
      const j = st.index(cv, op.ref); if (j < 0) { errors.push(`${at}: ${cname}에 ${JSON.stringify(op.ref)} 상자 없음`); continue; }
      if (op.op === 'delete') { const gone = cv.model.objects[j].sub; if (gone) { st.canvases.delete(gone); for (const [k, v] of st.subOf) if (v === gone) st.subOf.delete(k); } st.remove(cv, j); plan.push({ op: 'delete', canvas: cname, index: j }); if (cname !== 'main') syncParent(st, cname); continue; }
      if (op.op === 'move') { cv.model.objects[j].x = op.x; cv.model.objects[j].y = op.y; plan.push({ op: 'move', canvas: cname, index: j, x: op.x, y: op.y }); continue; }
      // edit: 지움 + 끝에 새로 + 맞는 연결 다시(Pd가 상자 글을 고칠 때와 같은 꼴). 안 맞는 연결은 거절(dropInvalid면 경고로 버림)
      const old = cv.model.objects[j]; const kind = old.kind === 'atom' ? 'floatatom' : old.kind;
      if (old.sub) { errors.push(`${at}: 하위 패치 상자 글 고치기는 거절(안 내용이 사라짐)`); continue; }
      const s = await spec(kind, op.text.trim()); if (!s || !s.ok) { errors.push(`${at}: "${op.text}" 상자를 못 만듦`); continue; }
      const touching = cv.model.connections.filter((c) => c[0] === j || c[2] === j);
      const keepId = [...cv.ids].find(([, v]) => v === j)?.[0]; const keepOrigin = cv.origin[j];
      st.remove(cv, j);
      const nj = cv.model.objects.length;
      cv.model.objects.push({ ...old, i: nj, cls: s.cls, text: s.text ?? op.text.trim(), in: s.in, out: s.out, sigin: [...(s.sigin || [])], sigout: [...(s.sigout || [])] });
      cv.origin.push(keepOrigin); if (keepId) cv.ids.set(keepId, nj);
      const shift = (k) => (k === j ? nj : k > j ? k - 1 : k);
      const re = [];
      for (const [a, o, b, i] of touching) {
        const c = [shift(a), o, shift(b), i]; const why = connectProblem(cv.model, c, caps.signalRule ?? 'pd');
        if (why) { (op.dropInvalid ? warnings : errors).push(`${at}: 고친 뒤 연결 ${a}:${o}→${b}:${i} ${why}`); continue; }
        cv.model.connections.push(c); re.push(c);
      }
      plan.push({ op: 'edit', canvas: cname, index: j, kind, text: op.text.trim(), x: old.x, y: old.y, reconnect: re });
      if (cname !== 'main') syncParent(st, cname);
      continue;
    }
    // connect / disconnect
    const a = st.index(cv, op.from), b = st.index(cv, op.to);
    if (a < 0 || b < 0) { errors.push(`${at}: ${cname}에 ${a < 0 ? JSON.stringify(op.from) : JSON.stringify(op.to)} 상자 없음`); continue; }
    const c = [a, op.outlet ?? 0, b, op.inlet ?? 0];
    const has = cv.model.connections.findIndex((x) => x.every((v, k) => v === c[k]));
    if (op.op === 'connect') {
      const why = connectProblem(cv.model, c, caps.signalRule ?? 'pd') || (has >= 0 ? '이미 있음' : '');
      if (why) { errors.push(`${at}: 연결 ${describe(cv.model, c)} ${why}`); continue; }
      cv.model.connections.push(c);
    } else {
      if (has < 0) { errors.push(`${at}: 끊을 연결 ${describe(cv.model, c)} 없음`); continue; }
      cv.model.connections.splice(has, 1);
    }
    plan.push({ op: op.op, canvas: cname, c });
  }
  return { errors, warnings, state: errors.length ? null : st, plan };
}

/**
 * 하위 패치 안의 [inlet]·[inlet~]·[outlet]·[outlet~]가 바뀌면 바깥 [pd 이름] 상자의 입출구(x 순서 — Pd와 같음)를 다시 셈.
 * 신호 여부는 이름이 아니라 엔진이 알려 준 class 정보로 정한다: Pd는 inlet~/outlet~의 class를 'inlet'/'outlet'으로 알려 주므로
 * (11-25 결함 1) [inlet~]은 자기 첫 출구가 신호(sigout[0])인지, [outlet~]은 자기 첫 입구가 신호(sigin[0])인지로 본다.
 * 엔진 정보가 없을 때(다른 어댑터)만 상자 글 첫 낱말 끝 '~'로 물러난다.
 */
function portIsSignal(o, side) {
  const v = side === 'in' ? o.sigout?.[0] : o.sigin?.[0];
  if (v === 0 || v === 1) return v;
  const head = String(o.text || o.cls || '').trim().split(/\s+/)[0];
  return head.endsWith('~') ? 1 : 0;
}
function syncParent(st, subName) {
  const sub = st.canvas(subName); if (!sub) return;
  const isPort = (o, side) => { const c = side === 'in' ? ['inlet', 'inlet~'] : ['outlet', 'outlet~']; return c.includes(o.cls) || c.includes(String(o.text || '').trim().split(/\s+/)[0]); };
  const ports = (side) => sub.model.objects.filter((o) => o.kind === 'obj' && isPort(o, side)).sort((p, q) => p.x - q.x).map((o) => portIsSignal(o, side));
  for (const cv of st.canvases.values()) for (const o of cv.model.objects) if (o.sub === subName) {
    o.sigin = ports('in'); o.in = o.sigin.length; o.sigout = ports('out'); o.out = o.sigout.length;
  }
}

const describe = (m, [a, o, b, i]) => `${m.objects[a]?.text || m.objects[a]?.kind || a}:${o} → ${m.objects[b]?.text || m.objects[b]?.kind || b}:${i}`;
/** 연결 규칙(Pd canvas_connect와 같은 뜻): 출구·입구 범위, 신호 출구 → 제어 입구 금지 */
function connectProblem(m, [a, o, b, i], rule = 'pd') {
  const A = m.objects[a], B = m.objects[b];
  if (!A || !B) return '상자 없음';
  if (o >= A.out) return `출구 ${o} 없음(${A.out}개)`;
  if (i >= B.in) return `입구 ${i} 없음(${B.in}개)`;
  if (rule === 'pd' && A.sigout?.[o] && !B.sigin?.[i]) return '신호 출구(~)를 제어 입구에 이을 수 없음';
  return '';
}

/** 두 모델의 차이(요약용): 상자는 (kind, text) 순서 맞춤이 아니라 원래 번호(origin)로 대응 */
function diffModels(start, st) {
  const out = { added: [], removed: [], moved: [], edited: [], connAdded: [], connRemoved: [] };
  if (!st) return out;
  for (const [name, cv] of st.canvases) {
    const s = cv.start; const m = cv.model;
    const seen = new Set();
    m.objects.forEach((o, j) => {
      const k = cv.origin[j];
      if (k === null) { out.added.push({ canvas: name, i: j, text: o.text || o.kind }); return; }
      seen.add(k); const was = s.objects[k];
      if (was.text !== o.text || was.kind !== o.kind) out.edited.push({ canvas: name, from: k, to: j, was: was.text, now: o.text });
      if (was.x !== o.x || was.y !== o.y) out.moved.push({ canvas: name, i: j, x: o.x, y: o.y });
    });
    s.objects.forEach((o, k) => { if (!seen.has(k)) out.removed.push({ canvas: name, i: k, text: o.text || o.kind }); });
    const key = (c) => c.join(' ');
    const toStart = (j) => cv.origin[j]; // 지금 차례 → 시작 번호(새 상자면 null)
    const startSet = new Set(s.connections.map(key));
    const nowAsStart = new Set();
    for (const c of m.connections) {
      const a = toStart(c[0]), b = toStart(c[2]);
      if (a !== null && b !== null && startSet.has(key([a, c[1], b, c[3]]))) { nowAsStart.add(key([a, c[1], b, c[3]])); continue; }
      out.connAdded.push({ canvas: name, c });
    }
    for (const c of s.connections) if (!nowAsStart.has(key(c))) out.connRemoved.push({ canvas: name, c });
  }
  return out;
}

/** 엔진 구조가 예상 모델과 같은지(kind·text·좌표·연결 — 순서 그대로). 다르면 첫 차이 */
function sameStructure(expect, got) {
  if (expect.objects.length !== got.objects.length) return `상자 수 ${got.objects.length} ≠ 예상 ${expect.objects.length}`;
  for (let j = 0; j < expect.objects.length; j++) {
    const e = expect.objects[j], g = got.objects[j];
    if (e.kind !== g.kind || (e.kind !== 'atom' && e.text !== g.text)) return `상자 ${j}: "${g.text}" ≠ 예상 "${e.text}"`;
    if (!g.ok) return `상자 ${j} "${g.text}" 만들기 실패`;
  }
  const key = (c) => c.join(' ');
  const a = expect.connections.map(key).sort(), b = got.connections.map(key).sort();
  if (a.length !== b.length || a.some((v, k) => v !== b[k])) return `연결 ${b.length}개 ≠ 예상 ${a.length}개`;
  return '';
}

const summarizeDiff = (d) => ({ added: d.added.length, removed: d.removed.length, moved: d.moved.length, edited: d.edited.length, connAdded: d.connAdded.length, connRemoved: d.connRemoved.length });

/**
 * 거래 하나. opts: { dryRun, check(기본 true — 끄면 사전 검사 없이 엔진에 맡기고 결과 비교로만 잡음; 시험·진단용), faultAfter(시험: k번째 연산 뒤 일부러 실패), verbose }
 * 돌려줌(요약만): { ok, phase, errors, warnings, diff(수), created{id: 차례}, rollback?{done, exact}, ms, snapshot?{before, after}(엔진 저장 글 — 실행 취소 기록용) }
 */
async function runTx(adapter, ops, opts = {}) {
  const t0 = Date.now();
  const startModels = await adapter.models();
  const check = opts.check !== false;
  const pf = check ? await preflight(adapter, ops, startModels) : await loosePlan(adapter, ops, startModels);
  const diff = diffModels(startModels, pf.state);
  const res = { ok: false, engine: adapter.engine, phase: 'check', errors: pf.errors.slice(0, 30), errorCount: pf.errors.length, warnings: pf.warnings.slice(0, 30), diff: summarizeDiff(diff), ops: ops?.length ?? 0 };
  if (opts.verbose) res.diffDetail = diff;
  if (pf.errors.length) { res.ms = Date.now() - t0; return res; }
  const created = {};
  if (pf.state) for (const cv of pf.state.canvases.values()) for (const [id, j] of cv.ids) created[id] = j;
  res.created = created;
  if (opts.dryRun) { res.ok = true; res.phase = 'preview'; res.ms = Date.now() - t0; return res; }
  res.phase = 'apply';
  const before = await adapter.snapshot();
  try {
    await adapter.apply(pf.plan, { faultAfter: opts.faultAfter });
    if (pf.state) {
      for (const [name, cv] of pf.state.canvases) {
        const got = await adapter.canvasModel(name);
        const why = got ? sameStructure(cv.model, got) : `캔버스 ${name}를 못 읽음`;
        if (why) throw new Error(`적용 뒤 엔진 구조가 예상과 다름 — ${why}`);
      }
    } else {
      const why = await adapter.verifyLoose?.(); if (why) throw new Error(why);
    }
  } catch (e) {
    res.errors = [String(e.message || e)]; res.errorCount = 1; res.phase = 'rollback';
    const rb = await adapter.restore(before);
    const again = await adapter.snapshot();
    res.rollback = { done: !!rb, exact: adapter.sameSnapshot(before, again) };
    res.ms = Date.now() - t0;
    return res;
  }
  const after = await adapter.snapshot();
  res.ok = true; res.phase = 'done';
  res.snapshot = { before, after };
  res.ms = Date.now() - t0;
  return res;
}

/** 사전 검사를 끈 거래: 모양만 보고 그대로 엔진에 보냄(연결 규칙 위반도 엔진이 판정) — 결과 비교는 어댑터 verifyLoose */
async function loosePlan(adapter, ops, startModels) {
  const errors = []; ops.forEach((op, n) => errors.push(...shapeErrors(op, n)));
  if (errors.length) return { errors, warnings: [], state: null, plan: [] };
  const plan = []; const ids = new Map(); const count = new Map(Object.entries(startModels).map(([k, m]) => [k, m.objects.length]));
  const r = (cname, ref) => (typeof ref === 'number' ? ref : ids.get(`${cname}\u0000${ref}`));
  for (const op of ops) {
    const cname = op.canvas ?? 'main';
    if (op.op === 'create') { const k = op.kind ?? 'obj'; const j = count.get(cname) ?? 0; count.set(cname, j + 1); if (op.id) ids.set(`${cname}\u0000${op.id}`, j); plan.push({ op: 'create', canvas: cname, kind: k, text: k === 'floatatom' ? '' : op.text.trim(), x: op.x ?? 20, y: op.y ?? 20, id: op.id }); }
    else if (op.op === 'connect' || op.op === 'disconnect') plan.push({ op: op.op, canvas: cname, c: [r(cname, op.from), op.outlet ?? 0, r(cname, op.to), op.inlet ?? 0], expectConnect: op.op === 'connect' });
    else plan.push({ ...op });
  }
  adapter.expectLoose?.(plan, startModels);
  return { errors: [], warnings: ['사전 검사 끔(check:false)'], state: null, plan };
}

module.exports = { OPS, KINDS, shapeErrors, preflight, connectProblem, diffModels, sameStructure, summarizeDiff, runTx, TxState };
