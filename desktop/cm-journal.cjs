'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-01 — 실행 기록(runId/callId journal · 설계 3절 끝 · 7절 "실행 기록").
 * 동시 실행이 서로 덮지 않게 run마다 자기 칸(Map) · callId = `<runId>.<차례>` (run 안에서 하나씩 늘어남 → 겹침 없음).
 * 쓰기 call은 **보내기 전에** 기록을 남기고(call), 답이 오면 그 줄을 채운다(settle) — 프로세스가 중간에 죽어도 '보냄 · 답 없음'이 남는 순서.
 * 남기는 것: capability id·버전·route(+고른 이유)·effect·인자 요약(바이트·해시·칸 이름 — 인자 전문·비밀은 안 남김)·대상·상태·오류 코드·시간.
 * 메모리만(디스크에 안 씀 — 영속은 CM-05에서 정할 것 · responsibility.test.ts DESKTOP_WRITES 대상 아님).
 * legacy `last()`: 옛 'global last 하나' 대신 **마지막으로 끝난 run**(없으면 마지막으로 시작한 run)의 읽기 뷰 — 다른 run을 덮지 않음.
 */

function createJournal({ now = Date.now, maxRuns = 50, maxCallsPerRun = 2000 } = {}) {
  const runs = new Map(); // runId → { ctx, meta, state, started, ended, calls: [], seq }
  const order = []; // 시작 순
  let lastEnded = null;
  const orphans = { count: 0, last: null }; // 모르는 runId로 온 call(위조·끝나 지워진 run) — 어느 run에도 섞지 않음

  function begin(ctx, meta = {}) {
    if (runs.has(ctx.runId)) throw new Error(`이미 있는 runId: ${ctx.runId}`);
    runs.set(ctx.runId, { ctx: { ...ctx }, meta: { ...meta }, state: 'running', started: now(), ended: null, calls: [], seq: 0, notes: [] });
    order.push(ctx.runId);
    while (order.length > maxRuns) { // 오래된 끝난 run부터 비움(달리는 run은 안 지움)
      const i = order.findIndex((id) => runs.get(id).state !== 'running');
      if (i < 0) break;
      const [id] = order.splice(i, 1); runs.delete(id); if (lastEnded === id) lastEnded = null;
    }
  }
  /** 보내기 전 한 줄 — callId 돌려줌(모르는 run이면 null) */
  function call(runId, entry) {
    const r = runs.get(runId);
    if (!r) { orphans.count++; orphans.last = { at: now(), capability: entry && entry.capability }; return null; }
    const callId = `${runId}.${++r.seq}`;
    if (r.calls.length < maxCallsPerRun) r.calls.push({ callId, at: now(), status: 'sent', ...entry });
    return callId;
  }
  /** 답으로 그 줄을 채움 */
  function settle(callId, res = {}) {
    const runId = typeof callId === 'string' ? callId.slice(0, callId.lastIndexOf('.')) : '';
    const r = runs.get(runId); if (!r) return false;
    const c = r.calls.find((x) => x.callId === callId); if (!c) return false;
    Object.assign(c, { status: res.status, ms: now() - c.at, ...(res.error ? { error: { code: res.error.code, detail: String(res.error.detail).slice(0, 300) } } : {}), ...(res.route ? { route: res.route } : {}), ...(res.revision ? { revision: res.revision } : {}), ...(res.truncated ? { truncated: res.truncated } : {}) });
    return true;
  }
  /** 거절 한 줄(보내지 않은 call) — 보내기 전 줄과 같은 칸에 바로 끝난 꼴로 */
  function reject(runId, entry, res) { const id = call(runId, entry); if (id) settle(id, res); return id; }
  /** CM-05: call이 아닌 기록(경로 선택·lock 기다림·늦게 온 답·reconcile) — 그 run 칸에만 */
  function note(runId, entry = {}) { const r = runs.get(runId); if (!r) return false; if (r.notes.length < 200) r.notes.push({ at: now(), ...entry }); return true; }
  /** CM-05: 시간 초과 뒤 늦게 온 진짜 답 — 그 줄에 late로(상태는 바꾸지 않음: 모델이 받은 것은 unknown) */
  function late(callId, res = {}) {
    const runId = typeof callId === 'string' ? callId.slice(0, callId.lastIndexOf('.')) : '';
    const r = runs.get(runId); const c = r && r.calls.find((x) => x.callId === callId); if (!c) return false;
    c.late = { status: res.status, at: now(), ...(res.error ? { error: { code: res.error.code, detail: String(res.error.detail).slice(0, 200) } } : {}) }; return true;
  }
  function end(runId, state = 'ended') {
    const r = runs.get(runId); if (!r || r.state !== 'running') return false;
    r.state = state; r.ended = now(); lastEnded = runId; return true;
  }
  const view = (r) => (r ? JSON.parse(JSON.stringify({ run: { ...r.ctx, state: r.state, started: r.started, ended: r.ended, intent: r.meta.intent ?? '' }, calls: r.calls, notes: r.notes })) : null);
  const get = (runId) => view(runs.get(runId));
  const list = () => order.map((id) => { const r = runs.get(id); return { runId: id, state: r.state, started: r.started, ended: r.ended, calls: r.calls.length }; });
  /** legacy last() — 마지막으로 끝난 run, 없으면 마지막으로 시작한 run */
  const last = () => view(runs.get(lastEnded) || runs.get(order[order.length - 1]));
  const state = (runId) => (runs.get(runId) ? runs.get(runId).state : null);
  return { begin, call, settle, reject, note, late, end, get, list, last, state, orphans: () => ({ ...orphans }) };
}

module.exports = { createJournal };
