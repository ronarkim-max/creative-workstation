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
 */
const path = require('node:path');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');

const SHA = /^[0-9a-f]{64}$/;
const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB — 앱 WAV 읽기 상한과 같은 자리(그 밖은 들이지 않음)
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const wavPath = (p) => typeof p === 'string' && p.length <= 4096 && path.isAbsolute(p) && /\.wave?$/i.test(p);
const toBuf = (b) => (b instanceof Uint8Array ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : null);

function createSampleStore({ dir, fs = fsp, maxBytes = MAX_BYTES, platform = process.platform }) {
  const copyOf = (sha) => path.join(dir(), `${sha}.wav`);
  const pickedFile = () => path.join(dir(), 'picked.json');
  const norm = (p) => { const r = path.resolve(p); return platform === 'win32' ? r.toLowerCase() : r; };
  async function readChecked(file, sha) {
    const st = await fs.stat(file);
    if (!st.isFile()) return { ok: false, why: '파일이 아니에요' };
    if (st.size > maxBytes) return { ok: false, why: '파일이 너무 커요(1GB 넘음)' };
    const b = await fs.readFile(file);
    return hash(b) === sha ? { ok: true, bytes: b } : { ok: false, changed: true, why: '지문이 달라요(파일이 바뀜)' };
  }
  /** 심볼릭 링크(파일 자체·위 폴더 어디든)는 따라가지 않음 — 실제 경로가 적힌 경로와 같을 때만 */
  async function plainPath(p) {
    try { const l = await fs.lstat(p); if (l.isSymbolicLink() || !l.isFile()) return false; return norm(await fs.realpath(p)) === norm(p); } catch { return false; }
  }
  // 사람이 이 컴퓨터에서 고른 원본 경로(지문 → 경로들) — 작품 파일에 적힌 경로는 여기 있을 때만 읽는다(작품 파일이 아무 파일이나 재 보게 하지 않음)
  async function readPicked() { try { const j = JSON.parse(await fs.readFile(pickedFile(), 'utf8')); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } }
  let pickChain = Promise.resolve();
  function remember(sha, p) {
    const run = pickChain.then(async () => {
      const j = await readPicked(), list = Array.isArray(j[sha]) ? j[sha].filter((x) => typeof x === 'string') : [];
      if (list.some((x) => norm(x) === norm(p))) return;
      j[sha] = [...list, p].slice(-8);
      await fs.mkdir(dir(), { recursive: true });
      const tmp = `${pickedFile()}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(j)); await fs.rename(tmp, pickedFile());
    });
    pickChain = run.catch(() => undefined);
    return run;
  }
  async function wasPicked(sha, p) { const list = (await readPicked())[sha]; return Array.isArray(list) && list.some((x) => typeof x === 'string' && norm(x) === norm(p)); }
  /** 지문이 맞는 사본을 확보. 이미 있으면 지문을 다시 보고, 다르면 .broken으로 옆에 두고(못 옮기면 그 위에) 새로 씀. 쓴 뒤 다시 확인 */
  async function writeCopy(sha, bytes) {
    const d = dir(), dest = copyOf(sha);
    await fs.mkdir(d, { recursive: true });
    const have = await readChecked(dest, sha).catch(() => null);
    if (have && have.ok) return;
    if (have) { try { await fs.rename(dest, `${dest}.broken`); } catch { /* 못 옮기면 아래 이름 바꾸기가 덮음 */ } }
    const tmp = `${dest}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, bytes);
    await fs.rename(tmp, dest);
    const check = await readChecked(dest, sha).catch((e) => ({ ok: false, why: String(e && e.code || e) }));
    if (!check.ok) throw new Error(`사본을 확보하지 못했어요: ${check.why}`);
  }

  /** 가져오기: 원본(또는 화면이 보낸 바이트) → 지문 이름 사본. 답 { status: 'kept', sha256, path?, bytes } */
  async function keep(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      const src = wavPath(a.path) && (await plainPath(a.path)) ? a.path : null; // 링크로 고른 파일은 경로를 남기지 않고 바이트로
      let bytes = null, fromSrc = false;
      if (src) { const r = await readChecked(src, a.sha256).catch((e) => ({ ok: false, why: String(e && e.code || e) })); if (r.ok) { bytes = r.bytes; fromSrc = true; } else if (r.changed) return { status: 'changed', why: r.why }; }
      if (!bytes) { const b = toBuf(a.bytes); if (!b) return { status: 'rejected', why: '원본 경로도 바이트도 없어요' }; if (b.length > maxBytes) return { status: 'too-big', why: '파일이 너무 커요(1GB 넘음)' }; if (hash(b) !== a.sha256) return { status: 'changed', why: '바이트와 지문이 달라요' }; bytes = b; }
      await writeCopy(a.sha256, bytes);
      if (fromSrc) await remember(a.sha256, src).catch(() => undefined);
      return { status: 'kept', sha256: a.sha256, bytes: bytes.length, ...(fromSrc ? { path: src } : {}) };
    } catch (e) { return { status: 'error', why: String((e && e.message) || e) }; }
  }

  /** 다시 열기: 사본 → (사람이 이 컴퓨터에서 고른 적 있는) 원래 경로(지문 확인 뒤 다시 들임) → 없음. 답 { status: 'ok', from, bytes } | { status: 'changed'|'missing', why } */
  async function load(a) {
    try {
      if (!a || typeof a !== 'object' || !SHA.test(a.sha256)) return { status: 'rejected', why: '지문이 sha256이 아니에요' };
      const c = await readChecked(copyOf(a.sha256), a.sha256).catch(() => null);
      if (c && c.ok) return { status: 'ok', from: 'copy', bytes: new Uint8Array(c.bytes) };
      if (!wavPath(a.path)) return { status: 'missing', why: '앱 사본이 없고 원래 경로를 몰라요' };
      if (!(await wasPicked(a.sha256, a.path))) return { status: 'missing', why: '원래 경로 확인 안 함(이 컴퓨터에서 고른 적 없는 경로) — 다시 연결' };
      if (!(await plainPath(a.path))) return { status: 'missing', why: '원래 자리에 파일이 없거나 링크예요(따라가지 않음)' };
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
