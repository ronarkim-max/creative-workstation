'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-05 — 앱·대상 단위 쓰기 lock + run 범위 artifact handle(설계 3절 "scoped handle" · 7절 "resource lock과 revision check").
 *
 * Lock(createLocks):
 *  - 자원 이름 = 실제로 같은 상태를 쓰는 곳 하나: 'blender:cw'(앱 안 Blender 사이드카 하나) · 'pd:cw'(앱 안 Pd 트랙) · 'pd:engine:<id>'(따로 도는 pd-serve 하나)
 *    · 'td:cw'·'max:cw'(허브 하나 = 그 앱 하나). 독립 복제본(다른 pd-serve·다른 사본)은 이름이 달라 **병렬**.
 *  - 쓰기만 잡는다(읽기는 안 잡음 — 읽은 값이 낡았는지는 revision이 잡음). 같은 holder(runId · 직접 부름의 세션)는 다시 들어와도 됨(재진입).
 *  - 기다림은 한도가 있다(waitMs) — 넘으면 거절('locked'). 두 run이 서로의 자원을 기다리는 교착은 이 한도로 풀림(한쪽이 거절됨, 섞이지 않음).
 *  - 줄은 먼저 온 차례(FIFO). release(holder)는 그 holder의 자원을 다 놓는다.
 *  - 메모리만(디스크·다른 프로세스와 공유 안 함 — 앱 본체 프로세스 하나 안의 broker·직접 길이 같은 `shared`를 씀).
 * Artifacts(createArtifacts):
 *  - broker가 run 결과 한도(maxOutputBytes 64KiB)를 넘는 답을 자르던 자리 → 그 run만 읽을 수 있는 handle로 보관, 범위 읽기.
 *  - handle = 'art_' + 무작위 18바이트(추측 불가) · 다른 run의 handle·모르는 handle은 거절 · run이 끝나면 지움 · 크기 상한(하나·run 합·전체).
 */
const crypto = require('node:crypto');

const LOCK_CODES = Object.freeze({ LOCKED: 'locked' });

function createLocks({ now = Date.now } = {}) {
  const res = new Map(); // 자원 → { holder, since, queue: [{holder, resolve, timer}] }
  function holderOf(r) { const e = res.get(r); return e ? e.holder : null; }
  function grant(r) {
    const e = res.get(r); if (!e || e.holder) return;
    const w = e.queue.shift();
    if (!w) { res.delete(r); return; }
    clearTimeout(w.timer); e.holder = w.holder; e.since = now(); w.resolve({ ok: true, waitedMs: now() - w.at });
  }
  /** 자원 하나 잡기 → Promise<{ok:true, waitedMs} | {ok:false, code:'locked', holder, detail}> */
  function acquire(r, holder, { waitMs = 10000 } = {}) {
    if (!r || !holder) return Promise.resolve({ ok: true, waitedMs: 0, none: true });
    let e = res.get(r);
    if (!e) { e = { holder: null, since: 0, queue: [] }; res.set(r, e); }
    if (e.holder === holder) return Promise.resolve({ ok: true, waitedMs: 0, reentrant: true });
    if (!e.holder && !e.queue.length) { e.holder = holder; e.since = now(); return Promise.resolve({ ok: true, waitedMs: 0 }); }
    if (waitMs <= 0) return Promise.resolve({ ok: false, code: LOCK_CODES.LOCKED, holder: e.holder, detail: `${r}을(를) 다른 실행(${String(e.holder).slice(0, 40)})이 쓰는 중` });
    return new Promise((resolve) => {
      const w = { holder, resolve, at: now(), timer: null };
      w.timer = setTimeout(() => { const i = e.queue.indexOf(w); if (i >= 0) e.queue.splice(i, 1); resolve({ ok: false, code: LOCK_CODES.LOCKED, holder: e.holder, detail: `${r}을(를) ${waitMs}ms 기다렸지만 다른 실행(${String(e.holder).slice(0, 40)})이 아직 쓰는 중 — 섞지 않고 거절` }); if (!e.holder && !e.queue.length) res.delete(r); }, waitMs);
      e.queue.push(w);
    });
  }
  /** 여러 자원(이름 순으로 — 같은 순서로 잡아 교착을 줄임) · 하나라도 못 잡으면 잡은 것도 놓고 거절 */
  async function acquireAll(list, holder, opts) {
    const got = [];
    for (const r of [...new Set(list.filter(Boolean))].sort()) {
      const a = await acquire(r, holder, opts);
      if (!a.ok) { for (const g of got) releaseOne(g, holder); return { ...a, resource: r }; }
      if (!a.reentrant) got.push(r);
    }
    return { ok: true, resources: got };
  }
  function releaseOne(r, holder) { const e = res.get(r); if (!e || e.holder !== holder) return false; e.holder = null; grant(r); return true; }
  function release(holder) { const mine = []; for (const [r, e] of res) if (e.holder === holder) mine.push(r); for (const r of mine) releaseOne(r, holder); return mine.length; }
  /** fn을 자원 잡고 돌림(직접 부름 한 번용) */
  async function guard(r, holder, fn, opts) {
    const before = holderOf(r);
    const a = await acquire(r, holder, opts);
    if (!a.ok) return { locked: a };
    try { return { value: await fn() }; } finally { if (before !== holder) releaseOne(r, holder); }
  }
  const held = () => [...res].filter(([, e]) => e.holder).map(([r, e]) => ({ resource: r, holder: e.holder, since: e.since, waiting: e.queue.length }));
  return { acquire, acquireAll, release, releaseOne, guard, holderOf, held };
}

/** 앱 본체 프로세스 하나에 하나(broker·직접 MCP 길·run-tx가 같이 씀) */
const shared = createLocks();

/** capability → 자원 이름. copy-only(작품 후보처럼 문서 밖)와 읽기는 lock 없음 */
function resourceOf(cap) {
  if (!cap || cap.effect === 'read' || cap.rollback === 'copy-only') return null;
  return `${cap.app}:${cap.via || 'cw'}`;
}

/** 직접 MCP 길(ai-mcp call)의 쓰기 도구 → 같은 자원 이름(cm-policy checkCall 결과로) */
function resourceOfDirect(pc) {
  if (!pc || !pc.ok) return null;
  if (pc.app === 'blender') return pc.kind === 'execute_code' ? 'blender:cw' : null;
  if (pc.app === 'max') return pc.kind === 'write' ? 'max:cw' : null;
  if (pc.app === 'td') return pc.kind === 'build' ? 'td:cw' : null;
  if (pc.app === 'pd') return pc.kind === 'read-canvas' ? null : 'pd:cw';
  return null;
}

const ART_LIMITS = Object.freeze({ maxBytes: 8 << 20, maxPerRun: 32, maxRunBytes: 32 << 20, maxTotalBytes: 128 << 20, maxRead: 64 << 10 });

function createArtifacts(limits = {}, random = crypto.randomBytes) {
  const L = { ...ART_LIMITS, ...limits };
  const byRun = new Map(); // runId → Map(handle → {text, bytes, at})
  let total = 0;
  /** → { ok:true, handle, bytes } | { ok:false, code, detail } */
  function put(runId, text) {
    const s = typeof text === 'string' ? text : JSON.stringify(text ?? null);
    const bytes = Buffer.byteLength(s);
    if (bytes > L.maxBytes) return { ok: false, code: 'artifact-too-big', detail: `${bytes} > ${L.maxBytes} 바이트(하나)` };
    let m = byRun.get(runId); if (!m) { m = new Map(); byRun.set(runId, m); }
    const runBytes = [...m.values()].reduce((a, x) => a + x.bytes, 0);
    if (m.size >= L.maxPerRun) return { ok: false, code: 'artifact-limit', detail: `run 하나에 ${L.maxPerRun}개까지` };
    if (runBytes + bytes > L.maxRunBytes) return { ok: false, code: 'artifact-limit', detail: `run 하나에 ${L.maxRunBytes} 바이트까지` };
    if (total + bytes > L.maxTotalBytes) return { ok: false, code: 'artifact-limit', detail: `전체 ${L.maxTotalBytes} 바이트까지` };
    const handle = `art_${random(18).toString('hex')}`;
    m.set(handle, { text: s, bytes, at: Date.now() }); total += bytes;
    return { ok: true, handle, bytes };
  }
  /** 범위 읽기(글자 단위 offset·limit) — 이 run의 handle만 */
  function read(runId, handle, { offset = 0, limit = 16384 } = {}) {
    const m = byRun.get(runId);
    const a = m && typeof handle === 'string' ? m.get(handle) : undefined;
    if (!a) {
      const elsewhere = typeof handle === 'string' && [...byRun].some(([id, x]) => id !== runId && x.has(handle));
      return { ok: false, code: 'bad-handle', detail: elsewhere ? '다른 run의 handle이에요' : '이 run의 handle이 아니에요(모름·위조·이미 정리됨)' };
    }
    const off = Math.max(0, Math.floor(Number(offset) || 0)), lim = Math.max(1, Math.min(L.maxRead, Math.floor(Number(limit) || 16384)));
    return { ok: true, handle, offset: off, total: a.text.length, bytes: a.bytes, text: a.text.slice(off, off + lim), done: off + lim >= a.text.length };
  }
  function drop(runId) { const m = byRun.get(runId); if (!m) return 0; for (const a of m.values()) total -= a.bytes; byRun.delete(runId); return m.size; }
  const stats = () => ({ runs: byRun.size, total, handles: [...byRun.values()].reduce((a, m) => a + m.size, 0) });
  return { put, read, drop, stats, limits: L };
}

module.exports = { createLocks, shared, resourceOf, resourceOfDirect, createArtifacts, ART_LIMITS, LOCK_CODES };
