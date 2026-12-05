'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-05 — 앱별 revision 공급자 · 취소/시간 초과/worker crash 뒤 reconcile(설계 4절 끝 · 7절 상태 기계 Reconciling → RolledBack | Blocked).
 *
 * revision(쓰기 전 "사람·다른 실행이 그새 고쳤나"를 보는 지문) — 읽을 수 있는 만큼만, 못 읽으면 null(= 모름, broker가 warn/block):
 *  - blender: 사이드카 'mcp log' 장면 지문(cm-run-tx.cjs — 이미 있음)
 *  - app(작품): 화면 cm-revision(cm-run-tx.cjs — 이미 있음)
 *  - pd 엔진(pd-serve 하나): `pd_save_patch` 저장 글의 sha256 — Pd가 .pd 파일에 쓰는 그 글(상자·인자·좌표·연결 전부). 아래 pdEngineRevision
 *  - td·max: 허브의 읽기 도구 답 글의 sha256(hubRevision — 읽기 함수를 주는 곳만). TD 네트워크·Max 패처 전체를 다 담는지는 그 서버 읽기 도구에 달림
 *    → 그 한계를 이름에 적음('h:' = 허브 읽기 지문). 읽기 도구가 없으면 null(모름).
 *
 * reconcile(runId): 진행 중(시간 넘은) 쓰기가 끝나기를 기다린 뒤, 이 run이 쓴 앱마다
 *   지금 revision = run 시작 baseline → 되돌릴 것 없음(rolled-back)
 *   지금 ≠ 이 run 마지막 쓰기 뒤 revision → 남(사람·다른 길)이 섞임 → **덮지 않음**(blocked/UNKNOWN)
 *   지금 = 이 run 마지막 쓰기 뒤 → 그 앱 보상(compensate)으로 baseline에 → 다시 읽어 = baseline이면 rolled-back, 아니면 blocked
 *   지금을 못 읽음 · 보상 없음 · 진행 중이 안 끝남 → blocked
 * 자동 재시도 없음(보낸 쓰기를 다시 보내지 않음 — 되돌리기만). blocked면 lock을 놓지 않는다(그 위에 다른 쓰기가 섞이지 않게 — 사람이 확인 뒤 releaseLocks).
 * 디스크에 안 씀(Pd baseline 글은 메모리 — 시작 때 지문과 짝).
 */
const crypto = require('node:crypto');
const sha = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 24);

/** 따로 도는 Pd 엔진 하나(pd-mcp-server createServer) → revision 공급자 + 보상(시작 때 저장 글로 정확히 되돌림) */
function pdEngineRevision(server, { keep = 32 } = {}) {
  const texts = new Map(); // 지문 → 저장 글(되돌리기용, 최근 keep개)
  async function revision() {
    const r = await server.callTool('pd_save_patch', {});
    if (!r || r.isError || typeof r.text !== 'string') return null;
    let t = r.text; try { const j = JSON.parse(t); if (j && typeof j.text === 'string') t = j.text; } catch { /* 글 그대로 */ }
    const h = `p:${sha(t)}`;
    if (!texts.has(h)) { texts.set(h, t); while (texts.size > keep) texts.delete(texts.keys().next().value); }
    return h;
  }
  /** baseline 지문의 글로 엔진 패치를 되돌림(서버의 기존 pd_restore_patch — 사람 실행 취소 칸에도 한 칸으로 남음) */
  async function compensate({ base }) {
    const text = texts.get(base);
    if (text === undefined) return { ok: false, detail: 'baseline 글을 갖고 있지 않아요(되돌리지 않음)' };
    const r = await server.callTool('pd_restore_patch', { text });
    return r && !r.isError ? { ok: true, detail: 'pd_restore_patch(baseline 저장 글)' } : { ok: false, detail: String((r && r.text) || '답 없음').slice(0, 200) };
  }
  return { revision, compensate };
}

/** 허브 읽기 도구 답으로 지문(td·max) — read()가 없거나 실패하면 null(모름) */
const hubRevision = (read) => async () => {
  if (typeof read !== 'function') return null;
  try { const t = await read(); return typeof t === 'string' && t ? `h:${sha(t)}` : null; } catch { return null; }
};

/** 앱 → 공급자 표로 broker revisionOf 하나. 없는 앱 = null(모름). '*' = run 기준(없으면 '') */
function makeRevisionOf(map = {}) {
  return async (a) => {
    const f = map[a];
    if (typeof f !== 'function') return a === '*' ? '' : null;
    try { const v = await f(); return v == null ? (a === '*' ? '' : null) : String(v); } catch { return a === '*' ? '' : null; }
  };
}

/**
 * @param {{ broker: object, runId: string, compensate?: Record<string, (ctx: {runId: string, app: string, base: string, known: string, cur: string}) => Promise<{ok: boolean, detail?: string}>>, settleMs?: number, journal?: object }} o
 * @returns {Promise<{ state: 'rolled-back'|'blocked', apps: Record<string, {status: string, detail: string, readback?: string|null}>, pending?: number }>}
 */
async function reconcile({ broker, runId, compensate = {}, settleMs = 30000, journal = null }) {
  const st = await broker.settled(runId, settleMs);
  const note = (o) => { if (journal && journal.note) journal.note(runId, { kind: 'reconcile', ...o }); };
  if (!st.settled) { const out = { state: 'blocked', apps: {}, pending: st.pending, detail: `시간 넘은 쓰기 ${st.pending}개가 아직 안 끝남 — 되돌리지 않음(lock 잡은 채)` }; note(out); return out; }
  const info = broker.runInfo(runId);
  const j = broker.inspect(runId) || { calls: [] };
  if (!info || !broker.revisionOf) { const out = { state: 'blocked', apps: {}, detail: 'revision 공급자가 없어 지금 상태를 확인 못 함' }; note(out); return out; }
  const wrote = [...new Set(j.calls.filter((c) => c.effect && c.effect !== 'read' && ['ok', 'unknown', 'sent', 'failed'].includes(c.status)).map((c) => c.app))];
  const apps = {};
  for (const app of wrote) {
    const base = info.base[app] || '', known = info.known[app] || '';
    const cur = await broker.revisionOf(app);
    if (cur === null || !base) { apps[app] = { status: 'unknown', detail: `${app}의 지금 상태(또는 시작 상태)를 읽을 수 없어요 — 되돌렸는지 몰라요`, readback: cur }; continue; }
    if (cur === base) { apps[app] = { status: 'rolled-back', detail: '지금 = 시작 상태(남은 변경 없음)', readback: cur }; continue; }
    if (cur !== known) { apps[app] = { status: 'unknown', detail: `이 run 마지막 쓰기 뒤에 ${app}이(가) 또 바뀜(사람·다른 길) — 덮지 않음`, readback: cur }; continue; }
    const comp = compensate[app];
    if (typeof comp !== 'function') { apps[app] = { status: 'unknown', detail: `${app} 되돌리기 방법이 없어요 — 이 run 변경이 남아 있음`, readback: cur }; continue; }
    let c; try { c = await comp({ runId, app, base, known, cur }); } catch (e) { c = { ok: false, detail: e.message }; }
    const back = await broker.revisionOf(app);
    apps[app] = back === base ? { status: 'rolled-back', detail: `되돌림(${c && c.detail}) · readback = 시작 상태`, readback: back } : { status: 'unknown', detail: `되돌림을 확인 못 함(${(c && c.detail) || ''})`, readback: back };
  }
  const state = Object.values(apps).every((a) => a.status === 'rolled-back') ? 'rolled-back' : 'blocked';
  const out = { state, apps };
  note(out);
  if (state === 'rolled-back') broker.releaseLocks(runId);
  return out;
}

/**
 * 프로그램 하나를 격리 worker에서 broker 위로(따로 도는 엔진 등 — 앱 'cw' Blender+작품은 cm-run-tx의 미리 보기 길).
 * 끝: worker ok · 결과 모르는 쓰기 없음 → 'done'(쓰기는 그 엔진에 남음 — 엔진 자신의 실행 취소 칸).
 *     worker 실패(throw·cpu·wall-timeout·취소·crash) 또는 결과 모르는 쓰기 → broker.cancel → reconcile → 'rolled-back' | 'blocked'.
 */
function createRunner({ broker, sandbox, compensate = {}, settleMs = 30000, journal = broker && broker.journal }) {
  const live = new Map(); // runId → { cancelled }
  const sdk = (runId) => async (method, p, ctx) => {
    if (ctx.runId !== runId) throw Object.assign(new Error('다른 실행의 부름'), { code: 'run-unknown' });
    if (method === 'tools.call') return broker.call(runId, String(p && p.id), p && p.args && typeof p.args === 'object' && !Array.isArray(p.args) ? p.args : {});
    if (method === 'capabilities.search') return broker.search(String((p && p.query) || ''), { runId, app: p && p.app, limit: Math.min(50, Number(p && p.limit) || 20) });
    if (method === 'capabilities.describe') return broker.describe(Array.isArray(p && p.ids) ? p.ids.slice(0, 20) : [], { runId });
    if (method === 'artifacts.read') { const a = broker.readArtifact(runId, String(p && p.handle), (p && p.range) || {}); if (!a.ok) throw Object.assign(new Error(a.detail), { code: a.code }); return a; }
    if (method === 'project.inspect') return { runId };
    throw Object.assign(new Error('모르는 SDK'), { code: 'unknown-method' });
  };
  async function run({ code, intent = '', apps, capabilities, limits, lock = true }) {
    const ctx = await broker.createRun({ intent, apps, capabilities, limits, lock });
    if (!ctx || !ctx.runId) return { state: 'rejected', ...ctx };
    const me = { cancelled: null }; live.set(ctx.runId, me);
    const w = await sandbox.run({ runId: ctx.runId, code, handle: sdk(ctx.runId) });
    live.delete(ctx.runId);
    if (journal) require('./cm-route.cjs').noteRunRoute(journal, ctx.runId, 'code-mode', { status: w.status === 'ok' ? 'ok' : 'failed' }); // CM-05 + CMO 4절: 고른 길·맞는 길·이유 + worker 결과
    const calls = (broker.inspect(ctx.runId) || { calls: [] }).calls;
    const bad = calls.find((c) => c.effect && c.effect !== 'read' && (c.status === 'unknown' || c.status === 'sent'));
    if (w.status === 'ok' && !bad && !me.cancelled) { broker.endRun(ctx.runId); return { runId: ctx.runId, state: 'done', worker: w }; }
    const why = me.cancelled || (bad ? `쓰기 ${bad.capability} 결과 모름(${bad.error ? bad.error.code : bad.status})` : `worker ${w.status}: ${w.error && w.error.code}`);
    broker.cancel(ctx.runId, why);
    const rec = await reconcile({ broker, runId: ctx.runId, compensate, settleMs, journal });
    broker.endRun(ctx.runId, { keepLocks: rec.state !== 'rolled-back' });
    return { runId: ctx.runId, state: rec.state, why, worker: w, reconcile: rec };
  }
  /** 사람·호스트 취소: worker 강제 종료 + 그 뒤 call 거절 → run()이 reconcile */
  function cancel(runId, reason = '취소') {
    const me = live.get(runId); if (!me) return { ok: false, detail: '달리는 run이 아니에요' };
    me.cancelled = String(reason).slice(0, 200); broker.cancel(runId, me.cancelled); sandbox.cancel(runId);
    return { ok: true };
  }
  return { run, cancel };
}

module.exports = { pdEngineRevision, hubRevision, makeRevisionOf, reconcile, createRunner };
