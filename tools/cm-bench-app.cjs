'use strict';
/**
 * CODE-MODE-OPTIMIZATION-01 벤치(2차 CMO) — Renat Table 작품(시험 사본)과 Max 실앱 연결을 벤치 한 회에 붙이는 곳.
 * 문서: docs/working/CODE_MODE_CM07_BENCH_20261125.md '2차(CMO)' 절.
 *
 * Renat 작품: 앱의 진짜 문서 저장소(app/src/model/history.ts createDocumentStore + seed.ts 시작 작품) — 화면 없이 Node가 TS를 그대로 읽음(Node 22.18+ 타입 지우기).
 *   - A(직접 MCP)의 app_read_work·app_apply_steps 답 = 앱 ai-live-work.ts answerWork의 read·apply와 **같은 함수**(describeGraph·planFromAI·store.dispatch)를 여기서 부름.
 *     ai-live-work.ts 자체는 화면 모듈(wasm·blend-client)을 끌어와 Node에서 못 읽어 그 두 갈래만 옮겨 씀(ASSUMPTION CMO-BENCH-APP-WORK — 검사·적용 함수는 같음, 진행 표시만 없음).
 *   - Code Mode(C+·H)의 app.graph.* = 앱 cm-work.ts answerCm(cm-revision·cm-read·cm-preview — 후보는 작품 밖) 그대로. **cm-commit은 하네스가 부르지 않음**(사람 채택 몫).
 *   사용자 작품 아님: 매 회 새 시작 작품(seed) — 디스크에 안 씀.
 * Max: 사람 PC에서 Max 9 + creative_workstation_max_mcp.maxpat(에이전트 127.0.0.1:5002)이 켜져 있을 때만. 앱과 같은 허브(desktop/mcp-hub.cjs → integrations/mcp_hub.py →
 *   maxmsp-mcp server.py)와 같은 ai-mcp 정책(cwai_ varname · 이번에 더한 것만 고침). 없으면 과제를 **blocked**(가짜 Max로 바꾸지 않음).
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'app', 'src');
const imp = (rel) => import(pathToFileURL(path.join(SRC, rel)).href);

let shimmed = false;
function shim() { // cm-create.test.cjs와 같은 최소 화면 흉내(저장소 모듈이 window·localStorage를 봄)
  if (shimmed) return; shimmed = true;
  const mem = new Map();
  if (!globalThis.localStorage) globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  if (!globalThis.window) globalThis.window = globalThis;
}

/** 새 시험 작품 하나. 답: { store, work:{ask}(A용 직접 길), cm:{ask}(Code Mode 후보 길), nodes(), read(), baseNodes } */
async function openWork() {
  shim();
  const [{ createDocumentStore }, { createSeedProject }, plan, cmw, ex] = await Promise.all([imp('model/history.ts'), imp('model/seed.ts'), imp('loop/ai-plan.ts'), imp('app/cm-work.ts'), imp('model/expr.ts')]);
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  let calls = 0;
  const failureText = (o) => (o.failures ?? o.problems.map((text) => ({ text }))).slice(0, 12).map((f) => `${f.text}${f.fix ? ` (고칠 길: ${f.fix})` : ''}`).join('\n');
  // ai-live-work.ts answerWork의 ready·read·apply와 같은 함수(위 ASSUMPTION)
  const answerWork = (q) => {
    if (q.op === 'ready') return { ok: true, text: '첫 짓기 중(벤치 시험 작품)' };
    const now = store.getCommittedState();
    if (q.op === 'read') return { ok: true, text: JSON.stringify(plan.describeGraph(now.document)).slice(0, 150000) };
    if (q.op !== 'apply') return { ok: false, error: `벤치 작품은 ${q.op}을(를) 하지 않아요(read·apply만)` };
    if (!Array.isArray(q.steps) || !q.steps.length) return { ok: false, error: 'steps: 1~64개 배열이 필요해요' };
    const o = plan.planFromAI(JSON.stringify({ steps: q.steps }), now);
    if (!o.ok) return { ok: false, error: `안 넣었어요(작품 그대로):\n${failureText(o)}` };
    const r = store.dispatch({ ...structuredClone(o.proposal.transaction), label: `AI가 짓는 중(바로 넣음) · ${o.summary}` });
    if (!r.ok) return { ok: false, error: `안 넣었어요(작품 그대로): ${r.error.message}` };
    calls++;
    const added = o.ops.filter((x) => x.type === 'node.add').map((x) => x.args.node.id);
    const alias = {}; let k = 0;
    for (const st of q.steps) if (st && typeof st === 'object' && 'add' in st) { const id = added[k++]; if (typeof st.as === 'string' && id) alias[`$${st.as}`] = id; }
    return { ok: true, text: `넣었어요(실행 취소 한 칸) · ${o.summary}${Object.keys(alias).length ? `\n새 노드 id: ${JSON.stringify(alias)}` : ''}` };
  };
  const nodes = () => store.getSnapshot().document.composition.nodes;
  let commits = 0;
  return {
    store,
    work: { ask: async (q) => answerWork(q) },
    cm: { ask: async (q) => { if (q && q.op === 'cm-commit') commits++; return cmw.answerCm(q); } }, // 채택(cm-commit)은 하네스가 안 부름 — 세어서 0인지 기록
    commits: () => commits, applied: () => calls,
    nodes, baseNodes: Object.keys(nodes()),
    /** 판정: 작품의 식 노드 [{id,label,source}] */
    exprNodes: () => Object.values(nodes()).filter((n) => n.code && n.code.lang === 'expr').map((n) => ({ id: n.id, label: n.label || '', source: String(n.code.source) })),
    /** 후보 단계(작품 밖)를 같은 검사로 돌려 본 결과 — Code Mode 후보 판정용(작품은 그대로) */
    previewSteps: async (steps) => cmw.answerCm({ op: 'cm-preview', steps }),
    runExpr: ex.runExpr,
    revision: () => store.getCommittedState().revision,
  };
}

/**
 * Max 실앱 붙이기 시도(사람 PC). 답: { ok:true, hub, ensure, close } | { ok:false, why }.
 * 하는 일: Max MCP 에이전트 포트(5002)가 열려 있나 → 앱과 같은 허브를 띄워 max 도구 목록을 받음. 아무것도 설치·실행하지 않음(허브는 PC에 이미 있는 uv·서버 폴더).
 */
async function openMax({ timeoutMs = 15000 } = {}) {
  let agent;
  try { agent = require(path.join(ROOT, 'desktop', 'max-agent.cjs')); } catch (e) { return { ok: false, why: `max-agent.cjs를 못 읽음: ${e.message}` }; }
  const open = await agent.waitPort(agent.AGENT_PORT || 5002, Math.min(timeoutMs, 5000)).catch(() => false);
  if (!open) return { ok: false, why: 'Max MCP 에이전트(127.0.0.1:5002)가 안 열려 있음 — Max 9에 creative_workstation_max_mcp.maxpat이 열려 있지 않음(실앱 없음 → blocked)' };
  const { createHub } = require(path.join(ROOT, 'desktop', 'mcp-hub.cjs'));
  const hub = createHub();
  const l = await hub.request({ server: 'max', list: true, schema: true }, 60000).catch((e) => ({ ok: false, error: e.message }));
  if (!l || !l.ok) { hub.stop(); return { ok: false, why: `Max 도구 목록을 못 받음: ${String((l && l.error) || '답 없음').slice(0, 300)}` }; }
  return { ok: true, hub: (body, ms) => hub.request(body, ms), ensure: async (t) => (t === 'max' ? { ok: true } : { ok: false, detail: `${t}: 벤치는 Max만 붙임` }), tools: l.tools || [], close: () => hub.stop() };
}

/** Max 판정 읽기: 읽기 도구(get_*) 가운데 인자 없이 부를 수 있는 것의 답 글을 모음(계측 밖). PC에서 처음 도는 코드 — 도구 이름은 서버 목록에서 고름 */
async function maxReadAll(max) {
  const out = [];
  for (const t of max.tools.filter((n) => /^get_/.test(n)).slice(0, 6)) {
    const r = await max.hub({ server: 'max', tool: t, args: {}, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
    out.push({ tool: t, ok: !!(r && r.ok && !r.isError), text: String((r && (r.text || r.error)) || '').slice(0, 200000) });
  }
  return out;
}

const fileExists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
module.exports = { openWork, openMax, maxReadAll, fileExists, SRC };
