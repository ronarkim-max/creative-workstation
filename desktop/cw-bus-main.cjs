'use strict';
// CW-BUS-01 데스크톱 연결(main.cjs 크기 상한 때문에 따로): 버스 하나(앱 전체) · Blender = 앱 안 사이드카 'bus' 요청 · Pd = 화면(앱 안 Pd)으로 묶음 보냄 ·
// 화면 → 버스(Pd [s cw_out_…]) · 켜기: AI가 프로그램을 지을 때(part-verify) 또는 작품이 버스를 쓸 때(화면이 cw:bus-start).
const { createBus } = require('./cw-bus.cjs');
let bus = null;
let nextId = 900000000;
function wire({ ipcMain, assertTrustedFrame, win, car }) {
  bus = createBus({
    blender: async (set) => {
      const c = car();
      const st = c ? c.status() : null;
      if (!st || st.state !== 'ready') return { ok: false, error: 'Blender 안 켜짐' }; // 버스가 Blender를 켜지 않음
      if (st.pending > 0 && !Object.keys(set).length) return { ok: true, out: {} }; // 다른 일(AI 짓기·재생) 중이면 읽기만 하는 바퀴는 건너뜀
      nextId = nextId >= 2000000000 ? 900000000 : nextId + 1;
      return c.request({ id: nextId, gen: { work: 'cw-bus', seq: 0 }, type: 'bus', set });
    },
    toScreen: (batch) => { const w = win(); if (w && !w.isDestroyed()) w.webContents.send('cw:bus', batch); },
  });
  ipcMain.handle('cw:bus-start', (event) => { assertTrustedFrame(event); return bus.start(); });
  ipcMain.handle('cw:bus-put', (event, batch) => { assertTrustedFrame(event); bus.start(); return { took: bus.put(batch, 'pd') }; });
  ipcMain.handle('cw:bus-status', (event) => { assertTrustedFrame(event); return { ...bus.status(), values: bus.snapshot() }; });
  return bus;
}
/** AI가 프로그램을 지을 때 켬(없으면 아무것도 안 함 — 시험·연결 안 된 실행) */
const startBus = () => (bus ? bus.start() : null);
module.exports = { wire, startBus, getBus: () => bus };
