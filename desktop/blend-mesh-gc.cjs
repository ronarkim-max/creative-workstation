'use strict';
/**
 * D8-CKPT-LIFE(사용자 승인 12-03 21:52 — 21시 '확인 후 지우기'를 넓힘): 메시 체크포인트(앱 관리 폴더 blend-scenes/mesh/<ckpt>.mesh.blend ·
 * <ckpt>.before.mesh.blend — 사이드카 blender_mesh_edit.py가 씀)의 안전한 수명주기. 새 데이터 관리 체계가 아니라 있는 길을 읽기만 한다:
 *  - 참조 = ① 화면이 보낸 것(열린 작품 · 실행 취소/다시 하기 기록 · 실험·저장 판 · 이 컴퓨터 저장소의 자동 저장 — app/src/app/mesh-refs.ts, complete여야)
 *           ② 저장한 작품 파일 장부(kept-refs.json — 작품을 저장할 때 그 바이트의 "ckpt" 값을 여기 적음: save-download.cjs가 부름)
 *           ③ 앱 데이터의 자동 저장·복구 파일(autosave/)과 라이브러리(잡은 것 — 그 안 작품 JSON) — 파일 바이트에 그 이름이 **어디든** 있으면 참조(넓게 = 보존 쪽)
 *           ④ 지금 사이드카로 가는 중인 메시 편집(blend-store의 inflight)
 *    하나라도 못 읽음·모름(화면이 다 못 줌 · 장부가 깨짐 · 자동 저장 폴더를 못 읽음 · 링크 · 너무 큼) = 아무것도 옮기지 않음(보존).
 *  - 대상 = 참조 0 · 장부가 생기기 전(그때 저장한 파일이 가리켰는지 모름) 아님 · 방금(1분 안) 쓰인 것 아님 · 링크·폴더 아님 · 이름 규칙(<ckpt>[.before].mesh.blend).
 *  - 바로 지우지 않음: 확인 → 격리(같은 관리 폴더 quarantine/<격리 시각>-<무작위>/ 로 이름 바꾸기 — 원자적) → 유예(기본 7일) 뒤 '기한 지난 것 지우기'에서만 삭제.
 *    그 사이 되돌리기(restore) · 지우기 직전에 참조를 다시 보고 참조가 생겼으면 지우지 않고 되돌림 · 메시 편집이 그 체크포인트를 다시 찾으면 저절로 되돌림(reclaim).
 *  - 검사 뒤 바뀐 파일 보호: 격리 직전 파일의 dev·ino·크기·수정 시각이 검사 때(stamp)와 같아야 · 관리 폴더 lstat·실제 경로가 앞뒤 같아야(managed-fs.cjs와 같은 고정).
 *  - 비정상 종료·중단: 기록 파일 없이 '이름 바꾸기 한 번'씩이라 어느 순간에 죽어도 파일은 mesh/ 아니면 quarantine/ 에 그대로(시험: 중간에 프로세스를 죽임).
 *    빈 격리 묶음 폴더는 다음 검사 때 치움.
 *  - 저장 때 장부를 못 쓰면(검토 REVISE 1): 장부와 다른 폴더(blend-scenes/mesh-gc-hold.json — mesh/ 바깥 한 단계)에 '보류 표식'(그 저장의 체크포인트 + 시각)을
 *    남김 → 다시 켜도 그 체크포인트와 표식 시각 이전 파일은 보존. 표식도 못 쓰면 이번 실행 정리 전체를 '모름' · 저장 답에 경고(저장은 막지 않음).
 *    표식이 깨졌거나 못 읽으면 = 모름(정리 안 함). 표식은 앱이 지우지 않음(사람이 그 저장 파일을 확인한 뒤 지울 수 있음).
 *  - 격리 폴더(mesh/quarantine)와 그 안 묶음도 링크면 멈춤(검토 REVISE 2) — 실제 경로가 관리 폴더/quarantine 이어야.
 *  - 같은 내용 중복 저장 막기: 사이드카가 체크포인트마다 한 번만 씀(있으면 다시 쓰지 않음) — 내용 해시 이름은 사이드카가 이름(<ckpt>)으로 찾는 지금 구조와
 *    맞지 않아 하지 않음(ASSUMPTION D8-CKPT-DEDUP).
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { createManagedFs } = require('./managed-fs.cjs');

const NAME = /^[A-Za-z0-9._-]{1,80}$/;
const FILE = /^([A-Za-z0-9._-]{1,80})\.mesh\.blend$/;
const BATCH = /^(\d{13})-[0-9a-f]{8}$/;
const LEDGER = 'kept-refs.json', QDIR = 'quarantine', HOLD = 'mesh-gc-hold.json';
const DAY = 24 * 60 * 60 * 1000;
const MAX_SCAN_BYTES = 512 * 1024 * 1024, MAX_REFS = 200_000, RECENT_MS = 60_000;

/** 파일 이름 → 그것일 수 있는 체크포인트 이름들(<ckpt>.mesh.blend · <ckpt>.before.mesh.blend — 'x.before'도 체크포인트 이름일 수 있어 둘 다) */
function ckptsOfName(name) {
  const m = FILE.exec(name); if (!m) return null;
  const out = [m[1]]; if (m[1].endsWith('.before') && m[1].length > 7) out.push(m[1].slice(0, -7));
  return out;
}
/** 바이트 속 "ckpt":"…" 값들(JSON 안 JSON 글 — 이스케이프된 것도) */
function ckptsOfBytes(buf) {
  const out = new Set(), b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const re = /^ckpt\\*"\s*:\s*\\*"([A-Za-z0-9._-]{1,80})/;
  for (let i = b.indexOf('ckpt'); i >= 0; i = b.indexOf('ckpt', i + 4)) { const m = re.exec(b.subarray(i, i + 120).toString('latin1')); if (m) out.add(m[1]); }
  return out;
}

/**
 * @param {{ dir: () => string, fs: typeof import('node:fs/promises'), sources?: () => string[], inflight?: () => Iterable<string>, now?: () => number, graceMs?: number, platform?: string, hook?: (step: string) => void }} o
 *   dir = 관리 폴더 blend-scenes/mesh · sources = 참조를 찾아 읽을 폴더들(자동 저장·라이브러리 — 아래 파일까지) · hook = 시험 전용(단계마다 부름 — 중간에 죽이기)
 */
function createMeshGc({ dir, fs, sources = () => [], inflight = () => [], now = Date.now, graceMs = 7 * DAY, platform = process.platform, hook = () => {} }) {
  const mfs = createManagedFs({ dir, fs, maxBytes: MAX_SCAN_BYTES, platform });
  const holdDir = () => path.dirname(dir()), hfs = createManagedFs({ dir: holdDir, fs, maxBytes: MAX_SCAN_BYTES, platform });
  /** 보류 표식: 없으면 null · 깨짐/못 읽음/링크 = 던짐 */
  async function readHold() {
    const r = await hfs.readManaged(path.join(holdDir(), HOLD), null);
    if (!r.ok) { if (r.enoent) return null; throw new Error(`보류 표식(${HOLD})을 못 읽었어요: ${r.why} — 정리하지 않아요`); }
    let j; try { j = JSON.parse(r.bytes.toString('utf8')); } catch { j = null; }
    if (!j || j.v !== 1 || !Number.isFinite(j.at) || !Array.isArray(j.refs) || !j.refs.every((x) => typeof x === 'string')) throw new Error(`보류 표식(${HOLD})이 깨졌어요 — 정리하지 않아요`);
    return j;
  }
  async function writeHold(ids) {
    const old = await readHold().catch(() => null);
    const j = { v: 1, at: Math.max(now(), old ? old.at : 0), refs: [...new Set([...(old ? old.refs : []), ...ids])], why: '작품을 저장할 때 메시 기록 장부를 못 써서 남긴 표식 — 이 시각 이전 메시 기록과 이 체크포인트들은 정리하지 않아요' };
    await fs.mkdir(holdDir(), { recursive: true });
    if (!(await hfs.dirPlain())) throw new Error('blend-scenes 폴더가 링크예요');
    const f = path.join(holdDir(), HOLD), tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(j), { flag: 'wx' }); await fs.rename(tmp, f);
  }
  /** 격리 폴더 고정: 없으면 null(make면 만듦) · 링크·폴더 아님·실제 경로가 관리 폴더/quarantine 아님 = 던짐 */
  async function pinQ(make = false) {
    const q = path.join(dir(), QDIR);
    let l; try { l = await fs.lstat(q); } catch (e) { if (!(e && e.code === 'ENOENT')) throw e; if (!make) return null; await fs.mkdir(q); l = await fs.lstat(q); }
    if (l.isSymbolicLink() || !l.isDirectory()) throw new Error('격리 폴더(mesh/quarantine)가 링크이거나 폴더가 아니에요 — 건드리지 않아요');
    if (mfs.norm(await fs.realpath(q)) !== mfs.norm(path.join(await fs.realpath(dir()), QDIR))) throw new Error('격리 폴더의 실제 자리가 관리 폴더 안이 아니에요 — 건드리지 않아요');
    return q;
  }
  /** 묶음 폴더 하나: 링크 아님·폴더 */
  async function plainBatch(b) { const l = await fs.lstat(b).catch(() => null); if (!l || l.isSymbolicLink() || !l.isDirectory()) throw new Error('격리 묶음 폴더가 링크이거나 폴더가 아니에요 — 건드리지 않아요'); }
  let chain = Promise.resolve(), ledgerLost = null;
  const serial = (f) => { const r = chain.then(f, f); chain = r.then(() => undefined, () => undefined); return r; };
  const unknown = (why) => ({ status: 'unknown', why });
  const stampOf = (st) => `${st.dev}:${st.ino}:${st.size}:${Math.floor(st.mtimeMs)}`;

  /** 관리 폴더 고정: lstat(링크 아님·폴더) + 실제 경로. 없으면 null */
  async function pinDir() {
    let d; try { d = await fs.lstat(dir()); } catch (e) { if (e && e.code === 'ENOENT') return null; throw e; }
    if (d.isSymbolicLink() || !d.isDirectory()) throw new Error('메시 관리 폴더가 링크이거나 폴더가 아니에요(건드리지 않음)');
    return { dev: d.dev, ino: d.ino, real: mfs.norm(await fs.realpath(dir())) };
  }
  async function samePin(p) { const q = await pinDir().catch(() => null); return !!(p && q && q.dev === p.dev && q.ino === p.ino && q.real === p.real); }

  /** 장부 읽기: 없으면 null(만들지 않음) · 깨짐/링크 = 던짐 */
  async function readLedger() {
    const r = await mfs.readManaged(path.join(dir(), LEDGER), null);
    if (!r.ok) { if (r.enoent) return null; throw new Error(`장부(${LEDGER})를 못 읽었어요: ${r.why}`); }
    let j; try { j = JSON.parse(r.bytes.toString('utf8')); } catch { j = null; }
    if (!j || j.v !== 1 || !Number.isFinite(j.since) || !Array.isArray(j.refs) || !j.refs.every((x) => typeof x === 'string')) throw new Error(`장부(${LEDGER})가 깨졌어요 — 정리를 멈춰요(그 파일을 확인하세요)`);
    return j;
  }
  async function writeLedger(j) {
    await fs.mkdir(dir(), { recursive: true });
    if (!(await mfs.dirPlain())) throw new Error('메시 관리 폴더가 링크예요');
    const f = path.join(dir(), LEDGER), tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(j), { flag: 'wx' }); await fs.rename(tmp, f);
  }
  /** 장부가 없으면 지금 시각으로 만듦(그 전 파일은 대상이 아님) */
  const touch = () => serial(async () => { try { if (!(await readLedger())) await writeLedger({ v: 1, since: now(), refs: [] }); return { status: 'ok' }; } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; } });
  /** 작품 저장: 그 바이트의 체크포인트 이름을 장부에(지우지 않음 — 그 파일을 다시 읽을 길이 없어서) */
  const recordSaved = (bytes) => serial(async () => {
    try {
      const ids = [...ckptsOfBytes(bytes)];
      const j = (await readLedger()) || { v: 1, since: now(), refs: [] };
      const add = ids.filter((x) => !j.refs.includes(x));
      if (add.length || !(await fs.lstat(path.join(dir(), LEDGER)).catch(() => null))) await writeLedger({ ...j, refs: [...j.refs, ...add] });
      return { status: 'ok', added: add.length };
    } catch (e) {
      const why = String((e && e.message) || e);
      try { await writeHold([...ckptsOfBytes(bytes)]); return { status: 'error', why, held: true }; } // 다시 켜도 보존(표식)
      catch (h) { ledgerLost = `${why} · 보류 표식도 못 씀: ${String((h && h.message) || h)}`; return { status: 'error', why: ledgerLost, held: false, ckpts: [...ckptsOfBytes(bytes)] }; } // 이번 실행 정리 전체를 멈춤 · 화면이 ckpts를 localStorage에 남김(다시 켜도 참조 — 2차 검토)
    }
  });

  /** 한 폴더(와 그 아래 한 단계 — 라이브러리 blobs/) 안 파일들의 바이트에 남은 후보 이름이 있으면 지움. 못 읽으면 던짐 */
  async function scanSource(d, left, depth = 0) {
    let ents; try { ents = await fs.readdir(d, { withFileTypes: true }); } catch (e) { if (e && e.code === 'ENOENT') return; throw new Error(`참조를 찾을 폴더를 못 읽었어요(${path.basename(d)}): ${(e && e.code) || e}`); }
    for (const ent of ents) {
      if (!left.size) return;
      const f = path.join(d, ent.name);
      if (ent.isSymbolicLink()) throw new Error(`참조를 찾을 폴더에 링크가 있어요(${ent.name}) — 따라가지 않아 무엇을 가리키는지 몰라요`);
      if (ent.isDirectory()) { if (depth < 1) await scanSource(f, left, depth + 1); else throw new Error(`참조를 찾을 폴더가 너무 깊어요(${ent.name})`); continue; }
      if (!ent.isFile()) continue;
      const o = await mfs.openPlain(f, false);
      if (!o.fh) { if (o.enoent) continue; throw new Error(`못 읽었어요(${ent.name}): ${o.why}`); }
      try {
        if (o.st.size > MAX_SCAN_BYTES) throw new Error(`너무 커서 못 읽었어요(${ent.name})`);
        const b = await o.fh.readFile();
        for (const id of [...left]) if (b.indexOf(id) >= 0) left.delete(id);
      } finally { await o.fh.close().catch(() => {}); }
    }
  }
  /** 후보 이름들 중 참조된 것을 뺀 집합. 모르면 던짐 */
  async function unreferenced(ids, refs, ledger, hold) {
    const left = new Set(ids);
    if (hold) for (const r of hold.refs) left.delete(r);
    for (const r of refs) left.delete(r);
    for (const r of ledger.refs) left.delete(r);
    for (const r of inflight()) left.delete(r);
    for (const d of sources()) { if (!left.size) break; await scanSource(d, left); }
    return left;
  }
  function checkRefs(a) {
    if (ledgerLost) return `작품을 저장할 때 장부를 못 썼어요(${ledgerLost}) — 이번 실행에서는 정리하지 않아요`;
    if (!a || a.complete !== true || !Array.isArray(a.refs) || a.refs.length > MAX_REFS || !a.refs.every((x) => typeof x === 'string' && NAME.test(x))) return '화면이 열린 작품·기록·저장 판의 참조를 다 주지 못했어요 — 모르면 보존해요';
    return null;
  }
  /** mesh/ 의 파일 → { cand: [{name, ids, bytes, stamp}], kept: {old, recent, odd} } */
  async function listLive(ledger, hold = null) {
    const t = now(), cand = [], kept = { old: 0, recent: 0, odd: 0 };
    for (const ent of await fs.readdir(dir(), { withFileTypes: true })) {
      const ids = ckptsOfName(ent.name); if (!ids) continue;
      const st = await fs.lstat(path.join(dir(), ent.name)).catch(() => null);
      if (!st || st.isSymbolicLink() || !st.isFile()) { kept.odd++; continue; }
      if (st.mtimeMs < ledger.since || (hold && st.mtimeMs <= hold.at)) { kept.old++; continue; } // 장부 전 · 보류 표식 시각 이전 = 모름 → 보존
      if (t - st.mtimeMs < RECENT_MS) { kept.recent++; continue; }
      cand.push({ name: ent.name, ids, bytes: st.size, stamp: stampOf(st) });
    }
    return { cand, kept };
  }
  async function listQuarantine() {
    const q = await pinQ(), out = []; if (!q) return out;
    const ents = await fs.readdir(q, { withFileTypes: true });
    for (const ent of ents) {
      const m = BATCH.exec(ent.name); if (!m || !ent.isDirectory()) continue;
      const files = [];
      for (const f of await fs.readdir(path.join(q, ent.name), { withFileTypes: true })) {
        const st = await fs.lstat(path.join(q, ent.name, f.name)).catch(() => null);
        if (st && st.isFile() && !st.isSymbolicLink() && ckptsOfName(f.name)) files.push({ name: f.name, bytes: st.size, ids: ckptsOfName(f.name) });
      }
      if (!files.length) { await fs.rmdir(path.join(q, ent.name)).catch(() => {}); continue; } // 중단된 격리가 남긴 빈 묶음
      out.push({ id: ent.name, at: Number(m[1]), purgeAt: Number(m[1]) + graceMs, files });
    }
    return out.sort((a, b) => a.at - b.at);
  }
  const sum = (xs) => xs.reduce((t, x) => t + x.bytes, 0);
  async function survey(a) {
    const bad = checkRefs(a); if (bad) return unknown(bad);
    const pin = await pinDir(); if (!pin) return { status: 'ok', candidates: [], kept: { old: 0, recent: 0, odd: 0, referenced: 0 }, quarantine: [], pin: null };
    const ledger = await readLedger();
    if (!ledger) { await writeLedger({ v: 1, since: now(), refs: [] }); return { status: 'ok', candidates: [], kept: { old: (await listLive({ since: Infinity })).kept.old, recent: 0, odd: 0, referenced: 0 }, quarantine: await listQuarantine(), pin }; }
    const hold = await readHold();
    const { cand, kept } = await listLive(ledger, hold);
    const left = await unreferenced(cand.flatMap((c) => c.ids), a.refs, ledger, hold);
    const free = cand.filter((c) => c.ids.every((id) => left.has(id)));
    return { status: 'ok', candidates: free, kept: { ...kept, referenced: cand.length - free.length }, quarantine: await listQuarantine(), pin, ledger, refs: a.refs };
  }
  const view = (s) => (s.status !== 'ok' ? s : { status: 'ok', candidates: { count: s.candidates.length, bytes: sum(s.candidates), files: s.candidates.map((c) => ({ name: c.name, bytes: c.bytes, stamp: c.stamp })) }, kept: s.kept,
    quarantine: { count: s.quarantine.reduce((t, b) => t + b.files.length, 0), bytes: s.quarantine.reduce((t, b) => t + sum(b.files), 0), batches: s.quarantine.map((b) => ({ id: b.id, at: b.at, purgeAt: b.purgeAt, count: b.files.length, bytes: sum(b.files) })) },
    expired: (() => { const e = s.quarantine.filter((b) => b.purgeAt <= now()); return { count: e.reduce((t, b) => t + b.files.length, 0), bytes: e.reduce((t, b) => t + sum(b.files), 0) }; })(), graceMs });
  const guard = (f) => serial(async () => { try { return await f(); } catch (e) { return unknown(String((e && e.message) || e)); } });

  /** 지금 상태(대상 수·크기 · 격리 중 · 기한 지난 것) — 아무것도 옮기지 않음 */
  const status = (a) => guard(async () => view(await survey(a)));
  /** 확인 뒤 격리: 화면이 본 파일(files: [{name, stamp}]) 중 지금 다시 봐도 대상이고 그대로인 것만 이름 바꾸기 */
  const quarantine = (a) => guard(async () => {
    const want = new Map((Array.isArray(a && a.files) ? a.files : []).filter((f) => f && typeof f.name === 'string' && typeof f.stamp === 'string').map((f) => [f.name, f.stamp]));
    const s = await survey(a); if (s.status !== 'ok') return s;
    const go = s.candidates.filter((c) => want.get(c.name) === c.stamp);
    if (!go.length) return { status: 'quarantined', moved: 0, bytes: 0, skipped: want.size, batch: null };
    const id = `${String(now()).padStart(13, '0')}-${crypto.randomBytes(4).toString('hex')}`, bdir = path.join(await pinQ(true), id);
    await fs.mkdir(bdir); await plainBatch(bdir);
    let moved = 0, bytes = 0;
    for (const c of go) {
      const src = path.join(dir(), c.name), st = await fs.lstat(src).catch(() => null);
      if (!st || st.isSymbolicLink() || !st.isFile() || stampOf(st) !== c.stamp || !(await samePin(s.pin))) continue; // 검사 뒤 바뀜 = 보존
      await pinQ(); await plainBatch(bdir);
      await fs.rename(src, path.join(bdir, c.name)); moved++; bytes += c.bytes;
      hook('moved');
    }
    if (!moved) await fs.rmdir(bdir).catch(() => {});
    return { status: 'quarantined', moved, bytes, skipped: want.size - moved, batch: moved ? id : null };
  });
  /** 되돌리기(묶음 하나 또는 'all') — 참조 확인 없이 늘 됨. 같은 이름이 이미 mesh/에 있으면 격리 쪽을 그대로 둠(덮지 않음) */
  const restore = (a) => guard(async () => {
    const pin = await pinDir(); if (!pin) return { status: 'restored', restored: 0, conflicts: 0 };
    let restored = 0, conflicts = 0;
    for (const b of await listQuarantine()) {
      if (a && a.batch !== 'all' && a.batch !== b.id && !(Array.isArray(a.ckpts) && b.files.some((f) => f.ids.some((x) => a.ckpts.includes(x))))) continue;
      for (const f of b.files) {
        if (Array.isArray(a && a.ckpts) && !f.ids.some((x) => a.ckpts.includes(x))) continue;
        const dest = path.join(dir(), f.name);
        if (await fs.lstat(dest).catch(() => null)) { conflicts++; continue; }
        if (!(await samePin(pin))) throw new Error('되돌리는 동안 관리 폴더가 바뀌었어요');
        await pinQ(); await plainBatch(path.join(dir(), QDIR, b.id));
        await fs.rename(path.join(dir(), QDIR, b.id, f.name), dest); restored++;
        hook('restored');
      }
      await fs.rmdir(path.join(dir(), QDIR, b.id)).catch(() => {});
    }
    return { status: 'restored', restored, conflicts };
  });
  /** 메시 편집이 그 체크포인트를 찾을 때(blend-store): 격리돼 있으면 먼저 되돌림 */
  const reclaim = (ckpts) => restore({ ckpts: ckpts.filter((x) => typeof x === 'string' && NAME.test(x)) });
  /** 기한 지난 격리 묶음만 영구 삭제 — 지우기 직전 참조를 다시 보고, 참조가 생긴 것은 되돌림 */
  const purge = (a) => guard(async () => {
    const bad = checkRefs(a); if (bad) return unknown(bad);
    const pin = await pinDir(); if (!pin) return { status: 'purged', deleted: 0, bytes: 0, restored: 0 };
    const ledger = await readLedger(); if (!ledger) return unknown('장부가 없어요 — 지우지 않아요');
    const hold = await readHold();
    const due = (await listQuarantine()).filter((b) => b.purgeAt <= now());
    const left = await unreferenced(due.flatMap((b) => b.files.flatMap((f) => f.ids)), a.refs, ledger, hold);
    let deleted = 0, bytes = 0, restored = 0;
    for (const b of due) {
      for (const f of b.files) {
        const p = path.join(dir(), QDIR, b.id, f.name);
        if (!(await samePin(pin))) throw new Error('지우는 동안 관리 폴더가 바뀌었어요');
        await pinQ(); await plainBatch(path.join(dir(), QDIR, b.id));
        if (!f.ids.every((id) => left.has(id))) { if (!(await fs.lstat(path.join(dir(), f.name)).catch(() => null))) { await fs.rename(p, path.join(dir(), f.name)); restored++; } continue; }
        const st = await fs.lstat(p).catch(() => null); if (!st || st.isSymbolicLink() || !st.isFile()) continue;
        await fs.unlink(p); deleted++; bytes += f.bytes;
        hook('deleted');
      }
      await fs.rmdir(path.join(dir(), QDIR, b.id)).catch(() => {});
    }
    return { status: 'purged', deleted, bytes, restored };
  });
  return { touch, recordSaved, status, quarantine, restore, reclaim, purge };
}

/** main 연결: cw:blend-mesh-gc({ action: 'status' | 'quarantine' | 'restore' | 'purge', … }) */
function wireApp(ipcMain, assertTrustedFrame, gc) {
  ipcMain.handle('cw:blend-mesh-gc', (event, a) => {
    assertTrustedFrame(event);
    const act = a && a.action;
    return act === 'status' ? gc.status(a) : act === 'quarantine' ? gc.quarantine(a) : act === 'restore' ? gc.restore({ batch: a.batch === undefined ? 'all' : a.batch }) : act === 'purge' ? gc.purge(a) : { status: 'rejected', why: '모르는 일' };
  });
}

/** main.cjs 한 줄: 늦게 만드는 정리기(참조 = 화면 + 저장 장부 + 자동 저장·라이브러리 + 가는 중인 편집) + 채널. 돌려준 함수 = 정리기 얻기 */
function wireMain({ ipcMain, assertTrustedFrame, app, blendDir, libraryDir, store }) {
  let gc = null;
  const get = () => (gc ??= createMeshGc({ dir: () => path.join(blendDir(), 'mesh'), fs: require('node:fs/promises'),
    sources: () => [path.join(app.getPath('userData'), 'autosave'), libraryDir()], inflight: () => (store() ? store().meshInflight() : []) }));
  wireApp(ipcMain, assertTrustedFrame, { status: (a) => get().status(a), quarantine: (a) => get().quarantine(a), restore: (a) => get().restore(a), purge: (a) => get().purge(a) });
  return get;
}

module.exports = { createMeshGc, wireApp, wireMain, ckptsOfBytes, ckptsOfName, DAY };
