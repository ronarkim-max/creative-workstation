'use strict';
// main.cjs 상한(STRUCT-WIRING-01) — 앱 데이터 폴더에 쓰는 화면 저장소의 IPC를 한 줄로 엶: 자동 저장 디스크 사본(요청표 97) · 샘플 앱 관리 사본(FX-05).
// 각 파일이 자기 채널을 연다(이 파일은 부르기만).
function wireApp(ipcMain, assertTrustedFrame, app) {
  return { autosave: require('./autosave-disk.cjs').wireApp(ipcMain, assertTrustedFrame, app), samples: require('./sample-store.cjs').wireApp(ipcMain, assertTrustedFrame, app) };
}
module.exports = { wireApp };
