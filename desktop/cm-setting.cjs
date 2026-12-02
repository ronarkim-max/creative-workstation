'use strict';
/**
 * CM-08 사용자 답(2026-11-26 13:3x "재벤치 뒤 결정 (권장)" — "그동안 설정 칸에 켜기 한 줄만 더한다(기본 끔)"):
 * 화면 설정(명령 검색 '설정' 묶음 '코드 모드(하이브리드) 켜기' — app/src/app/code-mode-setting.ts)이 보내는 켬/끔을 데스크톱이 기억.
 *  - 켜면 = 하이브리드(H): 직접 MCP 도구 + Code Mode 도구(cm_*) 함께 · Code Mode 쓰기(후보 → 사람 채택)까지. 끄면 예전 그대로.
 *  - 환경변수(CW_CODE_MODE=hybrid-preview · CW_CODE_MODE_WRITE=1)는 그대로 — 둘 중 하나라도 켜면 켜짐(설정이 환경변수를 끄지 않음).
 *  - 기억은 화면 쪽(이 컴퓨터 localStorage) — 여기는 메모리만(앱을 켤 때 화면이 다시 보냄). 디스크에 안 씀.
 *  - 읽는 때: AI 부름(prepare) **시작 때 한 번**(cm-write-facade freeze → ai-mcp run.cmMode) — 그 부름 끝까지 고정(도는 중 바꿔도 그 부름의 도구 목록·권한·후보 정리 길은 그대로) · 다음 AI 부름부터 새 값.
 */
// CM-08 12-02 사용자 답 '과제별 라우터 (권장)' — 라우터(새 기능 · GPT 설계 대기) 전까지 **임시 기본 켬**(H). 화면이 기억한 끔을 보내면 끔.
// D5(FC-10 · 12-02 승인 과제별 라우터): 켬/끔 → 길 고르기 Auto(기본) / Direct / Code Mode. 옛 화면의 {on:false} = Direct · {on:true} = Auto.
//  next = AI 카드 '다음 부름은 다른 길로' 한 번(그 부름이 가져가면 사라짐) — 라우터 desktop/cm-task-route.cjs가 읽음.
const MODES = ['auto', 'direct', 'code-mode'];
const state = { on: true, mode: 'auto', next: null, at: 0 };
const nextCm = () => !!(state.next && state.next.mode === 'code-mode');

const hybridOn = (env = process.env) => env.CW_CODE_MODE === 'hybrid-preview' || state.on || nextCm();
const writeOn = (env = process.env) => (env.CW_CODE_MODE === 'hybrid-preview' && env.CW_CODE_MODE_WRITE === '1') || state.on || nextCm();
/** 라우터가 부름마다 한 번 가져감: { mode, once } — once가 있으면 그 한 번은 그 길 */
const routeSetting = {
  peek: () => ({ mode: state.next ? state.next.mode : state.mode, once: state.next ? { ...state.next } : null }),
  take() { const v = routeSetting.peek(); state.next = null; return v; },
};

/** createAiMcp 인자(시험은 참/거짓을 줌 · 없으면 null = 환경변수 + 설정) → 지금 값 함수 둘 */
function flags(codeMode = null, codeModeWrite = null) {
  const v = (x, d) => (x === null || x === undefined ? d() : typeof x === 'function' ? !!x() : !!x);
  const cm = () => v(codeMode, hybridOn);
  return { cm, write: () => cm() && v(codeModeWrite, () => (codeMode === null || codeMode === undefined ? writeOn() : process.env.CW_CODE_MODE_WRITE === '1' || state.on)) };
}

/** IPC 'cw:code-mode-set' {on, mode?, next?} → 지금 상태(화면이 줄 글에 씀) — 읽기 전용 채널은 따로 열지 않음(쓰이지 않는 공격 면 · ipc-parity) */
function setupCodeModeSetting({ ipcMain, assertTrustedFrame }) {
  const view = () => module.exports.view();
  ipcMain.handle('cw:code-mode-set', (event, a) => {
    assertTrustedFrame(event);
    if (!a || typeof a !== 'object' || typeof a.on !== 'boolean') throw new TypeError('code-mode-set: { on: boolean }');
    if (a.mode !== undefined && !MODES.includes(a.mode)) throw new TypeError(`code-mode-set: mode는 ${MODES.join('·')}`);
    if (a.next !== undefined && a.next !== null && (typeof a.next !== 'object' || !['direct', 'code-mode'].includes(a.next.mode))) throw new TypeError('code-mode-set: next = { mode: direct|code-mode, from? }');
    const mode = a.mode || (a.on ? (state.mode === 'direct' ? 'auto' : state.mode) : 'direct');
    state.mode = mode; state.on = mode !== 'direct'; state.at = Date.now();
    if (a.next !== undefined) state.next = a.next ? { mode: a.next.mode, from: typeof a.next.from === 'string' ? a.next.from.slice(0, 80) : null, fromRoute: typeof a.next.fromRoute === 'string' ? a.next.fromRoute.slice(0, 20) : null } : null;
    return view();
  });
}

module.exports = { state, MODES, routeSetting, hybridOn, writeOn, flags, setupCodeModeSetting, view: () => ({ on: state.on, mode: state.mode, next: state.next ? state.next.mode : null, env: process.env.CW_CODE_MODE === 'hybrid-preview' ? (process.env.CW_CODE_MODE_WRITE === '1' ? 'hybrid-write' : 'hybrid-read') : 'off', effective: { hybrid: hybridOn(), write: writeOn() } }) };
