'use strict';
/**
 * LIVE-BUILD-01(사용자 2026-11-21 09:20 "둘 다 하는 걸로 하자"): AI(Claude Code)가 MCP 도구 app_read_work·app_apply_steps로
 * **앱 안 작품**을 짓는 동안 — 데스크톱은 작품을 갖지 않는다(작품의 정본은 화면의 문서 저장소). 그래서 도구 부름을
 * 'cw:app-work-ask'로 화면에 묻고 'cw:app-work-answer'로 답을 받는다(pd-main.cjs와 같은 꼴).
 * 화면은 계획과 같은 단계 말(add·connect·set·disconnect·code)을 같은 검사(planFromAI)로 보고, 통과한 한 번 = 실행 취소 한 칸으로 넣는다.
 * 화면이 지금 짓는 중이 아니면(첫 짓기·대화가 아닐 때) 'ready'에 아니라고 답해 도구가 붙지 않는다.
 */
const OPS = new Set(['ready', 'read', 'apply', 'recipe', 'music', 'cm-revision', 'cm-read', 'cm-preview', 'cm-commit']); // cm-* = CM-03 Code Mode 쓰기(cm-run-tx.cjs ↔ 화면 cm-work.ts) // recipe = SPEED-SLIM-01 시작 조각 · music = ARRANGE-2 시퀀서 짓기(ai-mcp-app.cjs)
const { readArgs, readProblem } = require('./ai-mcp-app.cjs'); // FX-03 범위 읽기(focus·hops)
/**
 * CM-FWD-01(PC 12-04: Code Mode의 app.music.apply가 늘 "후보가 비었어요" — 여기 cm- 질문 거르개가 steps만 넘기고
 * 시퀀서(music)·앱 안 Pd 후보(pd)·채택 때 Max/TD 실행 취소 기록(ext)·Blender 체크포인트(pin)를 버렸음): 화면(cm-work.ts CmAsk)이 받는 칸을 같은 한도로 넘김.
 * 모양이 틀린 칸은 넘기지 않음(화면이 다시 검사 — 권한 근거 아님).
 */
const strList = (a, n) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, n).map((x) => x.slice(0, 200)) : []);
function cmCands(q) {
  const o = {};
  if (Array.isArray(q.music) && q.music.length) o.music = q.music.slice(0, 256);
  if (q.pd && typeof q.pd === 'object' && typeof q.pd.patch === 'string' && typeof q.pd.expect === 'string') o.pd = { patch: q.pd.patch, expect: q.pd.expect, track: typeof q.pd.track === 'string' ? q.pd.track : null };
  if (q.ext && typeof q.ext === 'object' && typeof q.ext.runId === 'string') o.ext = { runId: q.ext.runId.slice(0, 80), max: strList(q.ext.max, 500), td: strList(q.ext.td, 500) };
  return o;
}
const ASK_MS = Object.freeze({ ready: 5000, read: 15000, apply: 30000, recipe: 30000, music: 30000, 'cm-revision': 5000, 'cm-read': 15000, 'cm-preview': 15000, 'cm-commit': 60000 });

function setupAppWork({ ipcMain, window, assertTrustedFrame, channel = 'cw:app-work-ask' }) {
  const send = (x) => { const w = window(); if (w && !w.isDestroyed()) { w.webContents.send(channel, x); return true; } return false; };
  let seq = 0; const waiting = new Map();
  ipcMain.handle('cw:app-work-answer', (event, a) => {
    assertTrustedFrame(event);
    if (!a || typeof a !== 'object' || !Number.isInteger(a.id)) throw new TypeError('app-work answer: { id, … } for a question we asked');
    if (!waiting.has(a.id)) return { status: 'ignored' }; // 늦은 답(이미 포기한 질문)은 버림
    const w = waiting.get(a.id); waiting.delete(a.id); clearTimeout(w.t);
    w.res({ ok: a.ok === true, text: typeof a.text === 'string' ? a.text.slice(0, 200000) : '', ...(a.ok === true ? {} : { error: typeof a.error === 'string' ? a.error.slice(0, 4000) : '화면이 거절했어요' }) });
    return { status: 'ok' };
  });
  /** 화면에 묻기 — 답이 없으면 정해진 시간 뒤 실패 */
  function ask(q) {
    if (!q || !OPS.has(q.op)) return Promise.reject(new TypeError(`app-work op: ${q && q.op}`));
    if (q.op === 'apply' && (!Array.isArray(q.steps) || !q.steps.length || q.steps.length > 64)) return Promise.reject(new TypeError('steps: 1~64개 배열'));
    if (q.op === 'recipe' && typeof q.name !== 'string') return Promise.reject(new TypeError('recipe: name'));
    const rq = q.op === 'read' || q.op === 'cm-read' ? readProblem({ ...(q.focus !== undefined ? { focus: q.focus } : {}), ...(q.hops !== undefined ? { hops: q.hops } : {}) }) : null; // 검토 ④ — 질문의 다른 칸(steps·runId…)은 범위 인자가 아님
    if (rq) return Promise.reject(new TypeError(rq));
    if (q.op === 'music' && (!Array.isArray(q.ops) || !q.ops.length || q.ops.length > 64)) return Promise.reject(new TypeError('ops: 1~64개 배열'));
    const id = ++seq;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { waiting.delete(id); rej(new Error('화면이 작품 질문에 답하지 않았어요')); }, ASK_MS[q.op]);
      waiting.set(id, { res, t });
      const cm = q.op.startsWith('cm-') ? { ...(Array.isArray(q.steps) ? { steps: q.steps.slice(0, 64) } : {}), ...(typeof q.baseRevision === 'string' ? { baseRevision: q.baseRevision } : {}), ...(typeof q.label === 'string' ? { label: q.label.slice(0, 120) } : {}), ...(typeof q.runId === 'string' ? { runId: q.runId.slice(0, 80) } : {}), ...(q.blender && Number.isInteger(q.blender.entry) ? { blender: { entry: q.blender.entry, before: String(q.blender.before), after: String(q.blender.after), ...(Number.isInteger(q.blender.pin) ? { pin: q.blender.pin } : {}) } } : {}), ...cmCands(q) } : {};
      if (!send({ id, op: q.op, ...cm, ...(q.op === 'apply' ? { steps: q.steps } : {}), ...(q.op === 'recipe' ? { name: q.name, params: q.params || {} } : {}), ...(q.op === 'music' ? { ops: q.ops } : {}), ...(q.op === 'read' || q.op === 'cm-read' ? readArgs(q) : {}) })) { clearTimeout(t); waiting.delete(id); rej(new Error('화면이 없어요')); }
    });
  }
  require('./cm-setting.cjs').setupCodeModeSetting({ ipcMain, assertTrustedFrame }); // CM-08 설정 한 줄(main.cjs 무변경)
  return { ask, cm: require('./cm-adopt-main.cjs').setupCmAdopt({ ipcMain, window, assertTrustedFrame }) }; // CM-06: 사람 채택 자리(기존 AI 카드) — main.cjs 무변경
}

module.exports = { setupAppWork, ASK_MS };
