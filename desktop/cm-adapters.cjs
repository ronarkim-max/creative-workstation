'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-04 — Pd·TD·Max 어댑터를 broker·registry에 잇는 곳(설계 5절 · 9절 CM-04 "앱별 기존 기능 동등성 · fake와 real 구분 · 검증된 길만").
 *
 * 무엇이 어디 있나(정직하게 — 여기서 새로 만든 것과 이미 있던 것):
 *  - 앱 'cw' MCP 길(ai-mcp.cjs)의 Pd·TD·Max 도구는 **이미 CM-01 BUILTIN·무리 규칙**(cm-registry.cjs)에 있다: td.network.build(td_build — 검토된 틀 + 선언형만,
 *    임의 Python 없음) · td.mcp.<읽기> · max.object.add·connect·set_(값)·remove · max.signal.check · max.mcp.<읽기> · pd.canvas.read · pd.patch.apply/code · pd.mcp.*.
 *    route = mcp(= ai-mcp의 같은 call — 직접 길과 한 함수). 여기서는 그것들의 소유권·rollback·thread를 고치지 않고 시험으로 동등성만 묶는다(cm-adapters.test.cjs).
 *  - **새로**: 따로 도는 Pd 엔진(pd-mcp-server.cjs — 진짜 Pd C 엔진 pd-serve, Claude Code가 직접 붙이는 길)의 도구를 `pd.engine.*`로 등록한다.
 *    연결 조건 = 등록(아래 표) ∩ 그 서버가 실제로 가진 도구(av.pdEngine.tools — createServer의 목록, 서버가 광고한 schema가 아니라 이 표의 schema를 씀).
 *    route = native: 그 서버의 `callTool`(직접 MCP 길과 **같은 함수**) — 인자 검사·사전 검사·되돌리기 기록이 한 곳. 정책 = 그 서버 자신(cap.policy 'server').
 *
 * effect·rollback·thread(설계 3절 Capability):
 *  - 읽기: graph·state·save·array·probe(패치 안 바뀜 — 엔진에서 미리 만들어 보고 지움)·render_check(**사본**을 새 pd-serve 프로세스에서 — 조작 중인 패치 안 바뀜) ·
 *    log(ASSUMPTION CM04-LOG-READ: Pd 콘솔 버퍼를 읽고 **비움** — 패치·소리는 안 바뀌어 read로 둠. 두 번 읽으면 두 번째는 빈 글).
 *  - 쓰기: apply·code = patch-control 거래(사전 검사 → 적용 → 전후 비교 → 실패 시 snapshot 복원, rollback.exact) · 성공한 거래는 서버 메모리 undo 칸(pd_undo).
 *    rollback 'snapshot'. 실패 뒤 복원이 정확하지 않으면(예외) broker가 unknown(readback 필요).
 *  - thread 'worker': pd-serve는 앱 주 스레드·오디오 콜백 밖의 따로 된 프로세스이고, 서버가 부름을 받은 차례대로 하나씩 처리.
 */
const C = require('./cm-contract.cjs');

const ANY = Object.freeze({ type: 'object' });
const OUT = Object.freeze({ type: ['object', 'array', 'string', 'number', 'null'] });
const int = { type: 'integer' }, str = { type: 'string' };
const eng = (o) => Object.freeze({ version: '1.0.0', app: 'pd', routes: ['native'], via: 'pdEngine', policy: 'server', thread: 'worker', outputSchema: OUT, provenance: 'builtin', limits: { timeoutMs: 60000, maxBytes: 1 << 20 }, ...o });

/** pd-mcp-server 도구 → capability(이 표에 있는 것만 · 서버 목록에 있어야 연결됨) */
const PD_ENGINE_CAPS = Object.freeze([
  eng({ id: 'pd.engine.graph', tool: 'pd_get_graph', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', inputSchema: { type: 'object', properties: { canvas: str, limit: { type: 'integer', minimum: 1, maximum: 20000 } } }, description: '진짜 Pd 엔진(pd-serve) 캔버스 구조 전체 — 상자 class·신호 입출구·하위 패치·연결' }),
  eng({ id: 'pd.engine.state', tool: 'pd_get_state', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', inputSchema: { type: 'object', properties: { canvas: str } }, description: '구조 요약(상자 수·연결 수·못 만든 상자)' }),
  eng({ id: 'pd.engine.save', tool: 'pd_save_patch', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', inputSchema: { type: 'object', properties: { canvas: str } }, description: 'Pd가 .pd 파일에 쓰는 그 저장 글(파일은 안 씀)' }),
  eng({ id: 'pd.engine.array', tool: 'pd_read_array', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', inputSchema: { type: 'object', properties: { name: { type: 'string', minLength: 1, maxLength: 200 }, head: { type: 'integer', minimum: 0, maximum: 4096 } }, required: ['name'] }, description: '배열 값 요약(길이·최소·최대·앞 몇 개)' }),
  eng({ id: 'pd.engine.probe', tool: 'pd_probe_object', effect: 'read', ownership: 'pd:engine-main', rollback: 'none', inputSchema: { type: 'object', properties: { text: { type: 'string', minLength: 1, maxLength: 2000 } }, required: ['text'] }, description: '상자를 엔진에서 미리 만들어 입출구·신호 여부 확인(패치는 안 바뀜)' }),
  eng({ id: 'pd.engine.log', tool: 'pd_log', effect: 'read', ownership: 'pd:engine-console', rollback: 'none', inputSchema: { type: 'object', properties: {} }, description: 'Pd 콘솔 글(오류 포함) — 읽으면 버퍼가 비워짐(패치·소리는 안 바뀜)' }),
  eng({ id: 'pd.engine.render_check', tool: 'pd_render_check', effect: 'read', ownership: 'pd:engine-copy', rollback: 'none', limits: { timeoutMs: 130000, maxBytes: 1 << 20 }, inputSchema: { type: 'object', properties: { patch: { type: 'string', maxLength: 4000000 }, seconds: { type: 'number' }, spec: { type: ['object', 'array'] }, probes: { type: 'array', maxItems: 16 }, engine: { type: 'string', enum: ['auto', 'native', 'wasm'] }, timeoutMs: { type: 'integer', minimum: 1, maximum: 120000 } }, required: ['spec'] }, description: '소리 판정: 지금 캔버스 사본(또는 준 패치)을 새 Pd 프로세스에서 오프라인으로 그려 의도 명세 checks로 판정 — 판정·측정값·이유만' }),
  eng({ id: 'pd.engine.apply', tool: 'pd_apply', effect: 'write-owned', ownership: 'pd:engine-main-tx', rollback: 'snapshot', inputSchema: { type: 'object', properties: { ops: { type: 'array', minItems: 1, maxItems: 20000, items: { type: 'object' } }, dryRun: { type: 'boolean' }, verbose: { type: 'boolean' } }, required: ['ops'] }, description: 'patch-control 거래 하나(사전 검사 → 적용 → 전후 비교 → 실패 시 복원) · dryRun = 미리 보기 · 성공은 실행 취소 한 칸' }),
  eng({ id: 'pd.engine.code', tool: 'pd_run_code', effect: 'write-owned', ownership: 'pd:engine-main-tx', rollback: 'snapshot', inputSchema: { type: 'object', properties: { code: { type: 'string', minLength: 1, maxLength: 200000 }, dryRun: { type: 'boolean' } }, required: ['code'] }, description: 'Pd Code Mode: JS(격리 QuickJS worker) → 연산 목록 → 같은 거래' }),
  // AI-EXT-01 SEMPORT-03 · 총괄 11-25 허락: Max 패치 → Pd 이식(maxpat2pd 의미 규칙) — 미리 보기는 캔버스를 안 바꿈(read), 넣기는 같은 거래(사전 검사 · 못 옮긴 자리가 있으면 통째로 거절 · pd_undo)
  eng({ id: 'pd.engine.port_preview', tool: 'pd_port_maxpat_preview', effect: 'read', ownership: 'pd:engine-copy', rollback: 'none', inputSchema: { type: 'object', properties: { maxpat: { type: 'string', minLength: 1, maxLength: 4000000 }, order: { type: 'string', enum: ['max', 'none'] }, libs: { type: 'string', maxLength: 64 } }, required: ['maxpat'] }, description: 'Max 패치(.maxpat 글)를 Pd로 옮긴 미리 보기 — 의미 계약(의미 보존·조건부 동등·근사·미지원 + 이유) · 못 옮긴 상자 · 쓴 규칙의 조건·반례·근거 · Pd 글. 캔버스는 안 바뀜' }),
  eng({ id: 'pd.engine.port_apply', tool: 'pd_port_maxpat', effect: 'write-owned', ownership: 'pd:engine-main-tx', rollback: 'snapshot', inputSchema: { type: 'object', properties: { maxpat: { type: 'string', minLength: 1, maxLength: 4000000 }, apply: { const: true }, order: { type: 'string', enum: ['max', 'none'] }, libs: { type: 'string', maxLength: 64 } }, required: ['maxpat', 'apply'] }, description: 'Max 패치를 Pd로 옮겨 지금 캔버스에 거래 하나로 넣음(사전 검사 — 못 옮긴 자리 상자가 있으면 통째로 거절 · pd_undo 한 번). 답에 의미 계약' }),
]);

/** pd-mcp-server(createServer 결과)를 broker native route로 — 직접 MCP 길(serveStdio → callTool)과 같은 함수 */
function pdEngineRoute({ server }) {
  return {
    available: (cap) => (cap.via !== 'pdEngine' ? 'Pd 엔진 길이 아닌 capability' : server ? true : 'Pd 엔진 서버가 없어요'),
    exec: async (cap, args) => C.fromLegacy(null, 'native', await server.callTool(cap.tool, args)),
  };
}

/** 그 서버의 연결 상태(av 조각) — 도구 목록은 서버 실제 목록 */
const pdEngineAv = (server) => ({ ok: !!server, tools: server ? server.tools.map((t) => t.name) : [] });

/** registry에 pd.engine.* 등록(앱 정본 — register 모양 검사 통과해야) */
function registerPdEngine(registry) {
  const bad = [];
  for (const c of PD_ENGINE_CAPS) { const r = registry.register(c); if (!r.ok) bad.push(`${c.id}: ${r.errors.join(' · ')}`); }
  return bad;
}

/**
 * 따로 도는 Pd 엔진용 broker 하나(기본 꺼짐 — 부르는 곳이 만들 때만). 직접 길과 같은 서버 객체를 씀.
 * @param {{server: ReturnType<import('./pd-mcp-server.cjs').createServer>, extra?: object}} o
 */
const engineIds = new WeakMap(); let engineSeq = 0;
/** 엔진 하나 = 자원 하나('pd:engine:<id>') — 다른 pd-serve(독립 복제본)는 다른 자원이라 병렬 */
const engineResource = (server) => { if (!engineIds.has(server)) engineIds.set(server, `e${++engineSeq}`); return `pd:engine:${engineIds.get(server)}`; };
function createPdEngineBroker({ server, registry = null, journal = null, now, revision = false, locks, lockWaitMs, unknownRevision, callTimeoutMs } = {}) {
  const { createRegistry } = require('./cm-registry.cjs');
  const { createJournal } = require('./cm-journal.cjs');
  const { createBroker } = require('./cm-broker.cjs');
  const reg = registry || createRegistry({ builtin: [] });
  const bad = registerPdEngine(reg);
  if (bad.length) throw new Error(`pd.engine 등록 실패: ${bad.join(' / ')}`);
  // CM-05: revision = 저장 글 지문(cm-reconcile pdEngineRevision) · lock 자원 = 이 엔진 하나. revision:false면 CM-04 그대로(검사 안 함)
  const rev = revision ? require('./cm-reconcile.cjs').pdEngineRevision(server) : null;
  const res = engineResource(server);
  const opt = (k, v) => (v !== undefined ? { [k]: v } : {});
  const b = createBroker({ registry: reg, journal: journal || createJournal(), routes: { native: pdEngineRoute({ server }) }, av: () => ({ pdEngine: pdEngineAv(server) }), ...(now ? { now } : {}),
    ...(rev ? { revisionOf: async (a) => (a === 'pd' ? rev.revision() : a === '*' ? '' : null) } : {}),
    resourceOf: (cap) => (cap.effect !== 'read' && cap.via === 'pdEngine' ? res : null), ...opt('locks', locks), ...opt('lockWaitMs', lockWaitMs), ...opt('unknownRevision', unknownRevision), ...opt('callTimeoutMs', callTimeoutMs) });
  return Object.assign(b, { resource: res, compensate: rev ? { pd: rev.compensate } : {} });
}

module.exports = { PD_ENGINE_CAPS, pdEngineRoute, pdEngineAv, registerPdEngine, createPdEngineBroker, engineResource };
