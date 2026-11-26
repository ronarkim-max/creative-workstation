'use strict';
/**
 * FX-05 샘플 앱 관리 사본(사용자 11-26 13:3x "앱 관리 사본 (권장)": 원본은 읽기만 하고 앱 데이터에 지문 이름 사본을 둔다. 작품에는 지문과 원래 경로를 남긴다
 * — 내장 Blender 장면(blend-store.cjs)과 같은 방식).
 *  - 자리: userData/samples/<sha256>.wav (사람의 원본 파일·작품 폴더는 건드리지 않음)
 *  - keep({ path, sha256, bytes }): 사람이 가져온 WAV를 사본으로. path(preload가 webUtils로 읽은 원래 경로)가 있으면 **그 원본을 읽기만** 해 지문을 맞춰 보고 복사,
 *    경로가 없으면(끌어 놓은 Blob 등) 화면이 보낸 바이트의 지문을 맞춰 보고 씀. 같은 지문의 사본이 있으면 다시 쓰지 않음. 임시 파일 → 이름 바꾸기.
 *  - load({ sha256, path }): 다시 열 때. ① 사본(지문 다시 확인) → ② 없으면 원래 경로에서 지문 확인 뒤 다시 들임(사본도 다시 만듦) →
 *    지문이 다르면 'changed'(바꿔 연결하지 않음 — 사람이 '다시 연결'로) → ③ 둘 다 없으면 'missing'.
 *  - 화면은 경로를 정하지 못한다: 사본 이름은 지문에서만. 원래 경로는 읽기 전용 · 절대 경로 · .wav만 · 지문이 맞을 때만 바이트를 돌려줌(작품 파일이 다른 파일을 읽게 만들 수 없음).
 */
const path = require('node:path');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');

const SHA = /^[0-9a-f]{64}$/;
const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB — 앱 WAV 읽기 상한과 같은 자리(그 밖은 들이지 않음)
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const wavPath = (p) => typeof p === 'string' && p.length <= 4096 && path.isAbsolute(p) && /\.wave?$/i.test(p);
const toBuf = (b) => (b instanceof Uint8Array ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : null);

function createSampleStore({ dir, fs = fsp, maxBytes = MAX_BYTES }) {
  const copyOf = (sha) => path.join(dir(), `${sha}.wav`);
  async function readChecked(file, sha) {
    const st = await fs.stat(file);
    if (!st.isFile()) return { ok: false, why: '파일이 아니에요' };
    if (st.size > maxBytes) return { ok: false, why: '파일이 너무 커요(1GB 넘음)' };
    const b = await fs.readFile(file);
    return hash(b) === sha ? { ok: true, bytes: b } : { ok: false, changed: true, why: '지문이 달라요(파일이 바뀜)' };
  }
  async function writeCopy(sha, bytes) {
    const d = dir(), dest = copyOf(sha);
    await fs.mkdir(d, { recursive: true });
    try { if ((await fs.stat(dest)).isFile()) return; } catch { /* 없음 — 씀 */ }
    const tmp = `${dest}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, bytes);
    await fs.rename(tmp, dest);
  }

  /** 가져오기: 원본(또는 화면이 보낸 바이트) → 지문 이름 사본. 답 { status: 'kept', sha256, path?, bytes } */
  async function keep(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      const src = wavPath(a.path) ? a.path : null;
      let bytes = null;
      if (src) { const r = await readChecked(src, a.sha256).catch((e) => ({ ok: false, why: String(e && e.code || e) })); if (r.ok) bytes = r.bytes; else if (r.changed) return { status: 'changed', why: r.why }; }
      if (!bytes) { const b = toBuf(a.bytes); if (!b) return { status: 'rejected', why: '원본 경로도 바이트도 없어요' }; if (b.length > maxBytes) return { status: 'too-big', why: '파일이 너무 커요(1GB 넘음)' }; if (hash(b) !== a.sha256) return { status: 'changed', why: '바이트와 지문이 달라요' }; bytes = b; }
      await writeCopy(a.sha256, bytes);
      return { status: 'kept', sha256: a.sha256, bytes: bytes.length, ...(src ? { path: src } : {}) };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }

  /** 다시 열기: 사본 → 원래 경로(지문 확인 뒤 다시 들임) → 없음. 답 { status: 'ok', from: 'copy'|'source', bytes: Uint8Array } | { status: 'changed'|'missing', why } */
  async function load(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      const c = await readChecked(copyOf(a.sha256), a.sha256).catch(() => null);
      if (c && c.ok) return { status: 'ok', from: 'copy', bytes: new Uint8Array(c.bytes) };
      // 사본이 깨졌으면(지문 다름) 지우지 않고 옆에 둠 — 원래 경로에서 다시 만들 때 덮지 않게 이름을 바꿔 둔다
      if (c && c.changed) { try { await fs.rename(copyOf(a.sha256), `${copyOf(a.sha256)}.broken`); } catch { /* 그대로 */ } }
      if (!wavPath(a.path)) return { status: 'missing', why: '앱 사본이 없고 원래 경로를 몰라요' };
      const s = await readChecked(a.path, a.sha256).catch((e) => ({ ok: false, why: e && e.code === 'ENOENT' ? '원래 자리에 파일이 없어요' : String((e && e.code) || e) }));
      if (!s.ok) return { status: s.changed ? 'changed' : 'missing', why: s.why };
      await writeCopy(a.sha256, s.bytes);
      return { status: 'ok', from: 'source', bytes: new Uint8Array(s.bytes) };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }
  return { keep, load };
}

/** main에서 한 줄: 채널 cw:sample({ action: 'keep' | 'load', … }) */
function wireApp(ipcMain, assertTrustedFrame, app) {
  const store = createSampleStore({ dir: () => path.join(app.getPath('userData'), 'samples') });
  ipcMain.handle('cw:sample', (event, a) => {
    assertTrustedFrame(event);
    const action = a && a.action;
    return action === 'keep' ? store.keep(a) : action === 'load' ? store.load(a) : { status: 'rejected', why: '모르는 일' };
  });
  return store;
}

module.exports = { createSampleStore, wireApp, MAX_BYTES };
