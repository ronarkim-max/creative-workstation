'use strict';
// SAVE-WIN-01(2026-11-26, 사용자 PC P54에서 찾음 · 사용자 일괄 승인 → 코드로): Windows 배포본에서 화면의 <a download> 내려받기가
// "completed"로 끝나는데 파일이 생기지 않았다 — 사람이 저장 창으로 고른 자리(문서 폴더 · 임시 폴더 모두)에도, 시험이 정한 자리에도.
// 같은 앱의 메인 프로세스가 같은 자리에 쓰면(fs) 생긴다. 그래서 데스크톱에서는 화면이 내려받을 바이트를 IPC로 넘기고,
// 메인이 **사람에게 저장 창으로 물은 뒤** 그 자리에 쓴다(조용히 쓰지 않음 — 예전 will-download와 같은 약속).
//  - 이름은 파일 이름만(경로 조각 거절) · 크기 상한 · 사람이 고르지 않은 곳에는 쓰지 않는다.
//  - MUSIC-EXPORT-ONE-DIALOG 짝(WAV + .events.json)은 같은 companion이 그대로 처리(저장 창 한 번).
//  - 작품 저장(creative-workstation-a/b.json)은 쓰는 동안 창 닫기를 미룬다(예전 projectSaves 약속 그대로).
const path = require('node:path');

const MAX_BYTES = 512 * 1024 * 1024;
const PROJECT = /^creative-workstation-[ab]\.json$/;

function cleanName(name) {
  const s = String(name ?? '');
  if (!s || s.length > 200 || s !== path.basename(s) || /[\\/:*?"<>|\0]/.test(s) || s === '.' || s === '..') return null;
  return s;
}

/**
 * @param {{ ask(defaultPath: string): Promise<string | null>, write(p: string, bytes: Uint8Array): void,
 *           downloadsDir(): string, companion: ReturnType<typeof import('./download-companion.cjs').createCompanion>,
 *           projectStart?(): void, projectEnd?(ok: boolean): void, recordSaved?(bytes: Uint8Array): Promise<unknown> }} io
 */
function createSaveDownload(io) {
  return async function saveDownload(a) {
    const name = cleanName(a && a.name);
    if (!name) throw new TypeError('save download: { name: 파일 이름(경로 없이 200자까지), bytes }');
    const bytes = a.bytes;
    if (!(bytes instanceof Uint8Array) || bytes.length > MAX_BYTES) throw new TypeError(`save download: bytes는 Uint8Array(${MAX_BYTES} 바이트까지)`);
    const temp = io.companion.tempFor(name);
    if (temp) {
      let ok = false;
      try { io.write(temp, bytes); ok = true; } finally { await io.companion.logDone(ok ? 'completed' : 'interrupted'); }
      return { ok: true, saved: 'beside-wav' };
    }
    const wav = /\.wav$/i.test(name), project = PROJECT.test(name);
    if (wav) io.companion.wavStarted(name);
    if (project && io.projectStart) io.projectStart();
    let state = 'cancelled', where = null;
    try {
      where = await io.ask(path.join(io.downloadsDir(), name));
      if (!where) return { ok: false, canceled: true };
      // D8-CKPT-LIFE: 저장하는 작품·라이브러리가 가리키는 메시 체크포인트를 장부에(쓰기 전에). 못 쓰면 저장은 하고 경고(정리는 보류 표식으로 막힘)
      const rec = io.recordSaved && !wav && /\.json$/i.test(name) ? await io.recordSaved(bytes).catch((e) => ({ status: 'error', why: String((e && e.message) || e) })) : null;
      io.write(where, bytes); state = 'completed';
      return { ok: true, path: where, ...(rec && rec.status !== 'ok' ? { warning: `저장했어요 — 다만 이 작품이 쓰는 메시 기록을 장부에 못 적었어요(${rec.why || '이유 모름'}). ${rec.held === false ? '이번 실행에서는 메시 기록 정리를 멈춰요 — 앱 데이터 blend-scenes 폴더 권한을 확인하세요' : '메시 기록 정리가 이 기록들을 지우지 않게 표식을 남겼어요'}`, ...(rec.held === false && Array.isArray(rec.ckpts) ? { held: false, ckpts: rec.ckpts } : {}) } : {}) };
    } finally {
      if (wav) await io.companion.wavDone(state, state === 'completed' ? where : null);
      if (project && io.projectEnd) io.projectEnd(state === 'completed');
    }
  };
}

// main.cjs 연결(파일 크기 상한 때문에 여기로): 저장 창·쓰기·프로젝트 저장 중 창 닫기 미룸
function wireMain({ companion, app, dialog, fs, win, saves, recordSaved = null }) {
  return createSaveDownload({ recordSaved,
    companion, downloadsDir: () => app.getPath('downloads'),
    ask: async (defaultPath) => { const r = await dialog.showSaveDialog(win(), { title: 'Save file', defaultPath }); return r.canceled ? null : r.filePath || null; },
    write: (p, bytes) => fs.writeFileSync(p, bytes),
    projectStart: () => { const w = win(), s = w && saves.get(w); if (s) s.count++; },
    projectEnd: (ok) => {
      const owner = win(), s = owner && saves.get(owner); if (!s) return;
      s.count--; if (!ok) s.closeRequested = false;
      if (!s.count && s.closeRequested && !owner.isDestroyed()) owner.close();
    },
  });
}

module.exports = { createSaveDownload, wireMain, cleanName, MAX_BYTES };
