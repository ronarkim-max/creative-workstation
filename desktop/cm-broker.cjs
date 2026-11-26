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
const L = require('./cm-lock.cjs'); // CM-05: 앱·대상 쓰기 lock · run 범위 artifact handle

const { CODES } = C;
const bytesOf = (v) => { try { return Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v ?? null) ?? ''); } catch { return Infinity; } };

/** 기존 직접 MCP 길 — ai-mcp.cjs의 같은 call */
function mcpRoute() {
  return {
    available: (cap, env) => (env.session ? true : 'AI 부름(MCP 세션)이 없어요'),
    exec: async (cap, args, env) => {
      const r = await env.session.call(cap.tool, args, { holder: env.run && env.run.runId }); // CM-05: broker가 잡은 lock을 직접 길이 재진입으로 앎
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
 * @param {(app: string) => Promise<string|null>} [o.revisionOf]  앱 지금 revision(없으면 revision 검사 안 함) · CM-05: null/''/'?…' = 모름(cm-revision.cjs)
 * CM-05 더한 것(모두 선택 — 안 주면 CM-01~04 동작 그대로):
 * @param {ReturnType<typeof L.createLocks>} [o.locks]  쓰기 lock(같은 앱·대상 직렬화). 앱 본체는 L.shared를 줌(직접 길·다른 broker와 같은 자원) · 안 주면 이 broker 것
 * @param {(cap: object, env: object) => string|null} [o.resourceOf]  capability → 자원 이름(기본 L.resourceOf: '<app>:<via|cw>', 읽기·copy-only는 없음)
 * @param {number} [o.lockWaitMs]  자원을 기다리는 한도(넘으면 locked 거절)
 * @param {'warn'|'block'|((app: string, cap: object) => 'warn'|'block')} [o.unknownRevision]  쓰기 전 그 앱 revision을 모를 때: warn = 보내되 답에 경고 · block = 거절(revision-unknown) · 함수 = 앱마다
 * @param {(app: string) => string|null} [o.revisionWhy]  모를 때 왜 모르는지(거절 글에)
 * @param {ReturnType<typeof L.createArtifacts>} [o.artifacts]  큰 결과 handle 보관(안 주면 이 broker 것)
 * @param {number} [o.callTimeoutMs]  call 하나의 시간 상한(capability limits.timeoutMs와 run 시한 중 작은 것과 함께)
 */
function createBroker({ registry, journal, routes = {}, session = () => null, av = () => ({}), revisionOf = null, now = Date.now, random = crypto.randomBytes,
  locks = L.createLocks(), resourceOf = L.resourceOf, lockWaitMs = 10000, unknownRevision = 'warn', revisionWhy = null, artifacts = L.createArtifacts(), callTimeoutMs = 120000 } = {}) {
  if (!registry || !journal) throw new Error('registry·journal이 필요해요');
  const runs = new Map(); // runId → { ctx, calls, revision, allowedCaps: Set, ended, held: Set, inflight: Set, base, cancelled }
  const unknownRev = (v) => v == null || v === '' || String(v).startsWith('?');
  const revOf = async (a) => (await revRaw(a)).v;
  /** 검토3: 지금 revision과 (모를 때) 그 읽기의 이유를 한 묶음으로 — '?<이유>' 꼴이면 이유를 떼어 냄(공유 상태 없음) */
  const revRaw = async (a) => { try { const v = await revisionOf(a); if (unknownRev(v)) return { v: null, why: typeof v === 'string' && v.startsWith('?') && v.length > 1 ? v.slice(1) : null }; return { v: String(v), why: null }; } catch (x) { return { v: null, why: `revision 읽기 예외: ${String((x && x.message) || x).slice(0, 120)}` }; } };
  let orphanSeq = 0;
  const env = () => { const s = session(); return { session: s, av: (s && s.av) || av() || {} }; };

  async function createRun({ intent = '', baseRevision, apps, capabilities, limits = {}, projectId = '', branchId = 'main', seed, lock = false } = {}) {
    const e = env();
    const sessCalls = e.session ? e.session.calls() : 0;
    const conn = registry.connected(e.av);
    const okApps = C.APPS.filter((a) => (e.av[a] && e.av[a].ok) || conn.some((c) => c.via && c.app === a)); // CM-04: 앱 'cw' 밖 연결(c.via)도 그 앱으로
    const want = Array.isArray(apps) ? apps.filter((a) => C.APPS.includes(a)) : okApps;
    const allowedApps = want.filter((a) => okApps.includes(a));
    const pats = Array.isArray(capabilities) ? capabilities.map(String) : null;
    const match = (id) => !pats || pats.some((p) => (p.endsWith('.*') ? id.startsWith(p.slice(0, -1)) : id === p));
    const allowedCapabilities = conn.filter((c) => allowedApps.includes(c.app) && match(c.id)).map((c) => c.id);
    const runId = `run_${random(12).toString('hex')}`;
    // CM-05: lock을 먼저(baseline을 잡기 전) — 같은 앱을 쓰는 다른 run이 끝날 때까지 기다린 뒤 그 결과 위에서 시작(섞이지 않음)
    const D0 = C.DEFAULT_RUN_LIMITS;
    const wantLock = lock === true ? [...new Set(conn.filter((c) => allowedApps.includes(c.app) && match(c.id)).map((c) => resourceOf(c, e)).filter(Boolean))] : Array.isArray(lock) ? lock.map(String) : [];
    let held = [];
    if (wantLock.length) {
      const a = await locks.acquireAll(wantLock, runId, { waitMs: Math.min(lockWaitMs, Number.isFinite(limits.deadlineMs) && limits.deadlineMs > 0 ? limits.deadlineMs : D0.deadlineMs) });
      if (!a.ok) return C.rejected(null, 'mcp', CODES.LOCKED, a.detail);
      held = a.resources;
    }
    let revision = typeof baseRevision === 'string' ? baseRevision : '';
    const revs = {}; // CM-03: 앱마다 run 시작 때의 revision(baseline) — 쓰기 전 그 앱 지금 revision과 맞대 봄
    if (revisionOf) {
      let cur;
      try { cur = String(await revisionOf('*')); } catch (x) { for (const h of held) locks.releaseOne(h, runId); throw x; }
      if (typeof baseRevision === 'string' && baseRevision !== cur) { for (const h of held) locks.releaseOne(h, runId); return C.rejected(null, 'mcp', CODES.STALE_REVISION, `baseRevision(${baseRevision})이 지금(${cur})과 달라요 — 다시 읽고 시작`); }
      revision = cur;
      for (const a of allowedApps) revs[a] = (await revOf(a)) ?? '';
    }
    const D = C.DEFAULT_RUN_LIMITS;
    const lim = (k) => (Number.isFinite(limits[k]) && limits[k] > 0 ? Math.min(limits[k], D[k]) : D[k]); // 낮추기만(모델이 올릴 수 없음)
    const ctx = Object.freeze({
      runId, projectId: String(projectId), branchId: String(branchId), baseRevision: revision,
      allowedApps: Object.freeze(allowedApps), allowedCapabilities: Object.freeze(allowedCapabilities),
      deadlineMs: now() + lim('deadlineMs'), maxCalls: Math.max(0, Math.min(lim('maxCalls'), MAX_CALLS - sessCalls)), maxOutputBytes: lim('maxOutputBytes'),
      seed: Number.isInteger(seed) ? seed : random(4).readUInt32BE(0),
    });
    runs.set(ctx.runId, { ctx, calls: 0, revision, revs, base: { ...revs }, allowedCaps: new Set(allowedCapabilities), maxArgBytes: lim('maxArgBytes'), ended: false, held: new Set(held), inflight: new Set(), cancelled: null, releaseWanted: false });
    journal.begin(ctx, { intent: String(intent).slice(0, 500), excludedApps: want.filter((a) => !okApps.includes(a)) });
    if (held.length) journal.note(ctx.runId, { kind: 'lock', resources: held, at: 'createRun' });
    return ctx;
  }

  async function call(runId, capId, args = {}) {
    const r = typeof runId === 'string' ? runs.get(runId) : undefined;
    if (!r) { journal.call(String(runId).slice(0, 80), { capability: String(capId).slice(0, 120) }); return C.rejected(`orphan.${++orphanSeq}`, 'mcp', CODES.RUN_UNKNOWN, '모르는 runId예요(이 앱이 만든 run만 받아요)'); }
    const base = { capability: String(capId).slice(0, 120) };
    const no = (code, detail, extra = {}) => { const res = C.rejected(null, extra.route || 'mcp', code, detail, extra); res.callId = journal.reject(runId, { ...base, ...extra.entry }, res); delete res.entry; return res; };
    if (r.cancelled) return no(CODES.CANCELLED, `취소된 run이에요(${r.cancelled})`);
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
    // CODE-MODE-OPTIMIZATION-01 5절: 큰 중간 결과는 host에 둔 채 다음 부름 인자로(같은 run handle만) — worker·모델로 다시 옮기지 않음.
    // 꼴: 인자 칸 값이 정확히 { $artifact: 'art_…', as?: 'json'|'text' } · 풀어 낸 뒤 아래 크기·schema·공통 정책을 그대로 지남(검사를 건너뛰지 않음)
    const ra = resolveArtifactArgs(runId, args);
    if (!ra.ok) return no(ra.code, ra.detail);
    if (ra.used.length) { args = ra.args; journal.note(runId, { kind: 'artifact-arg', capability: base.capability, handles: ra.used }); }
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
    const revApp = cap.revisionApp || cap.app; // CMO-CAND: 상태가 다른 앱 문서 안에 사는 capability(앱 안 Pd 트랙 패치 = 작품 문서) — 그 앱 revision으로 stale 검사
    // CM-05 lock: 같은 앱·대상 쓰기는 한 run씩(잡은 것은 endRun·releaseLocks까지 — 미리 보기 동안도 남이 위에 쓰지 않게)
    const resource = write ? resourceOf(cap, e) : null;
    if (resource && !r.held.has(resource)) {
      const waitMs = Math.max(0, Math.min(lockWaitMs, r.ctx.deadlineMs - now()));
      const a = await locks.acquire(resource, runId, { waitMs });
      if (!a.ok) return no(CODES.LOCKED, a.detail, { entry: { resource } });
      if (r.ended || r.cancelled) { locks.releaseOne(resource, runId); return no(r.cancelled ? CODES.CANCELLED : CODES.RUN_ENDED, '기다리는 동안 run이 끝났어요'); }
      r.held.add(resource);
      if (a.waitedMs) journal.note(runId, { kind: 'lock-wait', resource, waitedMs: a.waitedMs });
    }
    let warnings;
    if (write && revisionOf) {
      const rr = await revRaw(revApp), cur = rr.v;
      const seen = r.revs[revApp] !== undefined ? r.revs[revApp] : r.revision;
      if (cur === null || !seen) { // CM-05: 지금 상태를 못 읽음 = stale 검사를 못 함 — 정직하게
        // 사용자 결정 11-26 14:4x(TD·Max "모르면 쓰지 않음"): unknownRevision은 앱마다 정할 수 있음(함수) · 왜 못 읽었는지(revisionWhy)를 거절 글에
        if ((typeof unknownRevision === 'function' ? unknownRevision(cap.app, cap) : unknownRevision) === 'block') { const w = rr.why || (typeof revisionWhy === 'function' ? revisionWhy(cap.app) : null); return no(CODES.REVISION_UNKNOWN, `${cap.app}의 지금 상태(revision)를 읽을 수 없어 사람이 그새 고쳤는지 확인 못 해요 — 쓰지 않음${w ? ` · 이유: ${String(w).slice(0, 200)}` : ''}`); }
        warnings = [`${CODES.REVISION_UNKNOWN}: ${cap.app}의 revision을 몰라 stale 검사를 못 했어요(lock으로 다른 실행과는 섞이지 않음 · 사람 직접 편집은 못 알아봄)`];
      } else if (cur !== seen) return no(CODES.STALE_REVISION, `${cap.app}이(가) 이 run이 본 뒤에 바뀌었어요(${seen} → ${cur}) — 덮지 않음, 다시 읽고 시작`);
    }
    // route 고르기(등록 순서 중 쓸 수 있는 첫 길)
    const why = []; let routeName = null;
    for (const n of cap.routes) { const rt = routes[n]; const a = rt ? rt.available(cap, e) : '길이 없어요'; if (a === true) { routeName = n; break; } why.push(`${n}: ${a}`); }
    if (!routeName) return no(CODES.ROUTE, why.join(' · ') || '쓸 길이 없어요');
    if (r.cancelled) return no(CODES.CANCELLED, `취소된 run이에요(${r.cancelled}) — 보내지 않음`); // lock·revision을 기다리는 사이 취소됨
    r.calls++;
    let fin; const tail = new Promise((res1) => { fin = res1; }); r.inflight.add(tail); // CM-05: 이 부름 끝(답 기록·revision 갱신까지)을 settled()가 기다림
    try { return await sendAndSettle(); } finally { r.inflight.delete(tail); fin(); maybeRelease(runId); }
    async function sendAndSettle() {
    const callId = journal.call(runId, { ...base, version: cap.version, route: routeName, routeWhy: why.join(' · '), effect: cap.effect, app: cap.app, args: C.argDigest(args) });
    let res;
    // CM-05 시간 상한: 넘으면 모델에게는 unknown(쓰기)·failed(읽기)를 바로 주고, 진짜 답은 계속 기다려 journal에 late로(lock은 그때까지 잡음 — 늦게 끝난 쓰기 위에 남이 쓰지 않게)
    const tmo = Math.max(1, Math.min(Number(cap.limits && cap.limits.timeoutMs) || callTimeoutMs, callTimeoutMs, Math.max(1, r.ctx.deadlineMs - now())));
    const real = Promise.resolve().then(() => routes[routeName].exec(cap, cap.lower ? args : pc.args, { ...e, run: r.ctx, lowered: pc.args }))
      .then((v) => v, (x) => (write ? C.unknown(null, routeName, `보낸 뒤 예외 — 됐는지 몰라요(다시 보내지 말고 읽어 보기): ${x && x.message}`) : C.failed(null, routeName, CODES.EXCEPTION, x && x.message, true)));
    r.inflight.add(real);
    let timer; let timedOut = false;
    const raced = await Promise.race([real, new Promise((res1) => { timer = setTimeout(() => { timedOut = true; res1(null); }, tmo); })]);
    clearTimeout(timer);
    if (timedOut) {
      res = write ? { ...C.unknown(null, routeName, `${tmo}ms 넘음 — 됐는지 몰라요(자동 재시도 없음 · 다시 보내지 말고 읽어 보기)`), error: { code: CODES.TIMEOUT, detail: `${tmo}ms 넘음 — 됐는지 몰라요(자동 재시도 없음 · readback)`, retryable: false } } : C.failed(null, routeName, CODES.TIMEOUT, `${tmo}ms 넘음`, true);
      const tracked = real.then(async (late) => { // 늦게 온 진짜 답: 기록 · 쓰기였으면 지금 revision을 이 run 기준으로(lock을 잡은 채라 남의 것이 아님)
        journal.late(callId, late || {});
        if (write && revisionOf && cap.rollback !== 'copy-only' && late && (late.status === 'ok' || late.status === 'failed')) { const nr = await revOf(revApp); if (nr) r.revs[revApp] = nr; }
      }).catch(() => {}).finally(() => { r.inflight.delete(tracked); maybeRelease(runId); });
      r.inflight.delete(real); r.inflight.add(tracked); // settled()는 늦은 답 기록까지 기다림
    } else { res = raced; r.inflight.delete(real); }
    res = { ...res, callId, route: routeName, ...(warnings ? { warnings } : {}) };
    const ob = bytesOf(res.data) + bytesOf(res.text ?? '');
    if (ob > r.ctx.maxOutputBytes) { // CM-05: 상태(쓰기 됐음)는 그대로 · 원본 전체는 이 run 범위 handle로(범위 읽기) — 보관 한도를 넘으면 예전처럼 자르고 그렇다고 적음
      const full = res.data !== undefined ? JSON.stringify(res.data) : String(res.text ?? '');
      const put = artifacts.put(runId, full);
      if (put.ok) res = { ...res, data: undefined, text: undefined, artifactIds: [put.handle], artifact: { handle: put.handle, bytes: put.bytes, json: res.data !== undefined }, preview: full.slice(0, 1024) };
      else { const keep = Math.max(0, r.ctx.maxOutputBytes - 256); res = { ...res, data: undefined, text: full.slice(0, keep), truncated: { bytes: ob, limit: r.ctx.maxOutputBytes, code: CODES.OUTPUT_TOO_BIG, artifact: put.code } }; }
    }
    // CMO-CAND: 후보 쓰기(copy-only — 앱을 안 바꿈)는 기준을 옮기지 않음(그 사이 사람 편집을 우리 것으로 삼지 않게)
    if (write && revisionOf && cap.rollback !== 'copy-only' && (res.status === 'ok' || res.status === 'failed')) { const nr = await revOf(revApp); r.revs[revApp] = nr ?? ''; r.revision = nr ?? ''; if (nr) res.revision = nr; } // 우리 쓰기(실패해도 장면이 바뀌었을 수 있음)로 바뀐 revision을 이 run의 기준으로 // 우리 쓰기로 바뀐 revision을 이 run의 기준으로
    journal.settle(callId, res);
    return res;
    }
  }

  function resolveArtifactArgs(runId, args) {
    const out = {}, used = [];
    for (const [k, v] of Object.entries(args)) {
      const ref = v && typeof v === 'object' && !Array.isArray(v) && typeof v.$artifact === 'string' && Object.keys(v).every((x) => x === '$artifact' || x === 'as') ? v : null;
      if (!ref) { out[k] = v; continue; }
      let text = '', off = 0;
      for (;;) { const a = artifacts.read(runId, ref.$artifact, { offset: off, limit: 1 << 16 }); if (!a.ok) return { ok: false, code: CODES.SCHEMA, detail: `${k}: ${a.detail}` }; text += a.text; off += a.text.length; if (a.done || !a.text.length) break; }
      if (ref.as === 'text') out[k] = text;
      else { try { out[k] = JSON.parse(text); } catch { return { ok: false, code: CODES.SCHEMA, detail: `${k}: handle 내용이 JSON이 아니에요(as:'text'로)` }; } }
      used.push(ref.$artifact);
    }
    return { ok: true, args: out, used };
  }

  /** lock 놓기: 진행 중(시간 넘은 뒤 아직 안 끝난) 부름이 있으면 그것이 끝난 뒤에 */
  function maybeRelease(runId) {
    const r = runs.get(runId); if (!r || !r.releaseWanted || r.inflight.size) return;
    for (const h of r.held) locks.releaseOne(h, runId);
    if (r.held.size) journal.note(runId, { kind: 'unlock', resources: [...r.held] });
    r.held.clear(); r.releaseWanted = false;
  }
  function releaseLocks(runId) { const r = runs.get(runId); if (!r) return false; r.releaseWanted = true; maybeRelease(runId); return true; }
  /** 끝 — artifact 정리 · lock 놓기(keepLocks: 미리 보기처럼 채택·버림까지 잡아 둘 때 — 그때 releaseLocks) */
  function endRun(runId, { keepLocks = false } = {}) {
    const r = runs.get(runId); if (!r) return false;
    artifacts.drop(runId);
    if (!keepLocks) releaseLocks(runId);
    if (r.ended) return false;
    r.ended = true; return journal.end(runId, 'ended');
  }
  /** 취소: 그 뒤 call은 cancelled · 진행 중 부름은 계속 끝까지 기다림(되돌리기·readback은 reconcile) · lock은 그대로(reconcile이 끝날 때까지) */
  function cancel(runId, reason = '취소') {
    const r = runs.get(runId); if (!r) return { ok: false, detail: '모르는 runId' };
    if (!r.cancelled) { r.cancelled = String(reason).slice(0, 200); journal.note(runId, { kind: 'cancel', reason: r.cancelled, inflight: r.inflight.size }); }
    if (!r.ended) { r.ended = true; journal.end(runId, 'cancelled'); }
    return { ok: true, inflight: r.inflight.size };
  }
  /** 진행 중 부름이 다 끝나기를 waitMs까지 → { settled, pending } */
  async function settled(runId, waitMs = 30000) {
    const r = runs.get(runId); if (!r) return { settled: true, pending: 0 };
    if (!r.inflight.size) return { settled: true, pending: 0 };
    let timer; await Promise.race([Promise.allSettled(r.inflight), new Promise((res1) => { timer = setTimeout(res1, waitMs); })]); clearTimeout(timer);
    return { settled: !r.inflight.size, pending: r.inflight.size };
  }
  /** reconcile이 보는 것: 앱마다 run 시작 baseline · 이 run 마지막 쓰기 뒤 revision · 잡은 자원 · 진행 중 수 */
  const runInfo = (runId) => { const r = runs.get(runId); return r ? { runId, base: { ...r.base }, known: { ...r.revs }, held: [...r.held], inflight: r.inflight.size, cancelled: r.cancelled, ended: r.ended } : null; };
  const readArtifact = (runId, handle, range) => (runs.has(runId) ? artifacts.read(runId, handle, range) : { ok: false, code: 'bad-handle', detail: '모르는 runId' });
  const only = (runId) => (runId && runs.get(runId) ? runs.get(runId).allowedCaps : undefined);
  const search = (query, opts = {}) => registry.search(env().av, query, { ...opts, only: only(opts.runId) });
  const describe = (ids, opts = {}) => registry.describe(env().av, ids, only(opts.runId));
  const inspect = (runId) => (runs.has(runId) ? journal.get(runId) : null);
  return { createRun, call, endRun, cancel, settled, releaseLocks, runInfo, readArtifact, search, describe, inspect, last: () => journal.last(), runs: () => journal.list(), journal, locks, revisionOf: revisionOf ? revOf : null };
}

module.exports = { createBroker, mcpRoute, patchControlRoute };
