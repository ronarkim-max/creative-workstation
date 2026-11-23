'use strict';
// RT-TDR-01: 실시간 3D 화면 시험·진단 손잡이(새 사용자 UI 아님). 앱을 켤 때의 환경 변수만 읽어 화면에 글로 넘긴다 —
//   CW_RT_OFF   쉼표 목록(예 'vpl,water' — 이름 뜻은 app/src/app/blend-rt-debug.ts RT_OFF_KEYS)
//   CW_RT_FORCE safe | full | studio(시작 길)
// 해석(모르는 이름 표시 포함)은 화면 쪽이 함 — 여기서는 길이만 자름(글 말고 다른 것은 안 넘김).
const clip = (v) => (typeof v === 'string' ? v.slice(0, 200) : '');
function rtDebugFromEnv(env) { const e = env || {}; return { off: clip(e.CW_RT_OFF), force: clip(e.CW_RT_FORCE) }; }
function wire(ipcMain, assertTrustedFrame, env = () => process.env) {
  ipcMain.handle('cw:rt-debug', (event) => { assertTrustedFrame(event); return rtDebugFromEnv(env()); });
}
module.exports = { rtDebugFromEnv, wire };
