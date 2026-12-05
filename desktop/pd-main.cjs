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
/** 변환기용 Python: CW_PYTHON → 배포본의 내장 Blender Python(resources/blender/<판>/python/bin/python(.exe) — Blender가 함께 싣는 표준 Python) → 개발 중 python3 */
function portPython({ env = process.env, resources = process.resourcesPath || '', platform = process.platform, exists = require('node:fs').existsSync } = {}) {
  if (env.CW_PYTHON) return env.CW_PYTHON;
  const fs = require('node:fs'), path = require('node:path'), dir = resources ? path.join(resources, 'blender') : '';
  try { for (const v of dir && exists(dir) ? fs.readdirSync(dir) : []) { const py = path.join(dir, v, 'python', 'bin', platform === 'win32' ? 'python.exe' : 'python3'); if (exists(py)) return py; } } catch { /* 없음 */ }
  return platform === 'win32' ? null : 'python3';
}

function setupPd({ ipcMain, window, assertTrustedFrame, port, channels = { fudi: 'cw:pd-fudi', ask: 'cw:pd-ask' } }) {
  const send = (channel, x) => { const w = window(); if (w && !w.isDestroyed()) { w.webContents.send(channel, x); return true; } return false; };
  const bridge = createPdBridge({ deliver: (batch) => { send(channels.fudi, batch); }, ...(port ? { port } : {}) });
  let seq = 0; const waiting = new Map();
  // AIX-1(사용자 일괄 승인 → 권장안 코드로): Pd 구조 칸의 'Max 패치에서 옮기기' — 변환기(파이썬, 따로 프로세스 · 원본 글은 읽기만)로 FUDI 글 + 의미 계약. 앱 안 Pd에는 넣지 않음(사람이 글 칸에서 '패치 고치기')
  ipcMain.handle('cw:pd-port-maxpat', (event, a) => {
    assertTrustedFrame(event);
    if (!a || typeof a.maxpat !== 'string' || !a.maxpat.length || a.maxpat.length > 4_000_000) throw new TypeError('pd port: { maxpat: .maxpat 글(4 MB까지) }');
    const python = portPython();
    if (!python) return { ok: false, why: '변환기를 돌릴 Python을 찾지 못했어요(배포본의 내장 Blender Python 또는 CW_PYTHON)' };
    let r;
    try { r = require('./pd-mcp-server.cjs').portMaxpat(a.maxpat, { fudi: true, python }); } catch (e) { return { ok: false, why: `변환기를 돌리지 못했어요: ${String(e.message || e).slice(0, 200)}` }; }
    if (!r.ok) return { ok: false, why: r.why };
    // 11-26 항목 1: 화면에 보이는 의미 계약·못 옮긴 상자·규칙 = 글 칸에 넣을 FUDI를 만든 그 변환의 것(전에는 .pd 변환 보고 — 하위 패치가 빠져도 '의미 보존'). modes = 다른 모드(.pd/MCP 연산) 등급도 함께
    const fr = r.fudiReport;
    return { ok: true, fudi: r.fudi, semantic: r.fudiSemantic, unconverted: fr.unconverted.slice(0, 60), droppedCords: fr.dropped_cords.length, rules: (fr.semantic.rules ?? []).map((x) => ({ id: x.id, level: x.level, conditions: x.conditions })), modes: r.modes };
  });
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

module.exports = { portPython, setupPd };
