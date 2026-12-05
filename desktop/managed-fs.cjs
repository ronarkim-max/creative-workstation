'use strict';
/**
 * 앱 관리 폴더 안 파일을 **링크를 따라가지 않고** 읽는 공통 길(FX-05 sample-store.cjs에서 그대로 옮김 — 검토 2·4차 결과 그대로).
 * D8-MESH-GC(사용자 2026-12-03 21시 승인): 메시 체크포인트 정리(blend-mesh-gc.cjs)도 같은 길을 씀 — 새 방식을 만들지 않음.
 *  - openPlain(p, strict): lstat(링크 아님·파일) → (strict: 실제 경로 = 적힌 경로) → O_NOFOLLOW 열기 → 열린 핸들 dev·ino = 처음 lstat
 *  - readManaged(file, sha): 관리 폴더를 고정해 봄(폴더 lstat·실제 경로 앞뒤 같음 · 파일 실제 경로 = 폴더/이름)
 *  - readChecked(file, sha, strict): 링크 아닌 파일을 열린 핸들로 읽고 지문 확인
 *  - dirPlain(): 관리 폴더가 지금 링크가 아님(없으면 true — mkdir이 만듦)
 */
const path = require('node:path');
const crypto = require('node:crypto');
const fsc = require('node:fs').constants;

const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** @param {{ dir: () => string, fs: typeof import('node:fs/promises'), maxBytes: number, platform?: string }} o */
function createManagedFs({ dir, fs, maxBytes, platform = process.platform }) {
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
  return { norm, openPlain, readChecked, readManaged, dirPlain };
}

module.exports = { createManagedFs };
