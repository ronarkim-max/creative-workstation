'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-03 — Code Mode 쓰기 run의 상태 기계(설계 7절): Prepared → Running → Preview → Committed | RolledBack,
 * 오류·취소·응답 유실 → Reconciling → RolledBack(복구 readback 확인) | Blocked(복구 불확실 — UNKNOWN을 정직하게).
 *
 *  begin()    run 시작 때 baseline 캡처: Blender = 사이드카 'mcp log'(장면 지문·마지막 기록 번호) + 장면 정보(diff 기준) · 앱 = 작품 revision.
 *             그 뒤 broker.createRun(서버가 runId·한도). broker는 revisionOf로 앱마다 baseline을 고정 — 쓰기 전 지금과 다르면
 *             STALE_REVISION으로 거절(사람이 그새 Blender나 작품을 고쳤으면 덮지 않음).
 *  (worker)   tools.call → broker(같은 정책·journal '보냄' 먼저) → cm-write native route(Blender = 사이드카 실행 전 장면 사본 / 작품 = 후보만).
 *  finish()   worker 결과가 ok가 아니면(throw·시간 초과·crash·한도) → rollback. ok면 preview(실제 diff: Blender readback 전/후 · 작품 후보 planFromAI).
 *  commit()   부분 채택(parts) — 채택한 것만 화면에 보냄('cm-commit'): 화면이 작품 명령 한 칸 + Blender 걸음을 runGrouped 한 칸으로.
 *             채택 안 한 Blender 쪽은 되돌림. 화면이 거절(stale 등)하면 Blender도 되돌리고 readback으로 확인.
 *  rollback() run ID로: 사이드카 기록에서 baseline 뒤 첫 기록을 'mcp revert' → 다시 읽어 지문 = baseline이면 rolled-back, 아니면 blocked(UNKNOWN).
 *             작품 후보는 문서 밖이라 버리면 끝(copy-only).
 * CMO-BTX(사용자 11-25 18:18 결정 2 "코드로" — 32칸 한도 늘리기 금지): run 하나 = 사이드카 체크포인트(pin) 하나.
 *   begin이 lock 다음 pin(run 시작 장면 사본 1개)을 뜸 — 못 뜨면 run을 시작하지 않음(복구를 보장 못 하면 시작 전 거절).
 *   run 안 쓰기는 사본을 따로 뜨지 않고 기록만(내부 변경 32·33·100·수백 번이어도 pin 하나로 시작 상태에) · rollback = 'mcp restore <pin>' → readback 지문 = baseline.
 *   commit = pin을 'keep'(사용자 Ctrl+Z 한 칸 = run 하나 — 내부 변경 횟수와 분리) · 끝난 pin은 unpin.
 *   되돌리기 전 기록 사슬(전 기록의 after = 다음 기록의 before, 마지막 after = 지금)을 맞대 봄 — 기록 밖 변경(사람·앱의 다른 편집)이 끼었으면 덮지 않고 blocked.
 * 자동 재시도 없음 · 디스크에 안 씀(사이드카의 사본 journal은 기존 임시 폴더).
 * ASSUMPTION CM03-SERIAL: 같은 사이드카를 다른 쓰기(직접 MCP 부름·다른 run)가 동시에 쓰지 않는다고 본다 — 앱별 lock은 CM-05.
 *   (그 사이에 다른 기록이 끼면 지문이 달라져 stale/blocked로 멈춤 — 덮지는 않음)
 */
const { createBroker } = require('./cm-broker.cjs');
const C = require('./cm-contract.cjs');
const { withWrites, writeRoute, GEN, WRITE_CAPS, DEFAULT_EXTRA, codeSha } = require('./cm-write.cjs');
const { tdBuildCode } = require('./ai-mcp-td.cjs');
const BC = require('./blender-checkpoint.cjs'); // CMO-BTX 체크포인트 공통(직접 MCP AI 부름과 함께 씀)
const NARROW = new Set([...WRITE_CAPS.map((c) => c.id), ...DEFAULT_EXTRA]); // CMO-CAPS: 기본 허락 = 읽기 + 이것(사용자 11-25 18:18 결정 1·3)

/** 사용자 결정 11-26 14:4x "모르면 쓰지 않음": TD·Max 구조 지문을 못 읽으면 그 쓰기를 거절(읽기·되돌리기·사람 정리 길은 그대로) — FX-04 */
const EXT_BLOCK = new Set(['td', 'max']);
const STATES = Object.freeze(['running', 'preview', 'committed', 'rolled-back', 'blocked']);

function sceneDiff(before, after) {
  const by = (s) => new Map(((s && s.objects) || []).map((o) => [o.name, o]));
  const a = by(before), b = by(after), out = [];
  for (const [n, o] of b) {
    const p = a.get(n);
    if (!p) out.push({ object: n, change: 'added', type: o.type });
    else if (JSON.stringify(p.location) !== JSON.stringify(o.location)) out.push({ object: n, change: 'location', before: p.location, after: o.location });
  }
  for (const n of a.keys()) if (!b.has(n)) out.push({ object: n, change: 'removed' });
  return out;
}

/**
 * @param {object} o
 * @param {object} o.registry  cm-registry createRegistry()
 * @param {object} o.journal   cm-journal createJournal()
 * @param {{internal: (req: object) => Promise<object>}} [o.car]  사이드카 관리자(blender-sidecar.cjs createBlenderSidecar)
 * @param {{ask: (q: object) => Promise<{ok: boolean, text?: string, error?: string}>}} [o.app]  화면 질문(cm- op)
 * @param {() => object} [o.av]  연결 상태({ blender:{ok}, app:{ok} })
 * @param {object} [o.routes]   더 붙일 route(mcp 등)
 */
/**
 * CMO-CAPS: o.ext = 실물에 바로 쓰는 앱(Max·TD)의 run 되돌리기 — 직접 길 AI 카드 되돌리기와 같은 함수(ai-mcp undoOne)를 주입:
 *   undo({max:[varname], td:[path]}) → {ok, text} · check({max, td}) → {max:[아직 있는 것], td:[…]} | null(못 읽음) · forget({max, td})(세션 기록에서 뺌)
 */
function createRunTx({ registry, journal, car = null, app = null, pd = null, av = () => ({}), routes = {}, session = () => null, now = Date.now, locks, lockWaitMs, ext = null, pdTx = null, pdVerify } = {}) { // CMO-CAND: pd = 앱 안 Pd 화면 질문({ask}) — Pd 쓰기 후보
  const txs = new Map();
  const reg = withWrites(registry);
  const log = () => BC.readLog(car, GEN); // 체크포인트 공통 부분(blender-checkpoint.cjs — 직접 MCP AI 부름과 같은 함수)
  const mcp = (action, extra = {}) => car.internal({ type: 'mcp', action, gen: GEN, ...extra }).catch((e) => ({ ok: false, error: e.message }));
  /** 끝난 run의 체크포인트 정리(채택해 keep한 것은 그대로 — 사용자 Ctrl+Z용) */
  const dropPin = async (tx) => { const b = tx.baseline.blender; if (b && b.pin && !b.pinKept && !b.pinDropped) { b.pinDropped = true; await mcp('unpin', { pin: b.pin }); } };
  const sceneInfo = async () => {
    const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'get_scene_info', params: {} }, gen: GEN });
    return r && r.ok && r.answer && r.answer.status === 'success' ? r.answer.result : null;
  };
  const appRevision = async () => {
    const r = await app.ask({ op: 'cm-revision' });
    if (!r || !r.ok) throw new Error(`작품 revision을 못 읽어요: ${(r && r.error) || '답 없음'}`);
    return String(JSON.parse(r.text).revision);
  };
  async function revisionOf(a) {
    if (a === 'blender') return car ? `b:${(await log()).hash}` : '';
    if (a === 'app') return app ? `a:${await appRevision()}` : '';
    if ((a === 'td' || a === 'max') && ext && typeof ext.revision === 'function') { // FX-04: 허브 읽기 구조 지문(cm-ext-revision.cjs) · 모르면 '?<이유>'(broker = 모름 · 이유는 이 읽기의 것)
      if (typeof ext.revision.detailed !== 'function') return (await ext.revision(a)) ?? '';
      const d = await ext.revision.detailed(a); return d.fp || `?${d.why || '모름'}`;
    }
    if (a !== '*') return ''; // 그 밖의 앱(예: 따로 도는 Pd 엔진) — revision 공급자 없음(CM-04 그대로 · stale 검사 꺼짐을 정직하게)
    return app ? `a:${await appRevision()}` : ''; // '*' = 작품 기준
  }
  const wr = writeRoute({ car, app, pd, txOf: (id) => txs.get(id), pdTx, ...(pdVerify !== undefined ? { pdVerify } : {}) });
  // CM-06: 다른 native 길(예: 따로 도는 Pd 엔진 — cap.via 있음)이 오면 via로 나눔 · 없으면 예전 그대로
  const native = routes.native ? { available: (cap) => (cap.via ? routes.native.available(cap) : wr.available(cap)), exec: (cap, a, env) => (cap.via ? routes.native.exec(cap, a, env) : wr.exec(cap, a, env)) } : wr;
  // CODE-MODE-OPTIMIZATION-01 5절(CM-07 B arm 발견 고침): mcp 길(ai-mcp의 같은 call)로 보낸 Blender 코드 실행도 이 run의 쓰기로 셈 —
  // 보내기 **전에** code_sha를 적고(답이 사라져도 사이드카 기록에서 알아봄) 답의 기록 번호를 남김 → rollback·commit·preview가 native 길과 같게 봄.
  // 낮춘 인자(lower — batch.set_transform 등)는 낮춘 글을 보냄(직접 길 도구는 code만 받음).
  const trackMcp = (rt) => (rt ? { available: rt.available, exec: async (cap, a, env) => {
    const code = cap.tool === 'blender_execute_code';
    const args = cap.lower ? env.lowered : a;
    const tx0 = env.run ? txs.get(env.run.runId) : null;
    const tx = code ? tx0 : null;
    if (tx) tx.sentShas.add(codeSha(String(args.code)));
    // CMO-CAPS: Max·TD — 보내기 **전에** 이 run이 만들 것을 적음(답이 사라져도 되돌릴 때 지움 · 없는 것을 지우는 것은 아무 일 없음)
    const pre = tx0 && cap.id === 'max.object.add' && typeof args.varname === 'string' ? { max: [args.varname] } : tx0 && cap.id === 'td.network.build' ? { td: (tdBuildCode(args).paths || []) } : null;
    if (pre) { for (const v of pre.max || []) if (!tx0.ext.max.includes(v)) tx0.ext.max.push(v); for (const p of pre.td || []) if (!tx0.ext.td.includes(p)) tx0.ext.td.push(p); }
    const r = await rt.exec(cap, args, env);
    const d = r && r.data && typeof r.data === 'object' ? r.data : null;
    if (tx && d && Number.isInteger(d.entry)) tx.blenderEntries.push({ entry: d.entry, at: Date.now(), cap: cap.id, ok: r.status === 'ok', via: 'mcp' });
    if (tx0 && cap.id === 'max.object.remove' && r && r.status === 'ok') tx0.ext.max = tx0.ext.max.filter((v) => v !== args.varname); // 이 run이 더하고 스스로 지움
    return r;
  } } : rt);
  const broker = createBroker({ registry: reg, journal, routes: { ...routes, ...(routes.mcp ? { mcp: trackMcp(routes.mcp) } : {}), native }, session, av, revisionOf, now, unknownRevision: (a) => (EXT_BLOCK.has(a) ? 'block' : 'warn'), ...(locks ? { locks } : {}), ...(lockWaitMs !== undefined ? { lockWaitMs } : {}) }); // CM-05: lock = 앱 본체 하나(shared)

  async function begin({ intent = '', capabilities, apps: apps0, limits, seed } = {}) {
    const base = { blender: null, app: null };
    const a = av();
    // CMO-CAPS: 기본 앱 = 지금 실제로 붙은 앱(예전 고정 ['blender','app'] — Max·TD가 붙어도 run에서 빠졌음) · 부른 쪽이 주면 그대로
    const apps = Array.isArray(apps0) ? apps0 : [...new Set(['blender', 'app', ...C.APPS.filter((k) => a[k] && a[k].ok)])];
    // 기본 허락 = 읽기 + cm-write WRITE_CAPS(CM-03 좁은 write + CMO-5 blender.batch.* — batch.exec의 bpy 글은 직접 MCP blender_execute_code와 같은 검사 차례: 공통 정책 → 사이드카 check_code·제한 builtins·실행 전 사본. 그 밖의 쓰기는 부른 쪽이 capabilities로 줄 때만)
    const caps = Array.isArray(capabilities) ? capabilities : reg.connected(a).filter((c) => c.effect === 'read' || NARROW.has(c.id)).map((c) => c.id);
    // CM-05: lock 먼저(createRun이 쓰기 자원 — 같은 Blender 사이드카 — 을 잡음, 다른 run이 미리 보기로 잡고 있으면 기다리고 넘으면 locked) → 그다음 baseline
    let ctx;
    try { ctx = await broker.createRun({ intent, apps, capabilities: caps, limits, lock: true, ...(Number.isInteger(seed) ? { seed } : {}) }); } catch (e) { // CM-06: 실험 seed(재현 정보 — 정수만)
       return C.rejected(null, 'native', C.CODES.ROUTE, `baseline을 못 잡아 시작하지 않았어요: ${e.message}`);
    }
    if (!ctx || !ctx.runId) return ctx;
    try {
      if (car && a.blender && a.blender.ok && apps.includes('blender')) {
        const l = await log();
        const p = await mcp('pin', { label: String(intent || '').slice(0, 100) });
        if (!p || !p.ok || !Number.isInteger(p.pin)) throw new Error(`run 체크포인트를 못 만들었어요 — 복구를 보장 못 해 시작하지 않음(${(p && p.error) || '답 없음'})`);
        if (String(p.hash) !== l.hash) { await mcp('unpin', { pin: p.pin }); throw new Error('체크포인트를 뜨는 사이 Blender 장면이 바뀌었어요 — 다시 시작'); }
        base.blender = { hash: l.hash, lastEntry: l.lastEntry, pin: p.pin, pinFrom: p.from, scene: await sceneInfo() };
      }
      if (app && a.app && a.app.ok && apps.includes('app')) base.app = { revision: await appRevision() };
    } catch (e) { if (base.blender && base.blender.pin) await mcp('unpin', { pin: base.blender.pin }); broker.endRun(ctx.runId); return C.rejected(null, 'native', C.CODES.ROUTE, `baseline을 못 잡아 시작하지 않았어요: ${e.message}`); }
    txs.set(ctx.runId, { runId: ctx.runId, state: 'running', baseline: base, blenderEntries: [], sentShas: new Set(), staged: [], music: [], pd: null, ext: { max: [], td: [] }, extKept: false, extUndone: false, preview: null, outcome: null, at: now() });
    return ctx;
  }

  /** 이 run의 Blender 기록(baseline 뒤) — 우리 답이 사라졌어도(시간 초과) 사이드카 기록에서 찾음 */
  async function runEntries(tx) {
    if (!tx.baseline.blender) return { entries: [], hash: null };
    // 우리 첫 기록 뒤에 남의 기록(다른 쓰기)이 끼었으면 foreign(덮지 않음) · CMO-BTX 기록 사슬(baseline 지문 → before→after → 지금 지문)이 끊기면 outside
    const b = tx.baseline.blender;
    return BC.chainState(await log(), { hash: b.hash, lastEntry: b.lastEntry, mine: (e) => tx.sentShas.has(e.code_sha), pin: b.pin || null });
  }

  async function rollbackBlender(tx) {
    if (!tx.baseline.blender) return { status: 'none' };
    let st;
    try { st = await runEntries(tx); } catch (e) { return { status: 'unknown', detail: e.message }; }
    if (st.hash === tx.baseline.blender.hash && !st.outside) { await dropPin(tx); return { status: 'rolled-back', detail: st.entries.length ? '장면이 이미 baseline과 같음' : 'Blender 쓰기 없음', readback: st.hash }; }
    if (!st.entries.length) { await dropPin(tx); return { status: 'unknown', mine: 0, detail: '이 run의 Blender 기록이 없는데 장면이 baseline과 달라요(사람·다른 쓰기 또는 실행기 재시작) — 덮지 않음', readback: st.hash }; } // 지킬 이 run 쓰기가 없음 → 체크포인트도 정리
    if (st.foreign.length) return { status: 'unknown', detail: `이 run의 Blender 쓰기 뒤에 다른 쓰기 ${st.foreign.length}개가 끼었어요 — 되돌리면 그것까지 지워져 덮지 않음(사람 확인)`, readback: st.hash };
    if (st.outside) return { status: 'unknown', detail: `이 run 사이에 기록 밖 Blender 변경이 있었어요(기록 ${st.gaps.join(',') || '끝'} 앞 — 사람·앱의 다른 편집) — 되돌리면 그것까지 지워져 덮지 않음(사람 확인)`, readback: st.hash };
    if (tx.baseline.blender.pin) { // CMO-BTX: 체크포인트로 한 번에(내부 변경 수와 무관)
      if (!st.pinAlive) return { status: 'unknown', detail: `run 체크포인트(pin ${tx.baseline.blender.pin})가 없어졌어요(실행기 재시작 등) — 되돌림 확인 못 함`, readback: st.hash };
      const r = await BC.restorePin(car, GEN, tx.baseline.blender.pin, tx.baseline.blender.hash);
      if (r.ok) { await dropPin(tx); return { status: 'rolled-back', detail: `Blender: run 체크포인트로 되돌림(이 run 쓰기 ${st.entries.length}번 · readback 지문 = baseline)`, readback: r.back, writes: st.entries.length }; }
      return { status: 'unknown', detail: `Blender 되돌림을 확인 못 함(${r.error})`, readback: r.back };
    }
    const first = Math.min(...st.entries.map((e) => e.id));
    const r = await car.internal({ type: 'mcp', action: 'revert', entry: first, gen: GEN }).catch((e) => ({ ok: false, error: e.message }));
    let back = null; try { back = (await log()).hash; } catch { /* 아래에서 unknown */ }
    if (back === tx.baseline.blender.hash) return { status: 'rolled-back', detail: `Blender: 기록 ${first}부터 되돌림(readback 지문 = baseline)`, readback: back };
    return { status: 'unknown', detail: `Blender 되돌림을 확인 못 함(${r && r.ok ? '되돌렸지만 지문이 baseline과 다름' : (r && r.error) || '답 없음'})`, readback: back };
  }

  const extAny = (tx) => tx.ext.max.length + tx.ext.td.length > 0;
  /** CMO-CAND: 작품 후보 전부(단계·시퀀서·앱 안 Pd 글) — 화면 cm-preview·cm-commit에 한꺼번에 */
  const pdCand = (tx) => (tx.pd && tx.pd.patch !== tx.pd.base ? { patch: tx.pd.patch, expect: tx.pd.base, track: tx.pd.track } : null);
  const appAny = (tx) => tx.staged.length > 0 || tx.music.length > 0 || !!pdCand(tx);
  const appCand = (tx) => ({ steps: tx.staged.slice(), music: tx.music.slice(), pd: pdCand(tx) });
  /** CMO-CAPS: 이 run이 Max·TD에 더한 것 지우고 다시 읽어 확인 — 남았거나 못 읽으면 unknown(덮지 않음·정직하게) */
  async function undoExt0(tx, why) {
    if (!extAny(tx)) return { status: 'none' };
    const u = { max: tx.ext.max.slice(), td: tx.ext.td.slice() };
    if (!ext) return { status: 'unknown', detail: `Max·TD 되돌리기 길이 없어요 — 이 run이 더한 것(${[...u.max, ...u.td].join(', ').slice(0, 300)})이 남았을 수 있음` };
    let r; try { r = await ext.undo(u); } catch (e) { r = { ok: false, text: e.message }; }
    let left = null; try { left = await ext.check(u); } catch { left = null; }
    if (!left) return { status: 'unknown', detail: `${why}: Max·TD 지우기를 다시 읽어 확인 못 함(${String((r && r.text) || '').slice(0, 300)})`, ext: u };
    const still = [...(left.max || []), ...(left.td || [])];
    if (still.length) return { status: 'unknown', detail: `${why}: 아직 남음 ${still.join(', ').slice(0, 300)}`, ext: u };
    try { if (ext.forget) await ext.forget(u); } catch { /* 세션 기록 정리 실패는 결과에 영향 없음 */ }
    tx.ext = { max: [], td: [] };
    return { status: 'rolled-back', detail: `${why}: Max ${u.max.length}·TD ${u.td.length}개 지움(readback 확인)`, ext: u };
  }

  async function rollback(runId, reason = '취소', { keepLocks = false } = {}) { // keepLocks: 다른 앱(따로 도는 Pd 엔진 — cm-create)을 이어 되돌릴 때 부른 쪽이 놓음
    const tx = txs.get(runId);
    if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    if (tx.state === 'committed' || tx.state === 'rolled-back') return { status: 'ok', state: tx.state, detail: `이미 ${tx.state}` };
    broker.endRun(runId, { keepLocks: true }); // 되돌리는 동안 lock을 잡은 채(남이 그 사이에 쓰지 않게)
    const st0 = await broker.settled(runId, 30000); // CM-05: 시간 넘은 쓰기가 아직 돌면 끝날 때까지(늦게 바뀐 장면까지 되돌리게)
    const b = st0.settled ? await rollbackBlender(tx) : { status: 'unknown', detail: `시간 넘은 쓰기 ${st0.pending}개가 아직 안 끝남 — 되돌리지 않음(lock 잡은 채 · 사람 확인)` };
    const e = st0.settled ? await undoExt0(tx, '되돌림') : (extAny(tx) ? { status: 'unknown', detail: '시간 넘은 쓰기가 아직 안 끝나 Max·TD는 되돌리지 않음' } : { status: 'none' });
    // 확인 못 했고 이 run 쓰기가 장면에 남았을 수 있으면(blocked) lock을 그대로 — 그 위에 다른 쓰기가 섞이지 않게(사람이 확인 뒤 release(runId)).
    // 이 run 쓰기가 하나도 없으면(남이 바꿔 blocked) 지킬 것이 없어 놓음
    if (b.status !== 'unknown' || b.mine === 0) { if (!keepLocks) broker.releaseLocks(runId); } else tx.lockKept = true;
    const dropped = tx.staged.length, droppedM = tx.music.length, droppedP = pdCand(tx) ? 1 : 0; tx.staged = []; tx.music = []; tx.pd = null;
    tx.state = b.status === 'unknown' || e.status === 'unknown' ? 'blocked' : 'rolled-back';
    tx.outcome = { reason: String(reason).slice(0, 300), blender: b, app: { status: 'rolled-back', detail: dropped || droppedM || droppedP ? `후보 버림(작품은 그대로): 단계 ${dropped} · 시퀀서 연산 ${droppedM} · 앱 안 Pd 글 ${droppedP}` : '작품 후보 없음' }, ...(e.status !== 'none' ? { ext: e } : {}) };
    return { status: tx.state === 'blocked' ? 'unknown' : 'ok', state: tx.state, ...tx.outcome };
  }

  async function preview(runId) {
    const tx = txs.get(runId);
    if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    const out = { runId, blender: null, app: null };
    if (tx.baseline.blender) {
      const st = await runEntries(tx);
      out.blender = { before: tx.baseline.blender.hash, after: st.hash, changed: st.hash !== tx.baseline.blender.hash, entries: st.entries.map((e) => e.id), diff: sceneDiff(tx.baseline.blender.scene, await sceneInfo()), writes: tx.blenderEntries.length };
    }
    if (appAny(tx)) {
      const r = await app.ask({ op: 'cm-preview', ...appCand(tx) });
      out.app = { steps: tx.staged.slice(), ...(tx.music.length ? { music: tx.music.length } : {}), ...(pdCand(tx) ? { pd: { chars: tx.pd.patch.length, calls: tx.pd.calls } } : {}), ok: !!(r && r.ok), ...(r && r.ok ? { preview: JSON.parse(r.text) } : { error: (r && r.error) || '화면 답 없음' }) };
    }
    if (extAny(tx)) out.ext = { max: tx.ext.max.slice(), td: tx.ext.td.slice(), note: 'Max·TD에 이미 들어가 있음(앱이 만든 우리 패치·/cw_ai 안 · 버리면 지우고 다시 읽어 확인)' };
    tx.preview = out; tx.state = 'preview';
    return out;
  }

  /** worker 결과로 마무리: ok → preview · 그 밖(throw·시간·crash·한도·취소) → rollback */
  async function finish(runId, worker, { keepLocks = false } = {}) {
    const tx = txs.get(runId);
    if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    broker.endRun(runId, { keepLocks: true }); // 미리 보기 동안 Blender 후보 위에 남이 쓰지 않게 — commit·rollback에서 놓음
    if (!worker || worker.status !== 'ok') return { worker: worker && worker.status, ...(await rollback(runId, `worker ${worker && worker.status}: ${worker && worker.error && (worker.error.message || worker.error.code || worker.error)}`, { keepLocks })) };
    const calls = (journal.get(runId) || { calls: [] }).calls;
    const bad = calls.find((c) => c.effect && c.effect !== 'read' && (c.status === 'unknown' || c.status === 'sent'));
    if (bad) return { worker: 'ok', ...(await rollback(runId, `쓰기 ${bad.capability}의 결과를 몰라요(${bad.status})`, { keepLocks })) };
    const pv = await preview(runId);
    if (pv.blender && !pv.blender.changed && !pv.blender.entries.length) await dropPin(tx); // CMO-BTX: Blender 후보 없음 → 체크포인트 정리(채택 때 Blender 걸음 없음)
    if (!keepLocks && (!pv.blender || !pv.blender.changed) && !extAny(tx)) broker.releaseLocks(runId); // 지킬 Blender 후보가 없으면 lock을 바로 놓음(작품 후보는 copy-only — 채택 때 revision으로 지킴)
    return { worker: 'ok', status: 'ok', state: 'preview', preview: pv };
  }

  /** 부분 채택: parts ⊆ ['blender','app'] — 채택 = 화면 실행 취소 한 칸(runGrouped) */
  async function commit(runId, { parts = ['blender', 'app', 'max', 'td'], label, keepLocks = false } = {}) {
    const rel = () => { if (!keepLocks) broker.releaseLocks(runId); };
    const tx = txs.get(runId);
    if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    if (tx.state !== 'preview') return C.rejected(null, 'native', C.CODES.RUN_ENDED, `미리 보기 상태가 아니에요(${tx.state})`);
    if (!app) return C.rejected(null, 'native', C.CODES.ROUTE, '화면이 없어 실행 취소 한 칸을 만들 수 없어요 — 채택하지 않음');
    const wantB = parts.includes('blender'), wantA = parts.includes('app');
    let blender = null, notes = [];
    const st = tx.baseline.blender ? await runEntries(tx) : null;
    if (st && st.hash !== tx.baseline.blender.hash) {
      if (wantB) {
        if (!st.entries.length || st.foreign.length) { tx.state = 'blocked'; return { status: 'unknown', state: 'blocked', error: { code: C.CODES.STALE_REVISION, detail: 'Blender 장면에 이 run 것이 아닌 쓰기가 섞였어요 — 채택하지 않음(사람 확인)' } }; }
        if (tx.preview && tx.preview.blender && tx.preview.blender.after !== st.hash) { const rb = await rollback(runId, 'Blender가 미리 보기 뒤에 바뀜', { keepLocks }); return { ...rb, status: 'rejected', error: { code: C.CODES.STALE_REVISION, detail: 'Blender 장면이 미리 보기 뒤에 바뀌었어요 — 채택하지 않음' } }; }
        if (st.outside) { tx.state = 'blocked'; return { status: 'unknown', state: 'blocked', error: { code: C.CODES.STALE_REVISION, detail: '이 run 사이에 기록 밖 Blender 변경이 있었어요 — 채택하지 않음(사람 확인)' } }; }
        blender = { entry: Math.min(...st.entries.map((e) => e.id)), before: tx.baseline.blender.hash, after: st.hash, ...(tx.baseline.blender.pin ? { pin: tx.baseline.blender.pin } : {}) };
      } else { const b = await rollbackBlender(tx); notes.push(`Blender 안 채택: ${b.detail}`); if (b.status === 'unknown') { tx.state = 'blocked'; return { status: 'unknown', state: 'blocked', blender: b }; } }
    }
    // CMO-CAPS: Max·TD — 채택 안 한 쪽은 지우고 확인 · 채택한 쪽은 Ctrl+Z 한 칸의 cm-ext 걸음으로
    const wantM = parts.includes('max'), wantT = parts.includes('td');
    if (extAny(tx) && (!wantM || !wantT)) {
      const keep = { max: wantM ? tx.ext.max : [], td: wantT ? tx.ext.td : [] };
      const drop = { max: wantM ? [] : tx.ext.max, td: wantT ? [] : tx.ext.td };
      tx.ext = drop; const e = await undoExt0(tx, '안 채택'); tx.ext = { max: keep.max.slice(), td: keep.td.slice() };
      if (e.status === 'unknown') { tx.state = 'blocked'; return { status: 'unknown', state: 'blocked', ext: e }; }
      if (e.status !== 'none') notes.push(e.detail);
    }
    const extStep = extAny(tx) ? { runId, max: tx.ext.max.slice(), td: tx.ext.td.slice() } : null;
    const cand = wantA ? appCand(tx) : { steps: [], music: [], pd: null };
    if (!wantA && appAny(tx)) notes.push(`작품 후보 안 채택(버림): 단계 ${tx.staged.length} · 시퀀서 연산 ${tx.music.length} · 앱 안 Pd 글 ${pdCand(tx) ? 1 : 0}`);
    if (!blender && !cand.steps.length && !cand.music.length && !cand.pd && !extStep) { await dropPin(tx); tx.state = 'committed'; tx.outcome = { empty: true, notes }; rel(); return { status: 'ok', state: 'committed', empty: true, notes }; }
    const r = await app.ask({ op: 'cm-commit', runId, label: String(label || `Code Mode run ${runId.slice(-6)}`).slice(0, 120), ...cand, baseRevision: tx.baseline.app ? tx.baseline.app.revision : null, blender, ...(extStep ? { ext: extStep } : {}) });
    if (!r || !r.ok) {
      const rb = await rollback(runId, `화면이 채택을 거절: ${(r && r.error) || '답 없음'}`, { keepLocks });
      return { ...rb, status: rb.state === 'blocked' ? 'unknown' : 'rejected', error: { code: /stale/.test(String(r && r.error)) ? C.CODES.STALE_REVISION : C.CODES.TOOL_ERROR, detail: String((r && r.error) || '화면 답 없음').slice(0, 600) } };
    }
    if (blender && blender.pin) { // CMO-BTX: 사용자 Ctrl+Z 한 칸이 쓸 체크포인트로 남김
      const k = await mcp('keep', { pin: blender.pin });
      if (k && k.ok) tx.baseline.blender.pinKept = true; else notes.push(`Blender 체크포인트를 남기지 못했어요(Ctrl+Z가 첫 기록 되돌리기로 감 — 32칸이 지났으면 거절됨): ${(k && k.error) || '답 없음'}`);
    } else await dropPin(tx);
    if (extStep) tx.extKept = true;
    // 사용자 11-26 09:2x 답 4: 작품 Pd 트랙이 이 채택으로 바뀌었으면 설치한 Pd MCP 번호 맞추기 한 번(실패해도 채택 그대로 · 이유를 카드에)
    const pdResync = cand.pd ? await require('./cm-candidates.cjs').pdResyncAfterAdopt({ ext, pd }) : null;
    if (pdResync && pdResync.status === 'failed') notes.push(pdResync.detail);
    tx.state = 'committed'; tx.outcome = { notes, screen: r.text, ...(pdResync ? { pdResync } : {}) }; rel();
    return { status: 'ok', state: 'committed', text: r.text, notes, ...(pdResync ? { pdResync } : {}) };
  }

  /** CMO-CAPS: 채택한 run의 Max·TD를 되돌림(화면 Ctrl+Z의 cm-ext 걸음 — 화면은 runId만 보냄 · 이 run이 더한 것만) */
  async function undoExt(runId) {
    const tx = txs.get(runId);
    if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '모르는 runId');
    if (tx.state !== 'committed' || !tx.extKept) return C.rejected(null, 'native', C.CODES.RUN_ENDED, '채택한 Max·TD가 없는 run이에요');
    if (tx.extUndone) return { status: 'ok', detail: '이미 되돌림' };
    const e = await undoExt0(tx, 'Ctrl+Z');
    if (e.status === 'rolled-back' || e.status === 'none') { tx.extUndone = true; return { status: 'ok', detail: e.detail || '되돌릴 것 없음' }; }
    return { status: 'unknown', detail: e.detail };
  }

  /** 사람이 blocked run을 확인한 뒤 lock을 놓음(자동으로는 안 놓음) */
  const release = (runId) => { const t = txs.get(runId); if (!t) return false; t.lockKept = false; return broker.releaseLocks(runId); };
  const state = (runId) => { const t = txs.get(runId); return t ? { runId, state: t.state, baseline: { blender: t.baseline.blender && { hash: t.baseline.blender.hash, lastEntry: t.baseline.blender.lastEntry }, app: t.baseline.app }, staged: t.staged.slice(), music: t.music.slice(), pd: t.pd ? { chars: t.pd.patch.length, base: t.pd.base.length, calls: t.pd.calls, changed: t.pd.patch !== t.pd.base } : null, ext: { max: t.ext.max.slice(), td: t.ext.td.slice(), kept: t.extKept, undone: t.extUndone }, blenderWrites: t.blenderEntries.length, pin: t.baseline.blender ? { id: t.baseline.blender.pin || null, kept: !!t.baseline.blender.pinKept, dropped: !!t.baseline.blender.pinDropped } : null, preview: t.preview, outcome: t.outcome, lockKept: !!t.lockKept } : null; };
  return { broker, registry: reg, begin, finish, preview, commit, rollback, release, state, undoExt, STATES };
}

module.exports = { createRunTx, sceneDiff, STATES };
