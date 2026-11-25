'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-01 — 호스트 Capability Broker(설계 2절 "권한 판정·실행·저널·제한의 유일한 권위").
 * Code Mode worker(CM-02)와 직접 MCP 길이 **같은 검사**를 탄다: 도구 판정은 cm-policy `checkCall`(ai-mcp.cjs call도 같은 함수),
 * mcp route는 ai-mcp의 그 부름(`session().call`)을 그대로 불러 세션 호출 상한(MAX_CALLS)·소유권 기록(cwai_ 등)·되돌리기 기록을 함께 쓴다.
 *
 * call 하나의 차례(앞에서 걸리면 프로그램에 아무것도 안 감):
 *   ① run 확인(위조·끝남·시한) ② run 호출 한도 ③ capability: 등록 → 앱 허락 → 지금 연결(등록 ∩ 연결) → run 허락 목록
 *   ④ 인자 크기 · schema ⑤ 공통 정책 checkCall(직접 길과 같은 글) ⑥ 쓰기면 revision(사람이 그새 고쳤으면 덮지 않음)
 *   ⑦ journal에 '보냄' 먼저 ⑧ route 실행(등록 순서 중 쓸 수 있는 첫 길 · 고른 이유 기록) ⑨ 결과 크기 ⑩ journal 채움.
 * 자동 재시도 없음. 쓰기 중 예외 = status 'unknown'(됐는지 모름 → readback 필요, 설계 4절).
 *
 * routes(계약): { mcp?: Route, native?: Route, cli?: Route } · Route = { available(cap, env) → true | 이유 글, exec(cap, args, env) → Promise<CallResult 일부> }
 *   env = { session, av, run }
 *   mcpRoute()                        — 기존 직접 MCP 부름(ai-mcp session().call) → fromLegacy
 *   patchControlRoute({ adapterFor }) — 기존 patch-control runTx·Code Mode(opsFromCodeIsolated)를 그대로 감쌈(다시 만들지 않음)
 */
const crypto = require('node:crypto');
const C = require('./cm-contract.cjs');
const { checkCall, MAX_CALLS } = require('./cm-policy.cjs');

const { CODES } = C;
const bytesOf = (v) => { try { return Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v ?? null) ?? ''); } catch { return Infinity; } };

/** 기존 직접 MCP 길 — ai-mcp.cjs의 같은 call */
function mcpRoute() {
  return {
    available: (cap, env) => (env.session ? true : 'AI 부름(MCP 세션)이 없어요'),
    exec: async (cap, args, env) => {
      const r = await env.session.call(cap.tool, args);
      return C.fromLegacy(null, 'mcp', r);
    },
  };
}

/** 기존 patch-control(runTx)·Code Mode를 broker의 native route로. adapterFor(cap, env) → 어댑터(patch-control-pd/max) 또는 null */
function patchControlRoute({ adapterFor, runTx = require('./patch-control.cjs').runTx, opsFromCode = require('./patch-control-code.cjs').opsFromCodeIsolated } = {}) {
  const KINDS = { 'pd.patch.apply': 'ops', 'pd.patch.code': 'code' };
  return {
    available: (cap, env) => (!KINDS[cap.id] ? 'patch-control 길이 아닌 capability' : adapterFor && adapterFor(cap, env) ? true : 'patch-control 어댑터가 없어요'),
    exec: async (cap, args, env) => {
      const ad = adapterFor(cap, env);
      let ops = args.ops;
      if (KINDS[cap.id] === 'code') {
        const m = await ad.models();
        const c = await opsFromCode(String(args.code), { graph: m.main ?? Object.values(m)[0] ?? null });
        if (c.error) return C.failed(null, 'native', CODES.TOOL_ERROR, c.error, false, { data: { phase: 'code', errors: [c.error] } });
        ops = c.ops;
      }
      const r = await runTx(ad, ops, { dryRun: !!args.dryRun });
      const data = { ok: r.ok, phase: r.phase, errors: r.errors, errorCount: r.errorCount, warnings: r.warnings, diff: r.diff, created: r.created, ops: r.ops, ms: r.ms, ...(r.rollback ? { rollback: r.rollback } : {}) };
      if (r.ok) return C.ok(null, 'native', data);
      if (r.phase === 'rollback' && !(r.rollback && r.rollback.exact)) return C.unknown(null, 'native', `적용 실패 뒤 되돌림이 정확하지 않음 — 지금 상태를 다시 읽어야 함: ${(r.errors || []).join(' · ')}`, { data });
      return C.failed(null, 'native', CODES.TOOL_ERROR, (r.errors || []).join(' · ') || r.phase, false, { data });
    },
  };
}

/**
 * @param {object} o
 * @param {ReturnType<import('./cm-registry.cjs').createRegistry>} o.registry
 * @param {ReturnType<import('./cm-journal.cjs').createJournal>} o.journal
 * @param {{mcp?: object, native?: object, cli?: object}} [o.routes]
 * @param {() => (null | {av: object, calls: () => number, mineMax: () => Set<string>, call: (tool: string, args: object) => Promise<{text: string, isError: boolean}>})} [o.session]  ai-mcp.session
 * @param {() => object} [o.av]  세션 없이 쓰는 연결 상태(시험·따로 도는 엔진) — 세션이 있으면 세션 것
 * @param {(app: string) => Promise<string>} [o.revisionOf]  앱 지금 revision(없으면 revision 검사 안 함 — CM-05에서 앱별 공급)
 */
function createBroker({ registry, journal, routes = {}, session = () => null, av = () => ({}), revisionOf = null, now = Date.now, random = crypto.randomBytes } = {}) {
  if (!registry || !journal) throw new Error('registry·journal이 필요해요');
  const runs = new Map(); // runId → { ctx, calls, revision, allowedCaps: Set, ended }
  let orphanSeq = 0;
  const env = () => { const s = session(); return { session: s, av: (s && s.av) || av() || {} }; };

  async function createRun({ intent = '', baseRevision, apps, capabilities, limits = {}, projectId = '', branchId = 'main', seed } = {}) {
    const e = env();
    const sessCalls = e.session ? e.session.calls() : 0;
    const conn = registry.connected(e.av);
    const okApps = C.APPS.filter((a) => (e.av[a] && e.av[a].ok) || conn.some((c) => c.via && c.app === a)); // CM-04: 앱 'cw' 밖 연결(c.via)도 그 앱으로
    const want = Array.isArray(apps) ? apps.filter((a) => C.APPS.includes(a)) : okApps;
    const allowedApps = want.filter((a) => okApps.includes(a));
    const pats = Array.isArray(capabilities) ? capabilities.map(String) : null;
    const match = (id) => !pats || pats.some((p) => (p.endsWith('.*') ? id.startsWith(p.slice(0, -1)) : id === p));
    const allowedCapabilities = conn.filter((c) => allowedApps.includes(c.app) && match(c.id)).map((c) => c.id);
    let revision = typeof baseRevision === 'string' ? baseRevision : '';
    const revs = {}; // CM-03: 앱마다 run 시작 때의 revision(baseline) — 쓰기 전 그 앱 지금 revision과 맞대 봄
    if (revisionOf) {
      const cur = String(await revisionOf('*'));
      if (typeof baseRevision === 'string' && baseRevision !== cur) return C.rejected(null, 'mcp', CODES.STALE_REVISION, `baseRevision(${baseRevision})이 지금(${cur})과 달라요 — 다시 읽고 시작`);
      revision = cur;
      for (const a of allowedApps) { try { revs[a] = String(await revisionOf(a)); } catch { revs[a] = ''; } }
    }
    const D = C.DEFAULT_RUN_LIMITS;
    const lim = (k) => (Number.isFinite(limits[k]) && limits[k] > 0 ? Math.min(limits[k], D[k]) : D[k]); // 낮추기만(모델이 올릴 수 없음)
    const ctx = Object.freeze({
      runId: `run_${random(12).toString('hex')}`, projectId: String(projectId), branchId: String(branchId), baseRevision: revision,
      allowedApps: Object.freeze(allowedApps), allowedCapabilities: Object.freeze(allowedCapabilities),
      deadlineMs: now() + lim('deadlineMs'), maxCalls: Math.max(0, Math.min(lim('maxCalls'), MAX_CALLS - sessCalls)), maxOutputBytes: lim('maxOutputBytes'),
      seed: Number.isInteger(seed) ? seed : random(4).readUInt32BE(0),
    });
    runs.set(ctx.runId, { ctx, calls: 0, revision, revs, allowedCaps: new Set(allowedCapabilities), maxArgBytes: lim('maxArgBytes'), ended: false });
    journal.begin(ctx, { intent: String(intent).slice(0, 500), excludedApps: want.filter((a) => !okApps.includes(a)) });
    return ctx;
  }

  async function call(runId, capId, args = {}) {
    const r = typeof runId === 'string' ? runs.get(runId) : undefined;
    if (!r) { journal.call(String(runId).slice(0, 80), { capability: String(capId).slice(0, 120) }); return C.rejected(`orphan.${++orphanSeq}`, 'mcp', CODES.RUN_UNKNOWN, '모르는 runId예요(이 앱이 만든 run만 받아요)'); }
    const base = { capability: String(capId).slice(0, 120) };
    const no = (code, detail, extra = {}) => { const res = C.rejected(null, extra.route || 'mcp', code, detail, extra); res.callId = journal.reject(runId, { ...base, ...extra.entry }, res); delete res.entry; return res; };
    if (r.ended) return no(CODES.RUN_ENDED, '끝난 run이에요');
    if (now() > r.ctx.deadlineMs) { r.ended = true; journal.end(runId, 'expired'); return no(CODES.DEADLINE, 'run 시한이 지났어요'); }
    if (r.calls >= r.ctx.maxCalls) return no(CODES.CALL_LIMIT, `이 run의 호출 한도(${r.ctx.maxCalls})를 넘었어요`);
    const cap = registry.get(String(capId));
    if (!cap) return no(CODES.CAP_UNKNOWN, `등록되지 않은 capability: ${capId}`);
    if (!r.ctx.allowedApps.includes(cap.app)) return no(CODES.APP_NOT_ALLOWED, `이 run에 허락되지 않은 앱: ${cap.app}`);
    const e = env();
    if (!registry.connected(e.av).some((c) => c.id === cap.id)) return no(CODES.CAP_UNKNOWN, `지금 연결되지 않은 capability: ${cap.id}`);
    if (!r.allowedCaps.has(cap.id)) return no(CODES.CAP_NOT_ALLOWED, `이 run에 허락되지 않은 capability: ${cap.id}`);
    if (!args || typeof args !== 'object' || Array.isArray(args)) return no(CODES.SCHEMA, '인자는 객체여야 해요');
    const ab = bytesOf(args);
    if (ab > r.maxArgBytes) return no(CODES.ARGS_TOO_BIG, `인자가 너무 커요(${ab} > ${r.maxArgBytes} 바이트)`);
    const se = C.validate(cap.inputSchema, args);
    if (se.length) return no(CODES.SCHEMA, se.slice(0, 8).join(' · '));
    // 정책: 앱 'cw' 길 = 공통 checkCall(직접 길과 같은 함수) · CM-04 cap.policy 'server'(따로 도는 엔진) = 그 서버 자신의 검사(route가 직접 길과 같은 callTool을 부름)
    // CM-03: 좁은 write capability는 형식 있는 인자를 기존 도구 인자로 낮춰(lower) **같은 공통 정책**에 보인다(cm-write.cjs)
    let low = args;
    if (typeof cap.lower === 'function') { try { low = cap.lower(args); } catch (x) { return no(CODES.SCHEMA, String((x && x.message) || x)); } }
    const pc = cap.policy === 'server' ? { ok: true, args } : checkCall(cap.tool, low, { av: e.av, calls: e.session ? e.session.calls() : 0, mineMax: e.session ? e.session.mineMax() : new Set() });
    if (!pc.ok) return no(pc.limit ? CODES.CALL_LIMIT : CODES.POLICY, pc.detail);
    const write = cap.effect !== 'read';
    if (write && revisionOf) {
      const cur = String(await revisionOf(cap.app));
      const seen = r.revs[cap.app] !== undefined ? r.revs[cap.app] : r.revision;
      if (seen && cur !== seen) return no(CODES.STALE_REVISION, `${cap.app}이(가) 이 run이 본 뒤에 바뀌었어요(${seen} → ${cur}) — 덮지 않음, 다시 읽고 시작`);
    }
    // route 고르기(등록 순서 중 쓸 수 있는 첫 길)
    const why = []; let routeName = null;
    for (const n of cap.routes) { const rt = routes[n]; const a = rt ? rt.available(cap, e) : '길이 없어요'; if (a === true) { routeName = n; break; } why.push(`${n}: ${a}`); }
    if (!routeName) return no(CODES.ROUTE, why.join(' · ') || '쓸 길이 없어요');
    r.calls++;
    const callId = journal.call(runId, { ...base, version: cap.version, route: routeName, routeWhy: why.join(' · '), effect: cap.effect, app: cap.app, args: C.argDigest(args) });
    let res;
    try {
      res = await routes[routeName].exec(cap, cap.lower ? args : pc.args, { ...e, run: r.ctx, lowered: pc.args });
    } catch (x) {
      res = write ? C.unknown(null, routeName, `보낸 뒤 예외 — 됐는지 몰라요(다시 보내지 말고 읽어 보기): ${x && x.message}`) : C.failed(null, routeName, CODES.EXCEPTION, x && x.message, true);
    }
    res = { ...res, callId, route: routeName };
    const ob = bytesOf(res.data) + bytesOf(res.text ?? '');
    if (ob > r.ctx.maxOutputBytes) { // 결과는 자르되 상태(쓰기 됐음)는 그대로 — 큰 결과 handle은 CM-05
      const keep = Math.max(0, r.ctx.maxOutputBytes - 256);
      res = { ...res, data: undefined, text: String(res.text ?? JSON.stringify(res.data)).slice(0, keep), truncated: { bytes: ob, limit: r.ctx.maxOutputBytes, code: CODES.OUTPUT_TOO_BIG } };
    }
    if (write && revisionOf && (res.status === 'ok' || res.status === 'failed')) { const nr = String(await revisionOf(cap.app)); r.revs[cap.app] = nr; r.revision = nr; res.revision = nr; } // 우리 쓰기(실패해도 장면이 바뀌었을 수 있음)로 바뀐 revision을 이 run의 기준으로 // 우리 쓰기로 바뀐 revision을 이 run의 기준으로
    journal.settle(callId, res);
    return res;
  }

  function endRun(runId) { const r = runs.get(runId); if (!r || r.ended) return false; r.ended = true; return journal.end(runId, 'ended'); }
  const only = (runId) => (runId && runs.get(runId) ? runs.get(runId).allowedCaps : undefined);
  const search = (query, opts = {}) => registry.search(env().av, query, { ...opts, only: only(opts.runId) });
  const describe = (ids, opts = {}) => registry.describe(env().av, ids, only(opts.runId));
  const inspect = (runId) => (runs.has(runId) ? journal.get(runId) : null);
  return { createRun, call, endRun, search, describe, inspect, last: () => journal.last(), runs: () => journal.list() };
}

module.exports = { createBroker, mcpRoute, patchControlRoute };
