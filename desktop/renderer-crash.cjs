'use strict';
// CRASH-REC-01(P0-03·P0-04 · 2026-11-25 · 사용자 가이드 "원본 보존·자동 저장·충돌·비정상 종료 복구 강화"):
// 앱 화면(렌더러)이 갑자기 죽으면(crashed·oom·killed …) 전에는 기록만 남기고 빈 창으로 두었다 — 사람은 앱을 껐다 켜야 '이어서 하기'를 볼 수 있었음.
// 이제: 죽는 순간 이 컴퓨터 저장소(자동 저장)를 디스크로 내리고 → 같은 창에 화면을 다시 띄움 → 화면은 기존 복구 알림으로 이어서 할지 묻는다(새 화면 없음).
// 화면이 1분 안에 세 번 넘게 죽으면 되풀이(죽음 → 다시 띄움 → 죽음)를 멈추고 다시 띄울지 사람에게 묻는다(작업은 자동 저장에 그대로).
// 'clean-exit'(창을 닫는 정상 끝)는 건드리지 않는다. 멈춤(unresponsive)은 기록만 — 기다리면 풀릴 수 있어 일부러 다시 띄우지 않음(그 사이 편집을 잃지 않게).
// 이 파일은 디스크에 직접 쓰지 않는다(flush = Chromium이 제 저장소를 내림).
// main의 2초마다 내리기(까닭 옮겨 적음): 자동 저장(이 컴퓨터 저장소 localStorage)은 Chromium이 디스크에 늦게 쓴다(기본 약 5초, 자주 쓰면 더 늦춤) —
// 그 사이 앱이 강제로 꺼지면 "이어서 하기" 기록이 사라진다(real-app 3.1에서 "웬만하면 안 뜸"). 화면이 자동 저장을 쓴 직후에도 flushNow로 바로 내린다.

function createRendererCrash({ now = Date.now, log = () => {}, flush = () => {}, ask = null, later = setTimeout, windowMs = 60000, maxReloads = 3, delayMs = 300 } = {}) {
  const recent = [];
  let pending = null; // 다음에 뜨는 화면에 한 번 알릴 것
  let lastFlush = -Infinity;

  /** 화면이 죽음. reload = 같은 창에 화면 다시 띄우기. 돌려줌: 'ignored' | 'reloading' | 'asking' */
  function gone(details, reload) {
    const reason = String((details && details.reason) || 'unknown'), exitCode = details && Number.isFinite(details.exitCode) ? details.exitCode : null;
    log('render-process-gone', { reason, exitCode });
    if (reason === 'clean-exit') return 'ignored';
    try { flush(); } catch { /* 이미 닫히는 중 */ }
    const t = now();
    while (recent.length && t - recent[0] > windowMs) recent.shift();
    recent.push(t);
    pending = { reason, exitCode, at: t, times: recent.length };
    if (recent.length <= maxReloads || !ask) { later(reload, delayMs); return 'reloading'; }
    Promise.resolve(ask({
      type: 'warning', buttons: ['다시 띄우기', '그대로 두기'], defaultId: 0, cancelId: 1, title: 'Renat Table',
      message: `앱 화면이 1분 안에 ${recent.length}번 꺼졌어요(${reason}).`,
      detail: '저장하지 않은 작업은 이 컴퓨터에 자동 저장돼 있어요 — 다시 띄우면 "이어서 하기"로 물어요. 계속 꺼지면 앱을 껐다 켜 주세요.',
    })).then((r) => { if (r && r.response === 0) { recent.length = 0; reload(); } }, () => undefined);
    return 'asking';
  }

  /** 창 하나를 지켜봄 */
  function watch(win, reload) {
    win.webContents.on('render-process-gone', (_e, d) => { if (!win.isDestroyed()) gone(d, () => { if (!win.isDestroyed()) reload(); }); });
    win.on('unresponsive', () => log('unresponsive'));
    win.on('responsive', () => log('responsive'));
  }

  /** 새로 뜬 화면이 한 번 묻는다: 방금 화면이 죽어서 다시 띄운 것인지(한 번 알리면 지움) */
  function take() { const p = pending; pending = null; return p; }

  /** 화면이 자동 저장을 쓴 직후: 디스크로 바로 내림(앱이 강제로 꺼져도 남게) — 너무 잦으면 건너뜀(2초마다 내리기는 main이 따로) */
  function flushNow() {
    const t = now();
    if (t - lastFlush < 250) return { flushed: false };
    lastFlush = t;
    try { flush(); return { flushed: true }; } catch { return { flushed: false }; }
  }

  return { gone, watch, take, flushNow };
}

// main.cjs 연결(파일 크기 상한 때문에 여기로) — 채널 이름·신뢰 검사는 그대로
function wireIpc(ipcMain, assertTrustedFrame, rc, saveImpl) {
  ipcMain.handle('cw:crash-note', (e) => { assertTrustedFrame(e); return rc.take(); });
  ipcMain.handle('cw:save-download', (e, a) => { assertTrustedFrame(e); const f = saveImpl(); return f ? f(a) : { ok: false, why: '저장 준비 전' }; });
  ipcMain.handle('cw:autosave-flush', (e) => { assertTrustedFrame(e); return rc.flushNow(); });
}

module.exports = { createRendererCrash, wireIpc };
