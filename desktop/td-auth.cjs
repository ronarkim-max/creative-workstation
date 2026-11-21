'use strict';
/**
 * TD-TOKEN-01 (사용자 2026-11-21 09:50 "자꾸 터치 디자이너가 나한테 뭐 MCP 사용 허가라는 크롬 창을 띄워가지고 내가 허가를 해줘야 되거든.
 * 이거는 내가 항상 해줘야 되는 거야? 자동으로 되게 못하나?" → 권장안 "출입증을 암호화해서 저장" → 09:51 "권장하는 대로 하자"):
 * TDMCP(TD 안 MCP)의 OAuth 출입증(토큰)과 등록된 앱 정보(client info)를 **이 Windows 사용자만 풀 수 있게** 암호화해 userData에 둔다.
 * 전에는 허브 메모리에만 있어 앱을 켤 때마다 브라우저 동의 창이 떴음(그 규칙을 바꿈 — DECISIONS_CURRENT TD-TOKEN-01).
 *  - 암호화는 Electron safeStorage(Windows = DPAPI). 쓸 수 없으면 **평문으로 쓰지 않고** 메모리만(상태에 그렇게 알림).
 *  - 파일이 깨졌거나 풀리지 않으면 버리고 없는 것으로(다시 한 번 동의).
 *  - 내용(토큰)은 어디에도 적지 않는다(기록·상태·오류 글에 값 없음).
 */
const MAX_BYTES = 64 * 1024;

function createTdAuthStore({ file, fs, safe }) {
  const can = () => { try { return !!(safe && typeof safe.isEncryptionAvailable === 'function' && safe.isEncryptionAvailable()); } catch { return false; } };
  let note = '';
  /** 저장된 것(평범한 객체 {tokens?, client?}) 또는 null */
  function load() {
    if (!can()) { note = 'memory'; return null; }
    let buf;
    try { buf = fs.readFileSync(file); } catch { note = 'none'; return null; }
    try {
      if (!buf || buf.length === 0 || buf.length > MAX_BYTES) throw new Error('size');
      const v = JSON.parse(safe.decryptString(buf));
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('shape');
      const out = {};
      if (v.tokens && typeof v.tokens === 'object' && typeof v.tokens.access_token === 'string') out.tokens = v.tokens;
      if (v.client && typeof v.client === 'object' && typeof v.client.client_id === 'string') out.client = v.client;
      if (!out.tokens && !out.client) throw new Error('empty');
      note = 'saved';
      return out;
    } catch {
      note = 'broken';
      try { fs.unlinkSync(file); } catch { /* 이미 없음 */ }
      return null;
    }
  }
  /** data = {tokens?, client?} 또는 null(지움). 암호화가 안 되면 아무것도 쓰지 않음 */
  function save(data) {
    if (data === null) return forget();
    if (!data || typeof data !== 'object') return false;
    if (!can()) { note = 'memory'; return false; }
    const keep = {};
    if (data.tokens && typeof data.tokens === 'object') keep.tokens = data.tokens;
    if (data.client && typeof data.client === 'object') keep.client = data.client;
    if (!keep.tokens && !keep.client) return false;
    try {
      const enc = safe.encryptString(JSON.stringify(keep));
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, enc, { mode: 0o600 });
      fs.renameSync(tmp, file);
      note = 'saved';
      return true;
    } catch { note = 'write-failed'; return false; }
  }
  function forget() {
    let had = false;
    try { fs.unlinkSync(file); had = true; } catch { /* 없음 */ }
    note = can() ? 'none' : 'memory';
    return had;
  }
  function status() {
    if (!can()) return { mode: 'memory', text: '이 PC에서 암호화 저장을 쓸 수 없어 TD 허가를 기억하지 못해요(앱을 켤 때마다 한 번 허가)' };
    let saved = false;
    try { saved = fs.statSync(file).isFile(); } catch { /* 없음 */ }
    if (saved) return { mode: 'saved', text: 'TD 허가를 암호화해 기억하고 있어요(다음부터 창 없이 연결)' };
    if (note === 'broken') return { mode: 'none', text: '기억한 TD 허가가 깨져 지웠어요 — 다음 연결 때 한 번 허가' };
    return { mode: 'none', text: '기억한 TD 허가 없음 — 처음 한 번 허가하면 기억해요' };
  }
  return { available: can, load, save, forget, status };
}

module.exports = { createTdAuthStore, MAX_BYTES };
