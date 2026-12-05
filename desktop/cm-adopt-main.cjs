'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-06 — 사람 채택 자리(IPC). main.cjs는 크기 상한이라 여기(app-work-main.cjs의 setupAppWork가 같이 엶 — main.cjs 무변경).
 *  - 'cw:cm-run'(데스크톱 → 화면): Code Mode run·실험이 미리 보기(또는 되돌림·멈춤)에 이르면 그 요약(cm-create runView / 실험 job)을 기존 AI 카드로.
 *  - 'cw:cm-adopt'(화면 → 데스크톱): 사람이 카드에서 누른 것 — commit(parts 고름 = 부분 채택) · rollback · reproduce(실험 후보 다시 돌려 미리 보기) ·
 *    procedure-save(성공 run → 절차 후보 + 검증) · procedure-register(검증된 것만 등록). **AI 도구로는 닿지 않음**(채택·등록은 사람만 — 화면 신뢰 프레임만 받음).
 * host는 플래그가 켜졌을 때 cm-write-facade의 고리가 넣는다(꺼져 있으면 모든 요청 거절 — 기본 꺼짐 그대로).
 */
const ACTIONS = new Set(['commit', 'rollback', 'reproduce', 'procedure-save', 'procedure-register', 'undo-ext']);
const PARTS = new Set(['blender', 'app', 'pd', 'max', 'td']); // CMO-CAPS: Max·TD 부분 채택
const id80 = (v) => (typeof v === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(v) ? v : null);

function setupCmAdopt({ ipcMain, window, assertTrustedFrame, channels = { push: 'cw:cm-run', act: 'cw:cm-adopt' } }) {
  let host = null;
  const send = (x) => { const w = window(); if (w && !w.isDestroyed()) { w.webContents.send(channels.push, x); return true; } return false; };
  async function act(a) {
    if (!a || typeof a !== 'object' || !ACTIONS.has(a.action)) return { status: 'rejected', error: { code: 'schema', detail: `action: ${[...ACTIONS].join('|')}` } };
    if (!host) return { status: 'rejected', error: { code: 'off', detail: 'Code Mode 쓰기가 꺼져 있어요(CW_CODE_MODE=hybrid-preview + CW_CODE_MODE_WRITE=1일 때만)' } };
    const runId = id80(a.runId);
    if (a.action === 'commit') {
      if (!runId) return { status: 'rejected', error: { code: 'schema', detail: 'runId' } };
      const parts = Array.isArray(a.parts) ? [...new Set(a.parts.filter((p) => PARTS.has(p)))] : undefined;
      const r = await host.commit(runId, { ...(parts ? { parts } : {}), ...(typeof a.label === 'string' ? { label: a.label.slice(0, 120) } : {}) });
      send({ kind: 'run', run: host.view(runId), result: r });
      return r;
    }
    if (a.action === 'undo-ext') { // CMO-CAPS: 화면 Ctrl+Z의 cm-ext 걸음 — runId만(그 run이 채택한 Max·TD만 지움 · 화면은 이름을 못 보냄)
      if (!runId) return { status: 'rejected', error: { code: 'schema', detail: 'runId' } };
      if (!host.undoExt) return { status: 'rejected', error: { code: 'off', detail: 'Max·TD 되돌리기 길이 없어요' } };
      return host.undoExt(runId);
    }
    if (a.action === 'rollback') {
      if (!runId) return { status: 'rejected', error: { code: 'schema', detail: 'runId' } };
      const r = await host.rollback(runId); send({ kind: 'run', run: host.view(runId), result: r }); return r;
    }
    if (a.action === 'reproduce') {
      const job = id80(a.jobId), cand = id80(a.candidateId);
      if (!job || !cand) return { status: 'rejected', error: { code: 'schema', detail: 'jobId·candidateId' } };
      const c = await host.reproduce(job, cand);
      if (c && c.runId) send({ kind: 'run', run: host.view(c.runId), candidate: { id: c.id, parents: c.parents, fidelity: c.fidelity, status: c.status } });
      return c && c.view ? { ...c, view: undefined } : c;
    }
    if (a.action === 'procedure-save') { if (!runId) return { status: 'rejected', error: { code: 'schema', detail: 'runId' } }; return host.saveProcedure(runId, { name: typeof a.name === 'string' ? a.name : undefined }); }
    const pid = id80(a.procedureId); if (!pid) return { status: 'rejected', error: { code: 'schema', detail: 'procedureId' } };
    return host.registerProcedure(pid);
  }
  ipcMain.handle(channels.act, (event, a) => { assertTrustedFrame(event); return act(a); }); // 동기 거절(믿지 못할 화면은 act 전에 throw — shell.test)
  return { host: (h) => { host = h; }, notify: send, act };
}

module.exports = { setupCmAdopt, ACTIONS };
