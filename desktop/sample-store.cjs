'use strict';
/**
 * FX-05 샘플 앱 관리 사본(사용자 11-26 13:3x "앱 관리 사본 (권장)": 원본은 읽기만 하고 앱 데이터에 지문 이름 사본을 둔다. 작품에는 지문과 원래 경로를 남긴다
 * — 내장 Blender 장면(blend-store.cjs)과 같은 방식).
 *  - 자리: userData/samples/<sha256>.wav (사람의 원본 파일·작품 폴더는 건드리지 않음)
 *  - keep({ path, sha256, bytes }): 사람이 가져온 WAV를 사본으로. path(preload가 webUtils로 읽은 원래 경로)가 있으면 **그 원본을 읽기만** 해 지문을 맞춰 보고 복사,
 *    경로가 없으면(끌어 놓은 Blob 등) 화면이 보낸 바이트의 지문을 맞춰 보고 씀. 같은 지문의 사본이 있으면 다시 쓰지 않음. 임시 파일 → 이름 바꾸기.
 *  - load({ sha256, path }): 다시 열 때. ① 사본(지문 다시 확인) → ② 없으면 (고른 적 있는) 원래 경로에서 지문 확인 뒤 다시 들임(사본도 다시 만듦) →
 *    지문이 다르면 'changed'(바꿔 연결하지 않음 — 사람이 '다시 연결'로) → ③ 둘 다 없으면 'missing'.
 *  - 화면은 경로를 정하지 못한다: 사본 이름은 지문에서만. 원래 경로는 읽기 전용 · 절대 경로 · .wav만 · **이 컴퓨터에서 사람이 그 지문으로 고른 적 있는 경로**(picked.json)일 때만 ·
 *    심볼릭 링크는 따라가지 않음 · 지문이 맞을 때만 바이트를 돌려줌(검토 11-26: 작품 파일에 적힌 아무 경로나 재 보게 하면 파일이 있는지 알려 주는 창이 됨).
 *  - drop({ sha256 }) — D3 검토 M3(사람이 확인한 뒤 화면이 부름): 그 지문의 사본(·.broken)을 지우고, 고른 경로 기억도 지우고, 지운 표(dropped.json)에 남김 →
 *    load는 그 지문을 사본·원래 경로 어디서도 되살리지 않고 'dropped'(옛 판·자동 저장·분기를 열어도). 같은 지문을 사람이 다시 가져오면(keep) 표에서 뺌.
 */
const path = require('node:path');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const fsc = require('node:fs').constants;

const SHA = /^[0-9a-f]{64}$/;
const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB — 앱 WAV 읽기 상한과 같은 자리(그 밖은 들이지 않음)
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const wavPath = (p) => typeof p === 'string' && p.length <= 4096 && path.isAbsolute(p) && /\.wave?$/i.test(p);
const toBuf = (b) => (b instanceof Uint8Array ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : null);

function createSampleStore({ dir, fs = fsp, maxBytes = MAX_BYTES, platform = process.platform }) {
  const copyOf = (sha) => path.join(dir(), `${sha}.wav`);
  const pickedFile = () => path.join(dir(), 'picked.json');
  const droppedFile = () => path.join(dir(), 'dropped.json');
  const norm = (p) => { const r = path.resolve(p); return platform === 'win32' ? r.toLowerCase() : r; };
  /**
   * 링크를 따라가지 않고 연다(검토 2차: 검사와 읽기 사이 바꿔치기 — 연 뒤 핸들로 다시 봄).
   * lstat(링크 아님·파일) → (strict: 실제 경로 = 적힌 경로 — 위 폴더 링크도 거절) → O_NOFOLLOW로 열기 → 열린 핸들의 dev·ino = 처음 lstat · (strict) 실제 경로 다시 같음.
   * 남는 틈: 열기 직전에 바꿨다가 확인 전에 되돌리는 두 번 바꿔치기(로컬 파일을 바꿀 수 있는 사람만) — 열린 핸들의 파일만 읽으므로 그때도 읽는 것은 처음 lstat한 그 파일.
   */
  async function openPlain(p, strict) {
    let l;
    try { l = await fs.lstat(p); } catch (e) { return { why: e && e.code === 'ENOENT' ? '파일이 없어요' : String((e && e.code) || e), missing: true, ...(e && e.code === 'ENOENT' ? { enoent: true } : {}) }; }
    if (l.isSymbolicLink()) return { link: true, why: '링크예요(따라가지 않음)' };
    if (!l.isFile()) return { why: '파일이 아니에요' };
    if (strict && norm(await fs.realpath(p)) !== norm(p)) return { link: true, why: '위 폴더가 링크예요(따라가지 않음)' };
    let fh;
    try { fh = await fs.open(p, fsc.O_RDONLY | (fsc.O_NOFOLLOW || 0)); } catch (e) { return e && e.code === 'ELOOP' ? { link: true, why: '링크예요(따라가지 않음)' } : { why: String((e && e.code) || e) }; }
    try {
      const st = await fh.stat();
      const same = st.isFile() && st.dev === l.dev && st.ino === l.ino && (!strict || norm(await fs.realpath(p)) === norm(p));
      if (!same) { await fh.close(); return { link: true, why: '여는 동안 파일이 바뀌었어요(따라가지 않음)' }; }
      return { fh, st };
    } catch (e) { await fh.close().catch(() => {}); throw e; }
  }
  /** 링크 아닌 파일을 열린 핸들로 읽고 지문 확인. strict = 원래 경로(위 폴더 링크도 거절) · 관리 사본·목록은 폴더 안 이름만 봄 */
  async function readChecked(file, sha, strict = false) {
    const o = await openPlain(file, strict);
    if (!o.fh) return { ok: false, ...o };
    try {
      if (o.st.size > maxBytes) return { ok: false, why: '파일이 너무 커요(1GB 넘음)' };
      const b = await o.fh.readFile();
      return sha === null || hash(b) === sha ? { ok: true, bytes: b } : { ok: false, changed: true, why: '지문이 달라요(파일이 바뀜)' };
    } finally { await o.fh.close().catch(() => {}); }
  }
  /**
   * 관리 폴더 안 파일(사본·picked.json) 읽기 — 폴더를 고정해 봄(검토 4차): 읽기 전 폴더 lstat(링크 아님·폴더)의 dev·ino와 실제 경로를 적고 →
   * 파일을 링크 안 따라 열고 → 연 뒤 폴더 lstat dev·ino·실제 경로가 그대로인지, 파일 경로의 lstat dev·ino = 연 핸들, 파일 실제 경로 = (그 폴더 실제 경로)/이름인지 다시 봄 → 어긋나면 읽은 것을 버림(dirChanged).
   * 보장 범위(정직하게): 검사~확인 사이에 폴더를 한 번 바꿔치기하면 잡는다. 확인 전에 원래대로 되돌리는 **두 번 바꿔치기**(로컬에서 앱 데이터 폴더를 바꿀 수 있는 사람만 가능)는
   * 원리상 막지 못한다(파일 핸들에서 부모 폴더를 알아낼 이식 가능한 길이 없음). 그 경우에도 원래 경로에서 들인 바이트는 지문이 맞아야만 쓰인다.
   */
  async function readManaged(file, sha) {
    const d = dir();
    let d0;
    try { d0 = await fs.lstat(d); } catch (e) { return { ok: false, missing: true, ...(e && e.code === 'ENOENT' ? { enoent: true } : {}), why: String((e && e.code) || e) }; }
    if (d0.isSymbolicLink() || !d0.isDirectory()) return { ok: false, dirLink: true, why: '관리 폴더가 링크예요(읽지 않음)' };
    const rp0 = norm(await fs.realpath(d));
    const o = await openPlain(file, false);
    if (!o.fh) return { ok: false, ...o };
    try {
      const d1 = await fs.lstat(d).catch(() => null), rp1 = await fs.realpath(d).then(norm, () => null);
      const f1 = await fs.lstat(file).catch(() => null), rf = await fs.realpath(file).then(norm, () => null);
      const pinned = d1 && !d1.isSymbolicLink() && d1.dev === d0.dev && d1.ino === d0.ino && rp1 === rp0 && f1 && f1.dev === o.st.dev && f1.ino === o.st.ino && rf === norm(path.join(rp0, path.basename(file)));
      if (!pinned) return { ok: false, dirChanged: true, why: '읽는 동안 관리 폴더가 바뀌었어요(읽은 것을 버림)' };
      if (o.st.size > maxBytes) return { ok: false, why: '파일이 너무 커요(1GB 넘음)' };
      const b = await o.fh.readFile();
      return sha === null || hash(b) === sha ? { ok: true, bytes: b } : { ok: false, changed: true, why: '지문이 달라요(파일이 바뀜)' };
    } finally { await o.fh.close().catch(() => {}); }
  }
  /** 관리 폴더 자체가 (지금) 링크면 쓰지도 읽지도 않음 — 빠른 앞 검사. 읽는 순간의 고정은 readManaged */
  async function dirPlain() { try { return !(await fs.lstat(dir())).isSymbolicLink(); } catch { return true; /* 아직 없음 — mkdir이 만듦 */ } }
  // 사람이 이 컴퓨터에서 고른 원본 경로(지문 → 경로들) — 작품 파일에 적힌 경로는 여기 있을 때만 읽는다(작품 파일이 아무 파일이나 재 보게 하지 않음)
  /** 허용 목록. 관리 폴더가 링크이거나 읽는 동안 바뀌면 null(믿지 않음 — 부르는 쪽이 까닭을 알림) */
  async function readPicked() { try { if (!(await dirPlain())) return null; const r = await readManaged(pickedFile(), null); if (r.dirLink || r.dirChanged) return null; if (!r.ok) return {}; const j = JSON.parse(r.bytes.toString('utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } }
  let pickChain = Promise.resolve();
  function remember(sha, p) {
    const run = pickChain.then(async () => {
      const j = await readPicked(); if (j === null) throw new Error('관리 폴더가 링크이거나 바뀌었어요');
      const list = Array.isArray(j[sha]) ? j[sha].filter((x) => typeof x === 'string') : [];
      if (list.some((x) => norm(x) === norm(p))) return;
      j[sha] = [...list, p].slice(-8);
      await fs.mkdir(dir(), { recursive: true });
      if (!(await dirPlain())) throw new Error('관리 폴더가 링크예요');
      const tmp = `${pickedFile()}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(j), { flag: 'wx' }); await fs.rename(tmp, pickedFile());
    });
    pickChain = run.catch(() => undefined);
    return run;
  }
  /**
   * 지운 표(지문 목록). 관리 폴더가 링크이거나 읽는 동안 바뀌면 null(믿지 않음 → load는 멈춤).
   * D3 P3 메모(12-03): 표가 **깨졌으면**(JSON 아님·배열 아님·읽기 오류) 예전엔 빈 표로 보고 지운 소리를 되살렸다 → 이제 BAD_DROPPED(멈춤 · 이유를 알림).
   * 표가 없을 때만 빈 표. 고치려면 사람이 그 파일을 보고 지우거나 고침(앱이 덮어써 다른 지운 지문을 잃지 않게).
   */
  const BAD_DROPPED = '지운 표(samples/dropped.json)가 깨졌어요 — 지운 소리를 되살리지 않으려고 멈췄어요(그 파일을 확인하세요)';
  async function readDropped() {
    try {
      if (!(await dirPlain())) return null;
      const r = await readManaged(droppedFile(), null);
      if (r.dirLink || r.dirChanged) return null;
      if (!r.ok) return r.enoent ? [] : BAD_DROPPED; // 검토: ENOENT만 '표 없음' — EIO·EACCES 등은 멈춤
      const j = JSON.parse(r.bytes.toString('utf8'));
      return Array.isArray(j) ? j.filter((x) => typeof x === 'string' && SHA.test(x)) : BAD_DROPPED;
    } catch { return BAD_DROPPED; }
  }
  let dropChain = Promise.resolve();
  /** 관리 폴더 안 JSON을 임시 파일 → 이름 바꾸기로(picked.json과 같은 길) */
  async function writeJson(file, v) { await fs.mkdir(dir(), { recursive: true }); if (!(await dirPlain())) throw new Error('관리 폴더가 링크예요'); const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`; await fs.writeFile(tmp, JSON.stringify(v), { flag: 'wx' }); await fs.rename(tmp, file); }
  function setDropped(sha, on) {
    const run = dropChain.then(async () => {
      const list = await readDropped(); if (list === null) throw new Error('관리 폴더가 링크이거나 바뀌었어요'); if (typeof list === 'string') throw new Error(list);
      const has = list.includes(sha); if (has === on) return;
      await writeJson(droppedFile(), on ? [...list, sha] : list.filter((x) => x !== sha));
    });
    dropChain = run.catch(() => undefined);
    return run;
  }
  async function wasPicked(sha, p) { const j = await readPicked(); if (j === null) return null; const list = j[sha]; return Array.isArray(list) && list.some((x) => typeof x === 'string' && norm(x) === norm(p)); }
  /** 지문이 맞는 사본을 확보. 이미 있으면 지문을 다시 보고, 다르면 .broken으로 옆에 두고(못 옮기면 그 위에) 새로 씀. 쓴 뒤 다시 확인 */
  async function writeCopy(sha, bytes) {
    const d = dir(), dest = copyOf(sha);
    await fs.mkdir(d, { recursive: true });
    if (!(await dirPlain())) throw new Error('관리 폴더가 링크예요(쓰지 않음)');
    const have = await readManaged(dest, sha).catch(() => null);
    if (have && (have.dirLink || have.dirChanged)) throw new Error(have.why);
    if (have && have.ok) return;
    if (have && !have.missing) { try { await fs.rename(dest, `${dest}.broken`); } catch { /* 못 옮기면 아래 이름 바꾸기가 덮음 */ } }
    const tmp = `${dest}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, bytes, { flag: 'wx' });
    await fs.rename(tmp, dest);
    const check = await readManaged(dest, sha).catch((e) => ({ ok: false, why: String(e && e.code || e) }));
    if (!check.ok) throw new Error(`사본을 확보하지 못했어요: ${check.why}`);
  }

  /** 가져오기: 원본(또는 화면이 보낸 바이트) → 지문 이름 사본. 답 { status: 'kept', sha256, path?, bytes } */
  async function keep(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      const src = wavPath(a.path) ? a.path : null;
      let bytes = null, fromSrc = false;
      if (src) { const r = await readChecked(src, a.sha256, true).catch((e) => ({ ok: false, why: String(e && e.code || e) })); if (r.ok) { bytes = r.bytes; fromSrc = true; } else if (r.changed) return { status: 'changed', why: r.why }; } // 링크로 고른 파일은 경로를 남기지 않고 바이트로
      if (!bytes) { const b = toBuf(a.bytes); if (!b) return { status: 'rejected', why: '원본 경로도 바이트도 없어요' }; if (b.length > maxBytes) return { status: 'too-big', why: '파일이 너무 커요(1GB 넘음)' }; if (hash(b) !== a.sha256) return { status: 'changed', why: '바이트와 지문이 달라요' }; bytes = b; }
      await writeCopy(a.sha256, bytes);
      await setDropped(a.sha256, false); // 사람이 같은 소리를 다시 들임 — 지운 표에서 뺌
      // 검토 2차: 경로 기억을 못 하면 숨기지 않음 — 사본은 남았지만 다시 열 때 원래 경로에서 들이지 못함(remembered: false · 까닭)
      const mem = fromSrc ? await remember(a.sha256, src).then(() => null, (e) => String((e && e.message) || e)) : null;
      return { status: 'kept', sha256: a.sha256, bytes: bytes.length, ...(fromSrc ? { path: src, remembered: mem === null } : {}), ...(mem ? { why: `원래 경로를 기억하지 못했어요: ${mem}` } : {}) };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }

  /** 다시 열기: 사본 → (사람이 이 컴퓨터에서 고른 적 있는) 원래 경로(지문 확인 뒤 다시 들임) → 없음. 답 { status: 'ok', from, bytes } | { status: 'changed'|'missing', why } */
  async function load(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      // 검토 3·4차: 관리 폴더가 이미 링크면 원본을 읽기 전에 멈춤 · 사본·picked.json은 폴더를 고정해 읽고(readManaged) 그 사이 폴더가 바뀌면 버리고 멈춤.
      //   보장 범위: 정적 링크와 한 번 바꿔치기. 확인 전에 되돌리는 두 번 바꿔치기는 막지 못함(readManaged 주석) — 그때도 원본 바이트는 지문이 맞아야만.
      const DIR_WHY = '관리 폴더가 링크이거나 읽는 동안 바뀌었어요(읽지 않음 — 앱 데이터 samples 폴더를 확인하세요)';
      if (!(await dirPlain())) return { status: 'error', why: '관리 폴더가 링크예요(읽지 않음 — 앱 데이터 samples 폴더를 확인하세요)' };
      const dropped = await readDropped();
      if (dropped === null) return { status: 'error', why: DIR_WHY };
      if (typeof dropped === 'string') return { status: 'error', why: dropped };
      if (dropped.includes(a.sha256)) return { status: 'dropped', why: '지운 녹음 — 사람이 지운 소리라 되살리지 않아요' }; // D3 M3
      const c = await readManaged(copyOf(a.sha256), a.sha256).catch(() => null);
      if (c && c.ok) return { status: 'ok', from: 'copy', bytes: new Uint8Array(c.bytes) };
      if (c && (c.dirLink || c.dirChanged)) return { status: 'error', why: DIR_WHY };
      if (!wavPath(a.path)) return { status: 'missing', why: '앱 사본이 없고 원래 경로를 몰라요' };
      const picked = await wasPicked(a.sha256, a.path);
      if (picked === null) return { status: 'error', why: DIR_WHY };
      if (!picked) return { status: 'missing', why: '원래 경로 확인 안 함(이 컴퓨터에서 고른 적 없는 경로) — 다시 연결' };
      const s = await readChecked(a.path, a.sha256, true).catch((e) => ({ ok: false, why: String((e && e.code) || e) }));
      if (!s.ok) return { status: s.changed ? 'changed' : 'missing', why: s.missing ? '원래 자리에 파일이 없어요' : s.link ? `원래 자리가 ${s.why}` : s.why };
      await writeCopy(a.sha256, s.bytes);
      return { status: 'ok', from: 'source', bytes: new Uint8Array(s.bytes) };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }
  /** D3 M3: 지우기(사람이 확인한 뒤). 지운 표에 먼저 남기고(되살림 막기) → 사본·.broken 지움(이름은 지문에서만 — 화면이 경로를 못 정함) → 고른 경로 기억 지움. 답 { status: 'dropped', removed } */
  async function drop(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      if (!(await dirPlain())) return { status: 'error', why: '관리 폴더가 링크예요(지우지 않음)' };
      await setDropped(a.sha256, true);
      let removed = 0;
      for (const f of [copyOf(a.sha256), `${copyOf(a.sha256)}.broken`]) {
        const l = await fs.lstat(f).catch(() => null); if (!l) continue;
        if (l.isSymbolicLink() || !l.isFile()) return { status: 'error', why: '사본 자리가 파일이 아니에요(지우지 않음)' };
        await fs.unlink(f); removed++;
      }
      const run = pickChain.then(async () => { const j = await readPicked(); if (j && j[a.sha256]) { delete j[a.sha256]; await writeJson(pickedFile(), j); } });
      pickChain = run.catch(() => undefined); await run;
      return { status: 'dropped', removed };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }
  return { keep, load, drop };
}

/** main에서 한 줄: 채널 cw:sample({ action: 'keep' | 'load' | 'drop', … }) */
function wireApp(ipcMain, assertTrustedFrame, app) {
  const store = createSampleStore({ dir: () => path.join(app.getPath('userData'), 'samples') });
  ipcMain.handle('cw:sample', (event, a) => {
    assertTrustedFrame(event);
    const action = a && a.action;
    return action === 'keep' ? store.keep(a) : action === 'load' ? store.load(a) : action === 'drop' ? store.drop(a) : { status: 'rejected', why: '모르는 일' };
  });
  return store;
}

module.exports = { createSampleStore, wireApp, MAX_BYTES };
