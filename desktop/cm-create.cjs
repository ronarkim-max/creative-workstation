'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-06 — 창작 경로에 Code Mode를 잇는 곳(설계 8절 (1)~(7)) · 기본 꺼짐(CW_CODE_MODE=hybrid-preview + CW_CODE_MODE_WRITE=1).
 * 새 엔진·새 그래프·새 Undo를 만들지 않는다 — CM-03 run 상태 기계(cm-run-tx)·쓰기 façade(cm-write-facade)·CM-04 Pd 엔진 길(cm-adapters)을 감쌀 뿐.
 *
 *  - withPdEngine(server): 따로 도는 진짜 Pd 엔진(pd-serve)을 같은 run에 — baseline = 그 엔진의 저장 글(.pd 글) · 쓰기 수를 셈 ·
 *    되돌리기 = 엔진 실행 취소(pd_undo)를 저장 글이 baseline과 **바이트 같을 때까지**(쓴 수 + 1번까지) → 같으면 rolled-back, 아니면 UNKNOWN(blocked).
 *    부분 채택에서 'pd'를 안 고르면 그 자리에서 되돌림. 고르면 엔진에 남음 — 그 뒤 되돌리기는 엔진의 실행 취소(pd_undo)이고 화면 Ctrl+Z 한 칸에는 안 들어감
 *    (ASSUMPTION CM06-PD-UNDO: 앱 화면은 따로 도는 Pd 엔진과 이어져 있지 않음 — CM04-ENGINE-WIRE 그대로. 정직하게 카드·기록에 적음).
 *  - runView(out): 사람이 보는 것(기존 AI 카드) — 실제 diff·journal·쓴 곳·실패 사유·되돌림 readback · 프로그램이 계산한 값은 '추정/계산'으로 따로.
 *  - explore: 여러 seed 변형 → 각각 run → **기술 유효성만**(프로그램 ok · 미리 보기 ok · 같은 검사 통과) · 미적 점수로 거르지 않음 ·
 *    실패도 이유·재현 정보(code sha·seed·baseline) 보관. 한 사이드카·한 엔진이라 변형 하나를 본 뒤 기준으로 되돌리고 다음 변형(같은 기준에서 출발).
 *    후보 모양 = PR #121 Candidate(id·parents·baseRevision·planRef·branchRef·previewRefs·evidenceRefs·status·fidelity)에 맞춤 — 새 저장소 없음(메모리).
 *    채택하려면 reproduce(같은 code·같은 seed로 다시 돌림 → 미리 보기 지문 비교 → fidelity exact|approximate) → 사람이 채택.
 *  - procedures: 성공한 run을 재사용 절차 **후보**로 저장 → verify(등록된 capability만·바깥 부작용 없음·거절/모름 없는 run) → 사람만 register.
 *    자동 실행 없음 — 등록된 절차는 AI가 목록(cm_procedures)에서 읽어 cm_execute에 자기가 다시 넣을 때만 돈다(그때도 같은 검사·후보·사람 채택).
 */
const crypto = require('node:crypto');
const C = require('./cm-contract.cjs');
const { createRunTx } = require('./cm-run-tx.cjs');
const { pdEngineRoute, pdEngineAv, registerPdEngine } = require('./cm-adapters.cjs');

const sha = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 16);
const MAX_SEEDS = 10;

/** createWriteFacade({ makeTx }) 자리 — 같은 run 상태 기계에 따로 도는 Pd 엔진을 더함 */
function withPdEngine(server) {
  return (o) => {
    if (server) { const bad = registerPdEngine(o.registry); if (bad.length) throw new Error(`pd.engine 등록 실패: ${bad.join(' / ')}`); }
    const writes = new Map(), base = new Map();
    const inner = pdEngineRoute({ server });
    const route = {
      available: inner.available,
      exec: async (cap, args, env) => {
        const r = await inner.exec(cap, args, env);
        if (cap.effect !== 'read' && (r.status === 'ok' || r.status === 'unknown') && !(args && args.dryRun)) writes.set(env.run.runId, (writes.get(env.run.runId) || 0) + 1);
        return r;
      },
    };
    const av = () => ({ ...o.av(), pdEngine: pdEngineAv(server) });
    const tx = createRunTx({ ...o, av, routes: server ? { native: route } : {} });
    const save = async () => String((await server.callTool('pd_save_patch', {})).text);
    async function pdBack(runId) {
      if (!base.has(runId)) return { status: 'none' };
      const b = base.get(runId), n = writes.get(runId) || 0;
      let now = await save().catch(() => null), k = 0;
      while (now !== b && k < n + 1) { await server.callTool('pd_undo', {}).catch(() => null); k++; now = await save().catch(() => null); }
      writes.set(runId, 0);
      return now === b ? { status: 'rolled-back', detail: k ? `Pd 엔진: 실행 취소 ${k}번(readback 저장 글 = baseline 바이트)` : 'Pd 쓰기 없음', readback: sha(now) }
        : { status: 'unknown', detail: `Pd 엔진 되돌림을 확인 못 함(실행 취소 ${k}번 뒤에도 저장 글이 baseline과 다름) — 덮지 않음`, readback: now === null ? null : sha(now) };
    }
    async function pdPreview(runId) {
      if (!base.has(runId)) return null;
      const now = await save(), st = await server.callTool('pd_get_state', {});
      let state = null; try { state = JSON.parse(st.text); } catch { /* 글 그대로 아래 */ }
      return { before: sha(base.get(runId)), after: sha(now), changed: now !== base.get(runId), writes: writes.get(runId) || 0, state, text: now.slice(0, 4000) };
    }
    // 되돌림 끝: Blender·Pd 둘 다 확인됐으면 lock을 놓고, 하나라도 모르면(blocked) 잡은 채(사람 확인 뒤 release — CM05-LOCK-HOLD)
    const settle = (runId, r) => { const s = tx.state(runId); if (r.state !== 'blocked' && !(s && (s.lockKept || s.state === 'preview' || s.state === 'blocked'))) tx.broker.releaseLocks(runId); return r; };
    const blocked = (r, pd) => (pd && pd.status === 'unknown' ? { ...r, status: 'unknown', state: 'blocked', pd } : { ...r, pd });
    return {
      ...tx,
      // CM-05 lock 먼저 → baseline: tx.begin(createRun lock:true)이 Pd 엔진 자원까지 잡은 뒤에 저장 글을 읽음(다른 run 쓰기와 섞인 기준을 잡지 않게)
      async begin(opts = {}) {
        const ctx = await tx.begin(opts);
        if (!ctx || !ctx.runId || !server || !(opts.apps || []).includes('pd')) return ctx;
        let b;
        try { b = await save(); } catch (e) { await tx.rollback(ctx.runId, 'Pd 엔진 baseline 실패'); return C.rejected(null, 'native', C.CODES.ROUTE, `Pd 엔진 baseline을 못 잡아 시작하지 않았어요: ${e.message}`); }
        base.set(ctx.runId, b); writes.set(ctx.runId, 0);
        return ctx;
      },
      // CM-05 lock 유지: Pd 엔진에 쓴 run은 미리 보기 동안(채택·되돌림까지) 엔진 lock을 잡음 — 되돌림(pd_undo)이 남의 쓰기를 지우지 않게
      async finish(runId, w) {
        const keep = (writes.get(runId) || 0) > 0;
        const r = await tx.finish(runId, w, { keepLocks: keep });
        if (r.state === 'preview') { const pd = await pdPreview(runId); if (pd) r.preview.pd = pd; return r; }
        return settle(runId, blocked(r, await pdBack(runId)));
      },
      async preview(runId) { const p = await tx.preview(runId); const pd = await pdPreview(runId); return pd && p && !p.status ? { ...p, pd } : p; },
      async rollback(runId, reason) { const r = await tx.rollback(runId, reason, { keepLocks: true }); return settle(runId, blocked(r, await pdBack(runId))); },
      async commit(runId, opts = {}) {
        const parts = Array.isArray(opts.parts) ? opts.parts : ['blender', 'app', 'pd'];
        const wantPd = parts.includes('pd');
        let pd = null;
        if (!wantPd) { pd = await pdBack(runId); if (pd.status === 'unknown') return { status: 'unknown', state: 'blocked', pd }; }
        const r = await tx.commit(runId, { ...opts, parts: parts.filter((p) => p !== 'pd'), keepLocks: true });
        if (r.state !== 'committed') {
          const s = tx.state(runId);
          if (s && s.state === 'preview') return { ...r, ...(pd ? { pd } : {}) }; // 채택 거절(화면 없음 등)인데 후보는 그대로 — Pd도 lock도 그대로(사람이 다시 채택·버림)
          return settle(runId, blocked(r, wantPd ? await pdBack(runId) : pd));
        }
        if (wantPd && base.has(runId)) pd = { status: 'kept', detail: 'Pd 엔진에 남김 — 되돌리기는 엔진 실행 취소(pd_undo)이고 화면 Ctrl+Z 한 칸에는 안 들어가요(따로 도는 엔진)', after: (await pdPreview(runId) || {}).after };
        tx.broker.releaseLocks(runId);
        return { ...r, ...(pd ? { pd } : {}) };
      },
      state(runId) { const s = tx.state(runId); return s && base.has(runId) ? { ...s, pd: { baseline: sha(base.get(runId)), writes: writes.get(runId) || 0 } } : s; },
    };
  };
}

/** 사람이 보는 run 요약(기존 AI 카드) — 실제 diff·journal·쓴 곳·실패 사유. 프로그램 값은 '계산(추정)' */
function runView(out, journal) {
  if (!out || !out.runId) return null;
  const calls = ((journal && journal.get(out.runId)) || { calls: [] }).calls;
  const p = out.preview || null;
  const parts = [];
  if (p && p.blender && p.blender.changed) parts.push('blender');
  if (p && p.app && ((p.app.steps && p.app.steps.length) || p.app.music || p.app.pd)) parts.push('app'); // CMO-CAND: 시퀀서·앱 안 Pd 후보만 있어도 작품 몫
  if (p && p.pd && p.pd.changed) parts.push('pd');
  const failed = !['preview', 'committed'].includes((out.tx && out.tx.state) || out.state);
  const we = out.worker && out.worker.status !== 'ok' && out.worker.error ? out.worker.error : null;
  const wtext = we ? `프로그램 ${out.worker.status}: ${[we.code, we.message || we.detail].filter(Boolean).join(' — ')}` : '';
  return {
    runId: out.runId, intent: out.intent || '', seed: out.seed ?? null, state: (out.tx && out.tx.state) || out.state || out.status, codeSha: out.code ? sha(out.code) : null,
    worker: out.worker ? { status: out.worker.status, error: out.worker.error ? String(out.worker.error.message || out.worker.error.detail || out.worker.error.code || out.worker.error).slice(0, 400) : null, logs: (out.worker.logs || []).slice(-5) } : null,
    reason: failed ? String(wtext || out.reason || (out.tx && out.tx.outcome && out.tx.outcome.reason) || (out.error && out.error.detail) || (out.worker && out.worker.error && (out.worker.error.message || out.worker.error.code)) || '').slice(0, 500) : null,
    rolledBack: failed ? { blender: out.blender || null, app: out.app || null, pd: out.pd || null } : null,
    diff: p ? { blender: p.blender ? p.blender.diff : null, app: p.app ? (p.app.ok ? p.app.preview.ops : { error: p.app.error }) : null, appSummary: p.app && p.app.ok ? p.app.preview.summary : null, pd: p.pd ? { changed: p.pd.changed, writes: p.pd.writes, state: p.pd.state } : null } : null,
    parts,
    wrote: calls.filter((c) => c.effect && c.effect !== 'read').map((c) => ({ capability: c.capability, app: c.app, status: c.status })),
    read: [...new Set(calls.filter((c) => c.effect === 'read' && c.status === 'ok').map((c) => c.capability))],
    journal: calls.slice(0, 60).map((c) => ({ callId: c.callId, capability: c.capability, route: c.route, effect: c.effect, status: c.status, ...(c.error ? { error: c.error.detail ? `${c.error.code}: ${String(c.error.detail).slice(0, 300)}` : c.error.code } : {}) })), // CM-JOURNAL-WHY-01(PC 12-04: 카드가 'failed · tool-error'만 보여 실패 이유를 알 수 없었음) — 이유 글도 함께
    // 프로그램이 돌려준 값 = 실제 읽은 것(read)에서 프로그램이 **계산한 것** — 실제 생성 구조가 아니라 추정·재구성으로 표시(설계 8절 (5))
    derived: out.worker && out.worker.value !== undefined ? { fidelity: 'derived', value: JSON.stringify(out.worker.value ?? null).slice(0, 4000) } : null,
  };
}

/** 미리 보기 지문(같은 seed 다시 돌림 = 같은 구조인지) — 시간·runId 빼고 구조만 */
function fingerprint(p) {
  if (!p) return null;
  let a = JSON.stringify(p.app ? (p.app.ok ? p.app.preview.ops : p.app.error) : null);
  // 새 노드 id는 화면이 그때그때 만듦(무작위) — 구조 비교에서는 더한 차례 번호로 바꿈
  const added = p.app && p.app.ok ? p.app.preview.ops.filter((o) => o.type === 'node.add').map((o) => o.node) : [];
  added.forEach((id, i) => { a = a.split(String(id)).join(`$new${i}`); });
  return sha(JSON.stringify({ b: p.blender ? p.blender.diff : null, ba: p.blender ? p.blender.after : null, a, pd: p.pd ? p.pd.after : null }));
}

/**
 * @param {{ facade: ReturnType<import('./cm-write-facade.cjs').createWriteFacade>, journal: object, registry?: object, now?: () => number, procs?: Map<string, object> }} o
 *   procs: 절차 후보·등록 자리(CM-05 부름별 façade가 여럿이어도 하나를 함께 — ai-mcp 고리가 줌 · 안 주면 이 창작 것)
 */
function createCreative({ facade, journal, registry = null, now = Date.now, procs = new Map() }) {
  const jobs = new Map();
  const view = (out) => runView(out, journal);

  async function variant(job, seed, parents) {
    const r = await facade.execute({ code: job.code, intent: job.intent, apps: job.apps, capabilities: job.capabilities, seed });
    const id = `${job.jobId}.s${seed}.${job.candidates.length + 1}`;
    if (!r || !r.runId) return { id, parents, seed, baseRevision: null, planRef: job.planRef, branchRef: null, previewRefs: [], evidenceRefs: [], status: 'failed', fidelity: 'unknown', reason: String((r && r.error && r.error.detail) || '시작 못 함').slice(0, 400), repro: { codeSha: job.planRef, seed } };
    const st = facade.tx.state(r.runId) || { baseline: {} };
    const bl = st.baseline || {};
    const baseRevision = [bl.app && `a:${bl.app.revision}`, bl.blender && `b:${bl.blender.hash}`, st.pd && `p:${st.pd.baseline}`].filter(Boolean).join('|') || null;
    const ok = r.state === 'preview' && !(r.preview && r.preview.app && !r.preview.app.ok);
    const fp = ok ? fingerprint(r.preview) : null;
    const v = view(r);
    return { id, parents, seed, baseRevision, planRef: job.planRef, branchRef: `cm-run:${r.runId}`, previewRefs: ok ? [`cm-run:${r.runId}/preview`] : [], evidenceRefs: [`cm-run:${r.runId}/journal`],
      status: ok ? 'validated' : 'failed', fidelity: 'unknown', fingerprint: fp, reason: ok ? null : v.reason || String(r.state), runId: r.runId, view: v,
      repro: { codeSha: job.planRef, seed, baseRevision } };
  }

  /** 여러 seed 변형(기술 유효성만 · 실패도 보관) — 끝나면 모두 기준으로 되돌린 상태(후보는 기록) */
  async function explore({ code, intent = '', seeds, apps, capabilities, parent = null } = {}) {
    if (typeof code !== 'string' || !code.trim()) return { status: 'rejected', error: { code: C.CODES.SCHEMA, detail: 'code(글)가 필요해요' } };
    const ss = [...new Set((Array.isArray(seeds) ? seeds : []).filter((s) => Number.isInteger(s) && s >= 0 && s < 2 ** 32))];
    if (!ss.length || ss.length > MAX_SEEDS) return { status: 'rejected', error: { code: C.CODES.SCHEMA, detail: `seeds: 정수 1~${MAX_SEEDS}개` } };
    const job = { jobId: `job_${crypto.randomBytes(6).toString('hex')}`, intent: String(intent).slice(0, 300), code, planRef: `code:${sha(code)}`, apps, capabilities, seeds: ss, at: now(), candidates: [], parent };
    jobs.set(job.jobId, job); while (jobs.size > 20) jobs.delete(jobs.keys().next().value);
    for (const seed of ss) {
      const c = await variant(job, seed, parent ? [parent] : []);
      if (c.runId && c.status === 'validated') { const rb = await facade.tx.rollback(c.runId, '실험: 다음 변형 전에 기준으로 되돌림(후보 기록은 남음)'); c.back = { state: rb.state, blender: rb.blender && rb.blender.status, pd: rb.pd && rb.pd.status }; if (rb.state === 'blocked') { c.status = 'failed'; c.reason = '기준으로 되돌림을 확인 못 함 — 다음 변형 멈춤'; job.candidates.push(c); break; } }
      if (!c.parents.length) c.parents = c.baseRevision ? [`rev:${c.baseRevision}`] : [];
      job.candidates.push(c);
    }
    return jobView(job);
  }
  const jobView = (job) => ({ jobId: job.jobId, intent: job.intent, planRef: job.planRef, seeds: job.seeds, parent: job.parent, note: '기술 유효성만 봄(미적 점수로 거르지 않음) · 실패도 이유·재현 정보와 함께 남김',
    candidates: job.candidates.map(({ view: v, ...c }) => ({ ...c, diff: v && v.diff, wrote: v && v.wrote })) });

  /** 후보 하나를 같은 code·seed로 다시 돌려 미리 보기로(사람이 카드에서 채택) — 지문이 같으면 exact */
  async function reproduce(jobId, candidateId) {
    const job = jobs.get(jobId); const c = job && job.candidates.find((x) => x.id === candidateId);
    if (!c) return { status: 'rejected', error: { code: C.CODES.RUN_UNKNOWN, detail: '모르는 실험 후보' } };
    const n = await variant(job, c.seed, [c.id]);
    n.fidelity = n.status !== 'validated' ? 'unknown' : n.fingerprint === c.fingerprint ? 'exact' : 'approximate';
    c.reproducedAs = n.id;
    job.candidates.push(n);
    return { ...n, view: n.view };
  }

  // ───────── 재사용 절차 후보(자동 실행 없음) ─────────
  function saveProcedure(runId, { name } = {}) {
    const rec = facade.inspect(runId);
    if (!rec) return { status: 'rejected', error: { code: C.CODES.RUN_UNKNOWN, detail: '모르는 runId' } };
    const t = rec.tx || {};
    if (!['preview', 'committed'].includes(t.state) || !rec.worker || rec.worker.status !== 'ok') return { status: 'rejected', error: { code: 'not-successful', detail: `성공한 run만 절차 후보가 돼요(지금 ${t.state})` } };
    const calls = (journal.get(runId) || { calls: [] }).calls;
    const id = `proc_${sha(rec.code)}`;
    const p = { id, name: String(name || rec.intent || id).slice(0, 80), code: rec.code, intent: rec.intent, fromRun: runId, seed: rec.seed, capabilities: [...new Set(calls.map((c) => c.capability))], effects: [...new Set(calls.map((c) => c.effect).filter(Boolean))], calls: calls.map((c) => c.status), status: 'candidate', at: now(), checks: [] };
    procs.set(id, p);
    return verifyProcedure(id);
  }
  function verifyProcedure(id) {
    const p = procs.get(id); if (!p) return { status: 'rejected', error: { code: 'unknown-procedure', detail: '모르는 절차' } };
    const why = [];
    if (p.code.length > 100000) why.push('코드 10만 자 넘음');
    if (p.calls.some((s) => s !== 'ok')) why.push(`원래 run에 거절·실패·모름 부름이 있음(${p.calls.filter((s) => s !== 'ok').length}개)`);
    if (p.effects.includes('external-side-effect')) why.push('바깥 부작용(보내기·장치) capability를 씀 — 절차로 못 둠');
    if (registry) for (const cap of p.capabilities) if (!(registry.get && registry.get(cap))) why.push(`등록 안 된 capability: ${cap}`);
    p.checks = why.length ? why : ['등록된 capability만', '바깥 부작용 없음', '원래 run 부름 모두 ok', '쓰기는 후보·사람 채택을 거침(cm_execute와 같은 길)'];
    p.status = why.length ? 'rejected' : 'verified';
    return { status: why.length ? 'rejected' : 'ok', procedure: brief(p) };
  }
  /** 사람만(화면 승인 자리) — verified만 */
  function registerProcedure(id) {
    const p = procs.get(id); if (!p) return { status: 'rejected', error: { code: 'unknown-procedure', detail: '모르는 절차' } };
    if (p.status !== 'verified') return { status: 'rejected', error: { code: 'not-verified', detail: `검증된 절차만 등록해요(지금 ${p.status})` } };
    p.status = 'registered'; p.registeredAt = now();
    return { status: 'ok', procedure: brief(p) };
  }
  const brief = (p) => ({ id: p.id, name: p.name, intent: p.intent, status: p.status, capabilities: p.capabilities, effects: p.effects, checks: p.checks, fromRun: p.fromRun, codeSha: sha(p.code) });
  /** AI가 보는 목록: 등록된 것만(code 포함 — AI가 cm_execute로 다시 넣을 때만 돎) */
  const registered = () => [...procs.values()].filter((p) => p.status === 'registered').map((p) => ({ ...brief(p), code: p.code }));
  const procedures = () => [...procs.values()].map(brief);

  return { explore, reproduce, job: (id) => (jobs.has(id) ? jobView(jobs.get(id)) : null), view, saveProcedure, verifyProcedure, registerProcedure, registered, procedures };
}

/** AI 도구(façade에 더함) — 실험과 등록된 절차 목록. 채택·등록은 여기 없음(사람 몫) */
const CREATE_TOOLS = Object.freeze([
  { name: 'cm_explore', description: 'Code Mode experiment: run the SAME short program once per seed (1-10 integer seeds; read `(await project.inspect()).seed` inside to vary it). Each variant becomes a candidate run that is checked for technical validity only (program ok, preview ok, same checks) — never filtered by taste. After each variant the work is rolled back to the same base so the next starts from it; failed variants keep their reason and repro info (code sha, seed, base). The person picks a candidate to reproduce and adopt.', inputSchema: { type: 'object', properties: { code: { type: 'string' }, intent: { type: 'string' }, seeds: { type: 'array', items: { type: 'integer' }, minItems: 1, maxItems: MAX_SEEDS } }, required: ['code', 'seeds'] } },
  { name: 'cm_procedures', description: 'Code Mode: list procedures the PERSON has verified and registered (code included). Nothing runs by itself — to reuse one, pass its code to cm_execute (same checks, candidate, human adoption).', inputSchema: { type: 'object', properties: {} } },
]);

/** 창작 경로 지시(플래그 켜졌을 때만 MCP 안내에 덧붙임) — 첫 짓기·대화 수정·실험·구조 분석이 Code Mode를 기본 후보로 */
const CODE_MODE_NOTE = 'CODE MODE (preferred for multi-step work): when a task needs several reads/writes, loops, conditions, measurements or more than one program (first build, a change asked in chat, variations, structure analysis), write ONE short program and run it with cm_execute instead of many single calls. Inside: capabilities.search/describe, tools.call. Writes become a candidate the person adopts (all or part) from the AI card — you cannot adopt. For variations use cm_explore with several seeds (no taste filtering). For structure analysis, read the real structure (app.graph.read, blender.scene.inspect, pd.engine.graph) and mark anything you infer as inferred. Single simple reads/edits may still use the direct tools.';

/** 따로 도는 Pd 엔진을 쓰는 run의 registry — 앱 안 Pd(pd.patch.* · 같은 도구 이름 pd_apply·pd_run_code)는 빼고(도구 이름 하나 = capability 하나 규칙) 나머지 BUILTIN 그대로 */
function registryForPdEngine() {
  const { createRegistry, BUILTIN } = require('./cm-registry.cjs');
  return createRegistry({ builtin: BUILTIN.filter((c) => c.app !== 'pd') });
}

module.exports = { registryForPdEngine, withPdEngine, runView, fingerprint, createCreative, CREATE_TOOLS, CODE_MODE_NOTE, MAX_SEEDS };
