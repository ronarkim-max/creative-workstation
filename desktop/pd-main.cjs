'use strict';
/**
 * PD-LITE-01 데스크톱 쪽 배선(main.cjs를 작게 두려고 따로): FUDI 다리(pd-bridge.cjs)가 받은 문장을 화면으로 보내고,
 * AI-MCP-01이 화면에 묻는 것(mark·graph·revert)을 'cw:pd-ask' → 'cw:pd-answer'로 주고받는다.
 * 화면 = 앱 안 Pd의 정본(작품 문서의 Pd 트랙 패치 + 소리 처리기). 데스크톱은 Pd를 갖지 않는다.
 */
const { createPdBridge } = require('./pd-bridge.cjs');

const ASK_MS = 8000;
const OPS = new Set(['mark', 'graph', 'revert', 'patch', 'probe', 'set']); // patch·probe·set = PD-INTEG 거래(pd-app-tx.cjs)

/**
 * @param {object} o
 * @param {import('electron').IpcMain} o.ipcMain
 * @param {() => (import('electron').BrowserWindow | null)} o.window
 * @param {(event: any) => void} o.assertTrustedFrame
 * @param {{fudi: string, ask: string}} [o.channels]  보내는 채널 이름(main.cjs가 정함 — ipc-parity 시험이 main.cjs에서 읽음)
 */
function setupPd({ ipcMain, window, assertTrustedFrame, port, channels = { fudi: 'cw:pd-fudi', ask: 'cw:pd-ask' } }) {
  const send = (channel, x) => { const w = window(); if (w && !w.isDestroyed()) { w.webContents.send(channel, x); return true; } return false; };
  const bridge = createPdBridge({ deliver: (batch) => { send(channels.fudi, batch); }, ...(port ? { port } : {}) });
  let seq = 0; const waiting = new Map();
  ipcMain.handle('cw:pd-answer', (event, a) => {
    assertTrustedFrame(event);
    if (!a || typeof a !== 'object' || !Number.isInteger(a.id)) throw new TypeError('pd answer: { id, … } for a question we asked');
    // 시간이 지나 이미 포기한 질문(또는 묻지 않은 번호)의 답은 버림 — 늦은 답 하나로 화면 쪽에 오류가 나지 않게
    if (!waiting.has(a.id)) return { status: 'ignored' };
    const w = waiting.get(a.id); waiting.delete(a.id); clearTimeout(w.t); w.res(a);
    return { status: 'ok' };
  });
  /** 화면에 묻기(답이 없으면 ASK_MS 뒤 실패) */
  function ask(q) {
    if (!q || !OPS.has(q.op)) return Promise.reject(new TypeError(`pd ask op: ${q && q.op}`));
    const id = ++seq;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { waiting.delete(id); rej(new Error('화면이 Pd 질문에 답하지 않았어요')); }, ASK_MS);
      waiting.set(id, { res, t });
      if (!send(channels.ask, { id, ...q })) { clearTimeout(t); waiting.delete(id); rej(new Error('화면이 없어요')); }
    });
  }
  return { bridge, ask };
}

module.exports = { setupPd };
