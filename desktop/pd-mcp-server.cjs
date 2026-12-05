'use strict';
/**
 * PD-MCP-PORT-01 Pd MCP 서버(stdio JSON-RPC, 줄마다 하나) — 공통 조작 계층(patch-control.cjs) + Pd 어댑터(patch-control-pd.cjs) + 진짜 Pd(pd-serve).
 * 가이드 7절: 작은 조회·조작은 MCP 도구, 많은 상자·연결은 pd_apply(연산 목록) 또는 pd_run_code(Code Mode) — 같은 백엔드, 같은 거래(사전 검사·
 * 미리 보기·되돌림). 답은 요약만. 유료 LLM API 없음(구독 Claude Code·Codex가 이 서버를 MCP로 붙임).
 * 기존 이름 호환: jfboisvenue/pd-mcp-server와 앱 직접 길(ai-mcp-pd.cjs PD_TOOLS 16개)의 이름·인자(납작하거나 {params:{…}})를 그대로 받는다.
 *   다른 점(정직하게): 그 도구들도 여기서는 사전 검사를 거친다(없는 상자 이름·없는 입출구·신호→제어 연결은 엔진에 닿기 전에 거절).
 * 쓰기: node desktop/pd-mcp-server.cjs (환경 PD_SERVE=<pd-serve 경로>). 파일을 쓰지 않는다(되돌리기 기록은 메모리).
 */
const readline = require('node:readline');
const { PdServe, pdAdapter, MAIN } = require('./patch-control-pd.cjs');
const { runTx } = require('./patch-control.cjs');
const { opsFromCodeIsolated } = require('./patch-control-code.cjs');
const { renderCheck } = require('./pd-render-check.cjs');

const S = (props, req = []) => ({ type: 'object', properties: props, required: req });
const num = { type: 'integer' }, str = { type: 'string' }, strs = { type: 'array', items: { type: 'string' } };
const OPS_DOC = '연산: create{id?,kind?(obj|msg|floatatom|text),text,x?,y?,canvas?} delete{ref} move{ref,x,y} edit{ref,text} connect/disconnect{from,outlet,to,inlet} send{receiver,atoms} dsp{on}. ref = 거래 시작 때 차례 번호 또는 이 거래에서 만든 id. canvas = 하위 패치 이름(pd-voice) 또는 만든 [pd voice]의 id';
const TOOLS = [
  // 호환(jfboisvenue · ai-mcp-pd.cjs 이름)
  ['pd_init', '엔진 준비 확인', S({})],
  ['pd_create_object', '상자 하나(사전 검사 — 못 만드는 이름은 거절). 답: 새 차례 번호', S({ type: str, args: strs, x: num, y: num, canvas: str }, ['type'])],
  ['pd_create_message', '메시지 상자', S({ atoms: strs, x: num, y: num, canvas: str }, ['atoms'])],
  ['pd_create_comment', '주석', S({ text: str, atoms: strs, x: num, y: num, canvas: str })],
  ['pd_create_floatatom', '숫자 상자', S({ x: num, y: num, canvas: str })],
  ['pd_create_bang', 'bng', S({ x: num, y: num, canvas: str })], ['pd_create_toggle', 'tgl', S({ x: num, y: num, canvas: str })],
  ['pd_create_number_box', 'nbx', S({ x: num, y: num, canvas: str })], ['pd_create_slider', 'hsl', S({ x: num, y: num, canvas: str })],
  ['pd_connect', '연결(입출구 범위·신호→제어 금지 검사)', S({ source_id: num, source_outlet: num, target_id: num, target_inlet: num, canvas: str }, ['source_id', 'target_id'])],
  ['pd_disconnect', '연결 끊기', S({ source_id: num, source_outlet: num, target_id: num, target_inlet: num, canvas: str }, ['source_id', 'target_id'])],
  ['pd_set_dsp', 'DSP 켬/끔', S({ on: { type: 'boolean' } }, ['on'])],
  ['pd_send_message', '[r 이름]에 메시지(실행 중 값 바꾸기 — 수·글·섞인 목록. 원자 없음 = bang, 첫 원자가 글이면 선택자: ["symbol","x"]·["set","3"]. 앱 안 Pd 트랙에도 같은 뜻 — RUE P1-msg)', S({ receiver: str, atoms: strs }, ['receiver'])],
  ['pd_clear_canvas', '주 캔버스 비우기(실행 취소 됨)', S({})],
  ['pd_resync_index', '구조 다시 읽기(요약)', S({})],
  ['pd_get_state', '구조 요약(상자 수·연결 수·못 만든 상자)', S({ canvas: str })],
  ['pd_snapshot', '이름 붙인 기준점(메모리 — 저장 글+배열 값). jfboisvenue와 달리 git 폴더에 쓰지 않음', S({ label: str }, ['label'])],
  ['pd_restore', '기준점으로 되돌리기(실행 취소 됨)', S({ ref: str }, ['ref'])],
  ['pd_list_checkpoints', '기준점 목록', S({})],
  ['pd_diff', '두 기준점(또는 지금) 사이 저장 글 줄 차이', S({ from_ref: str, to_ref: str }, ['from_ref'])],
  // 확장
  ['pd_get_graph', '캔버스 구조 전체(상자 class·신호 입출구·하위 패치·연결). 큰 패치는 limit', S({ canvas: str, limit: num })],
  ['pd_probe_object', '상자를 진짜 엔진에서 미리 만들어 입출구·신호 여부 확인(패치는 안 바뀜)', S({ text: str }, ['text'])],
  ['pd_delete_object', '상자 지우기(제자리 — 뒤 번호가 하나씩 당겨짐)', S({ ref: num, canvas: str }, ['ref'])],
  ['pd_move_object', '상자 옮기기', S({ ref: num, x: num, y: num, canvas: str }, ['ref', 'x', 'y'])],
  ['pd_edit_object', '상자 글 고치기(맞는 연결은 다시 이음, 안 맞으면 거절 · dropInvalid면 버림)', S({ ref: num, text: str, canvas: str, dropInvalid: { type: 'boolean' } }, ['ref', 'text'])],
  ['pd_apply', `여러 연산을 거래 하나로(사전 검사 → 적용 → 실패 시 되돌림). dryRun이면 미리 보기만. ${OPS_DOC}`, S({ ops: { type: 'array', items: { type: 'object' } }, dryRun: { type: 'boolean' }, verbose: { type: 'boolean' } }, ['ops'])],
  ['pd_run_code', 'Code Mode: JS로 연산 목록을 만들어 거래 하나로. obj(text,x,y,{id,canvas})·msg·comment·floatatom·connect(a,o,b,i)·disconnect·del·move·edit·send(r,...atoms)·dsp(on)·range(n)·graph(읽기 전용). 격리 프로세스, 2초', S({ code: str, dryRun: { type: 'boolean' } }, ['code'])],
  ['pd_save_patch', 'Pd가 .pd 파일에 쓰는 그 글(saveto). 파일은 안 씀', S({ canvas: str })],
  ['pd_restore_patch', 'pd_save_patch 글로 주 캔버스 되돌리기(실행 취소 됨)', S({ text: str }, ['text'])],
  ['pd_undo', '마지막 거래 되돌리기', S({})], ['pd_redo', '다시 하기', S({})],
  ['pd_read_array', '배열 값(요약: 길이·최소·최대·앞 몇 개)', S({ name: str, head: num }, ['name'])],
  ['pd_set_value', '[r 이름]에 수 하나(실시간 값)', S({ receiver: str, value: { type: 'number' } }, ['receiver', 'value'])],
  ['pd_log', 'Pd 콘솔 글(오류 포함) 가져오고 비움', S({})],
  // PD-EXT-GEN(가이드 6E): 새 External — 찾기 → 짓기(격리) → 검증(격리 pd-serve) → 사람 승인 → 사용
  ['pd_ext_search', '새 External을 짓기 전에 먼저: 기존 객체(바닐라·Cyclone·ELSE·Max 대응 — objects.json)와 이미 지은 cw_ External을 낱말로 찾기', S({ query: str }, ['query'])],
  ['pd_ext_build', 'External 짓기. spec{name(cw_…~),kind:signal|control,signalIn,signalOut,outlets,params[{name,default}],state[{name,init}],arrays[{name,size(2의 거듭제곱)}],perform(한 샘플 C 본문: in0… → out0…)|onFloat(수 하나 본문: f → OUT(k,v))} 또는 source(C 글 전체)+name. dryRun 기본 true(생성 글·정적 검사·계획만) — false면 격리 gcc(네트워크 없음·시간·CPU·메모리 제한) + 바깥 기호 허용 목록 검사', S({ spec: { type: 'object' }, source: str, name: str, dryRun: { type: 'boolean' } })],
  ['pd_ext_verify', '지은 External을 별도 격리 pd-serve(앱 프로세스 아님, 네트워크 없음, CPU·시간 제한)에서 로드 + 시험 패치(FUDI)를 그려 dsptest 검사(healthy 늘 + 의도 checks)', S({ name: str, hash: str, patch: str, spec: { type: 'object' } }, ['name', 'hash', 'patch', 'spec'])],
  ['pd_ext_approve', '승인 요청·상태만(AI는 승인 못 함). 검증 통과한 것에 사람이 할 명령(ext-approve.cjs, 터미널)을 돌려줌 · 승인됐으면 쓰는 법', S({ name: str, hash: str }, ['name', 'hash'])],
  ['pd_port_maxpat', 'Max 패치(.maxpat JSON 글)를 Pd로 옮김(SEMPORT — integrations/pd-port/maxpat2pd.py): 구조 그대로 + Max 사건 순서(갈래 → [t a …]) + 이웃을 보는 의미 규칙(tapin~/tapout~ 이름 짝 · line~ → vline~ · gate 1 → spigot). 답 = 의미 계약(항목마다 exact 의미 보존/conditional 조건부 동등/approximate 근사/unsupported 미지원 + 이유 · 전체 = 가장 약한 것) · 못 옮긴 상자 · 버린 선. apply=true면 그 결과를 지금 캔버스에 거래 하나로 넣음(사전 검사 — 못 옮긴 자리 상자가 있으면 통째로 거절 · pd_undo 한 번). apply 없이 = 미리 보기(Pd 글 포함). 원본 글은 바꾸지 않음. "근사"·"조건부"를 원본 추출이라 부르지 말 것', S({ maxpat: str, apply: { type: 'boolean' }, order: { type: 'string', enum: ['max', 'none'] }, libs: str }, ['maxpat'])],
  ['pd_port_maxpat_preview', 'pd_port_maxpat의 미리 보기만(캔버스 안 바뀜 — apply 인자 없음): 의미 계약 · 못 옮긴 것 · 쓴 규칙 기록 · Pd 글', S({ maxpat: str, order: { type: 'string', enum: ['max', 'none'] }, libs: str }, ['maxpat'])],
  ['pd_render_check', '소리 판정 한 부름: 패치(없으면 지금 캔버스의 저장 글 사본 + 배열 값)를 진짜 Pd(pd-serve 새 프로세스, 없으면 앱 wasm)에서 seconds초 오프라인으로 그려 의도 명세로 판정 — 답은 판정·측정값·이유만(오디오 없음). 조작 중인 패치는 안 바뀜. spec = {checks:[{kind:sine|filter|fm|am|delay|decay|envelope|density|healthy|silent,…}], probes?, before?(시간 0 FUDI)} 또는 checks 배열. 신호 이름 out0·out1(dac~ 1·2)·프로브 id. 예 {"checks":[{"kind":"sine","hz":440},{"kind":"healthy"}]}',
    S({ patch: str, seconds: { type: 'number' }, spec: { type: ['object', 'array'] }, probes: { type: 'array', items: { type: 'object' } }, engine: { type: 'string', enum: ['auto', 'native', 'wasm'] }, timeoutMs: num }, ['spec'])],
];

/** External 생성기(저장소의 integrations/pd-port/ext-build — 포장본에는 없을 수 있음) */
let extMod = null;
function extGen() {
  if (extMod) return extMod;
  try { extMod = require(require('node:path').join(__dirname, '..', 'integrations', 'pd-port', 'ext-build', 'ext-gen.cjs')); } catch (e) { throw new Error(`External 생성기 없음(이 설치본): ${e.message}`); }
  return extMod;
}
/** PD_EXT_USE=1: 사람이 승인한 External만 있는 폴더에서 격리 pd-serve(네트워크 없음·파일 쓰기 0)로 — 승인 안 된 것은 보이지 않음 */
function extServeBin() { return process.env.PD_EXT_USE === '1' ? extGen().sandboxServeApproved() : undefined; }

/** SEMPORT: .maxpat 글 → 변환기(파이썬, 따로 프로세스 · 임시 폴더 · 원본 글은 읽기만) → { pd 글, 연산(ops), 보고, 의미 계약 }. 실패 = 변환기 오류 보고 그대로. */
function portMaxpat(maxpatText, o = {}) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
  if (!maxpatText.trim()) return { ok: false, why: 'maxpat 글이 비었음' };
  if (maxpatText.length > 4_000_000) return { ok: false, why: 'maxpat 글이 4 MB보다 큼' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-port-')), src = path.join(dir, 'in.maxpat'), rep = path.join(dir, 'rep.json'), ops = path.join(dir, 'ops.json'), frep = path.join(dir, 'fudi-rep.json'), fout = path.join(dir, 'out.fudi');
  // 개발 트리(desktop/ 옆) · 배포본(resources/app 위 resources/integrations — main.cjs와 같은 두 자리)
  const conv = o.converter ?? process.env.CW_MAXPAT2PD ?? [path.join(__dirname, '..', 'integrations'), path.join(__dirname, '..', '..', 'integrations')].map((d) => path.join(d, 'pd-port', 'maxpat2pd.py')).find((f) => fs.existsSync(f)) ?? path.resolve(__dirname, '../integrations/pd-port/maxpat2pd.py');
  const py = o.python ?? process.env.CW_PYTHON ?? 'python3';
  const extra = [...(o.order ? ['--order', o.order === 'none' ? 'none' : 'max'] : []), ...(o.libs ? ['--libs', String(o.libs).replace(/[^a-z,]/g, '')] : [])];
  const brief = (sem) => ({ overall: sem.overall, overall_ko: sem.overall_ko, count: sem.count,
    notExact: sem.items.filter((i) => i.level !== 'exact').slice(0, 60).map((i) => ({ at: i.at, aspect: i.aspect, max: i.max, pd: i.pd, level: i.level, why: String(i.why).slice(0, 240) })), note: sem.note });
  // 11-26 독립 검토 항목 1: 내놓는 글마다 **그 글을 만든 변환 한 번**의 보고를 붙인다. 전에는 .pd 변환 보고 하나를 --ops·--fudi 글(따로 돌린 변환)에 붙여,
  // --fudi에서 하위 패치가 max/p 자리 상자가 돼도 앱 화면은 '의미 보존'이었다. 이제 ① --ops 한 번 = 연산 + 같은 .pd 글 + 그 보고(MCP 미리 보기·넣기)
  // ② --fudi 한 번 = FUDI 글 + 그 보고(앱 Pd 칸). 두 모드의 전체 등급을 modes로 함께 — 다른 모드에서 생기는 손실을 숨기지 않음.
  const once = (args, reportFile) => {
    try { execFileSync(py, ['-I', conv, src, ...args, '--report', reportFile, '--force', ...extra], { stdio: 'pipe', timeout: 60000 }); return { report: JSON.parse(fs.readFileSync(reportFile, 'utf8')) }; } catch (e) {
      const j = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : null; return { fail: { ok: false, why: j?.error?.message ?? String(e.stderr ?? e.message).slice(0, 400), error: j?.error } };
    }
  };
  try {
    fs.writeFileSync(src, maxpatText);
    const a = once(['-o', ops, '--ops'], rep); if (a.fail) return a.fail;
    const o1 = JSON.parse(fs.readFileSync(ops, 'utf8')), report = a.report;
    let f = null;
    if (o.fudi) { f = once(['-o', fout, '--fudi'], frep); if (f.fail) return f.fail; }
    return { ok: true, pd: o1.pd, ops: o1.ops, report, semantic: brief(report.semantic),
      ...(f ? { fudi: fs.readFileSync(fout, 'utf8'), fudiReport: f.report, fudiSemantic: brief(f.report.semantic) } : {}),
      modes: { ops: report.semantic.overall, ...(f ? { fudi: f.report.semantic.overall } : {}) } };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function createServer(opts = {}) {
  const pd = opts.pd ?? new PdServe(opts.bin ?? extServeBin());
  const ad = pdAdapter(pd);
  const undo = [], redo = []; const marks = new Map();
  const unwrap = (a) => (a && typeof a === 'object' && Object.keys(a).length === 1 && a.params && typeof a.params === 'object' ? a.params : a || {});
  const summary = (g) => ({ objects: g.objects.length, connections: g.connections.length, broken: g.objects.filter((o) => !o.ok).map((o) => ({ i: o.i, text: o.text })).slice(0, 20) });
  const tx = async (ops, o = {}) => {
    const r = await runTx(ad, ops, o);
    if (r.ok && r.snapshot) { undo.push(r.snapshot); if (undo.length > 100) undo.shift(); redo.length = 0; }
    const { snapshot: _snapshot, ...rest } = r;
    const ids = Object.entries(rest.created ?? {});
    if (ids.length > 200) { rest.created = Object.fromEntries(ids.slice(0, 200)); rest.createdTruncated = ids.length; } // 답은 요약만(나머지는 pd_get_graph)
    return rest;
  };
  const xy = (a) => ({ ...(Number.isInteger(a.x) ? { x: a.x } : {}), ...(Number.isInteger(a.y) ? { y: a.y } : {}), ...(a.canvas ? { canvas: a.canvas } : {}) });
  const one = async (op) => { const r = await tx([{ ...op, id: 'new' }]); return r.ok ? { ...r, index: r.created?.new } : r; };
  const port = (a) => ({ from: a.source_id, outlet: a.source_outlet ?? 0, to: a.target_id, inlet: a.target_inlet ?? 0, ...(a.canvas ? { canvas: a.canvas } : {}) });
  const handlers = {
    pd_init: async () => ({ ok: true, engine: 'Pure Data 0.56.5 (libpd, pd-serve)' }),
    pd_create_object: (a) => one({ op: 'create', text: [a.type, ...(a.args ?? [])].join(' '), ...xy(a) }),
    pd_create_message: (a) => one({ op: 'create', kind: 'msg', text: (a.atoms ?? []).join(' '), ...xy(a) }),
    pd_create_comment: (a) => one({ op: 'create', kind: 'text', text: a.atoms ? a.atoms.join(' ') : String(a.text ?? ''), ...xy(a) }),
    pd_create_floatatom: (a) => one({ op: 'create', kind: 'floatatom', ...xy(a) }),
    pd_create_bang: (a) => one({ op: 'create', text: 'bng', ...xy(a) }), pd_create_toggle: (a) => one({ op: 'create', text: 'tgl', ...xy(a) }),
    pd_create_number_box: (a) => one({ op: 'create', text: 'nbx', ...xy(a) }), pd_create_slider: (a) => one({ op: 'create', text: 'hsl', ...xy(a) }),
    pd_connect: (a) => tx([{ op: 'connect', ...port(a) }]), pd_disconnect: (a) => tx([{ op: 'disconnect', ...port(a) }]),
    pd_set_dsp: (a) => tx([{ op: 'dsp', on: !!a.on }]),
    pd_send_message: (a) => tx([{ op: 'send', receiver: a.receiver, atoms: (a.atoms ?? []).map((x) => (/^-?\d+(\.\d+)?(e-?\d+)?$/.test(String(x)) ? Number(x) : String(x))) }]),
    pd_clear_canvas: async () => { const g = await pd.graph(MAIN); if (!g.objects.length) return { ok: true, objects: 0 }; return tx(g.objects.map((_, i) => ({ op: 'delete', ref: i }))); },
    pd_resync_index: async () => summary(await pd.graph(MAIN)), pd_get_state: async (a) => summary(await pd.graph(a.canvas ?? MAIN)),
    pd_snapshot: async (a) => { marks.set(String(a.label), await ad.snapshot()); if (marks.size > 50) marks.delete(marks.keys().next().value); return { ok: true, label: a.label, count: marks.size }; },
    pd_restore: async (a) => { const s = marks.get(String(a.ref)); if (!s) return { ok: false, why: `기준점 ${a.ref} 없음` }; const before = await ad.snapshot(); await ad.restore(s); undo.push({ before, after: s }); redo.length = 0; return { ok: true, exact: ad.sameSnapshot(await ad.snapshot(), s) }; },
    pd_list_checkpoints: async () => ({ labels: [...marks.keys()] }),
    pd_diff: async (a) => {
      const text = async (ref) => (ref === undefined ? (await pd.save(MAIN)) : marks.has(ref) ? JSON.parse(marks.get(ref)).text : null);
      const A = await text(String(a.from_ref)), B = await text(a.to_ref === undefined ? undefined : String(a.to_ref));
      if (A === null || B === null) return { ok: false, why: '기준점 없음' };
      const la = A.split('\n'), lb = B.split('\n'); const sa = new Set(la), sb = new Set(lb);
      return { ok: true, removed: la.filter((l) => !sb.has(l)).slice(0, 100), added: lb.filter((l) => !sa.has(l)).slice(0, 100) };
    },
    pd_get_graph: async (a) => { const g = await pd.graph(a.canvas ?? MAIN); const lim = a.limit ?? 500; return { ...g, objects: g.objects.slice(0, lim), connections: g.connections.slice(0, lim * 2), total: summary(g) }; },
    pd_probe_object: async (a) => { const o = (await pd.probe(String(a.text))).objects[0]; return o ? { ok: !!o.ok, cls: o.cls, in: o.in, out: o.out, sigin: o.sigin, sigout: o.sigout } : { ok: false }; },
    pd_delete_object: (a) => tx([{ op: 'delete', ref: a.ref, ...xy(a) }]),
    pd_move_object: (a) => tx([{ op: 'move', ref: a.ref, x: a.x, y: a.y, ...(a.canvas ? { canvas: a.canvas } : {}) }]),
    pd_edit_object: (a) => tx([{ op: 'edit', ref: a.ref, text: String(a.text), dropInvalid: !!a.dropInvalid, ...(a.canvas ? { canvas: a.canvas } : {}) }]),
    pd_apply: (a) => tx(a.ops, { dryRun: !!a.dryRun, verbose: !!a.verbose }),
    pd_run_code: async (a) => {
      const made = await opsFromCodeIsolated(String(a.code ?? ''), { graph: await pd.graph(MAIN) });
      if (made.error) return { ok: false, phase: 'code', errors: [made.error] };
      return { ...(await tx(made.ops, { dryRun: !!a.dryRun })), generatedOps: made.ops.length };
    },
    pd_save_patch: async (a) => ({ text: await pd.save(a.canvas ?? MAIN) }),
    pd_restore_patch: async (a) => { const before = await ad.snapshot(); await pd.load(MAIN, String(a.text)); const after = await ad.snapshot(); undo.push({ before, after }); redo.length = 0; return { ok: true, ...summary(await pd.graph(MAIN)) }; },
    pd_undo: async () => { const s = undo.pop(); if (!s) return { ok: false, why: '되돌릴 것 없음' }; await ad.restore(s.before); redo.push(s); return { ok: true, exact: ad.sameSnapshot(await ad.snapshot(), s.before) }; },
    pd_redo: async () => { const s = redo.pop(); if (!s) return { ok: false, why: '다시 할 것 없음' }; await ad.restore(s.after); undo.push(s); return { ok: true, exact: ad.sameSnapshot(await ad.snapshot(), s.after) }; },
    pd_read_array: async (a) => { const v = await pd.array(String(a.name)); return { name: a.name, length: v.length, min: Math.min(...v), max: Math.max(...v), head: v.slice(0, a.head ?? 8) }; },
    pd_set_value: async (a) => { await pd.setFloat(String(a.receiver), Number(a.value)); return { ok: true }; },
    pd_log: async () => ({ text: (await pd.log()).slice(-8000) }),
    pd_ext_search: async (a) => extGen().search(String(a.query ?? '')),
    pd_ext_build: async (a) => { const r = extGen().build(a.spec ? { spec: a.spec } : { source: a.source, name: a.name }, { dryRun: a.dryRun !== false }); if (r.source && r.source.length > 6000) r.source = `${r.source.slice(0, 6000)}\n/* …(잘림) */`; return r; },
    pd_ext_verify: async (a) => extGen().verify(String(a.name), String(a.hash), { patch: String(a.patch), spec: a.spec }),
    pd_ext_approve: async (a) => extGen().approvalStatus(String(a.name), String(a.hash)),
    pd_render_check: (a) => renderCheck(pd, a, { MAIN, cli: opts.dsptestCli }),
    pd_port_maxpat_preview: (a) => handlers.pd_port_maxpat({ maxpat: a.maxpat, order: a.order, libs: a.libs }),
    pd_port_maxpat: async (a) => {
      const r = portMaxpat(String(a.maxpat ?? ''), { order: a.order, libs: a.libs });
      if (!r.ok) return r;
      // SEMPORT-04: 쓴 규칙의 기록(조건·반례·근거) + 지금 엔진 판이 근거 판과 다르면 '다시 잴 것'
      const engine = 'Pure Data 0.56.5';
      const rules = (r.report.semantic.rules ?? []).map((x) => ({ id: x.id, level: x.level, conditions: x.conditions, counterexamples: x.counterexamples, evidence: x.evidence ? { tests: x.evidence.tests, checked_at: x.evidence.checked_at, grade: x.evidence.grade } : undefined,
        revalidate: x.missing ? 'rule not recorded' : (x.evidence?.engine?.includes(engine) ? (x.revalidate_on ?? []) : [`engine differs: evidence ${x.evidence?.engine} vs now ${engine}`, ...(x.revalidate_on ?? [])]) }));
      const out = { ok: true, semantic: r.semantic, rules, unconverted: r.report.unconverted.slice(0, 40), droppedCords: r.report.dropped_cords.slice(0, 40),
        eventOrder: r.report.event_order.slice(0, 40), pairedCords: (r.report.paired_cords ?? []).length, needsDeclare: r.report.needs_declare, warnings: r.report.warnings.length };
      if (!a.apply) return { ...out, applied: false, pd: r.pd.length <= 60000 ? r.pd : undefined, pdBytes: r.pd.length };
      const t = await tx(r.ops);
      if (!t.ok) return { ...out, ok: false, applied: false, why: '사전 검사에서 거절(못 옮긴 자리 상자 max/… 또는 엔진이 못 만드는 상자) — 그대로 넣지 않음. 미지원 항목을 Pd로 직접 다시 짓거나 apply 없이 글을 받아 고친 뒤 pd_restore_patch', tx: t };
      return { ...out, applied: true, tx: t, after: summary(await pd.graph(MAIN)) };
    },
  };
  async function callTool(name, args) {
    const h = handlers[name]; if (!h) return { isError: true, text: `모르는 도구 ${name}` };
    try { const r = await h(unwrap(args)); return { isError: r && r.ok === false, text: JSON.stringify(r) }; } catch (e) { return { isError: true, text: String(e.message || e) }; }
  }
  return { tools: TOOLS.map(([name, description, inputSchema]) => ({ name, description, inputSchema })), callTool, pd, adapter: ad, close: () => pd.close() };
}

function serveStdio() {
  const srv = createServer();
  const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
  let chain = Promise.resolve(); // 요청을 받은 순서대로 하나씩(앞 거래가 끝난 뒤 다음 조회 — 엔진 상태가 섞이지 않게)
  readline.createInterface({ input: process.stdin }).on('line', (line) => { chain = chain.then(() => handle(line)).catch(() => {}); })
    .on('close', () => { chain.finally(() => srv.close().finally(() => process.exit(0))); });
  async function handle(line) {
    let m; try { m = JSON.parse(line); } catch { return; }
    const { id, method, params } = m;
    if (id === undefined) return; // 알림
    if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'renat-pd', version: '1' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: srv.tools } });
    if (method === 'tools/call') { const r = await srv.callTool(params?.name, params?.arguments); return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: r.text }], isError: !!r.isError } }); }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `no method ${method}` } });
  }
}

if (require.main === module) serveStdio();
module.exports = { portMaxpat, createServer, TOOLS };
