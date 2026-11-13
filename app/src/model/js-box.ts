/**
 * JS-BOX-01(ADR-02 ③ · 사용자 승인 2026-11-13 "새 패키지(자유 JS 상자)"): 자유 자바스크립트 노드의 약속 값(순수 — 모델·상자·화면이 같은 숫자를 씀).
 * 상자는 QuickJS(WebAssembly 안의 따로 된 JS 엔진)이고 앱의 자바스크립트로 돌리지 않는다(eval·new Function 없음).
 * 소리 샘플마다가 아니라 조절값(한 바퀴에 한 번)용. 글 전체를 한 번 돌린 뒤 그 글이 만든 `step(x, t, dt)`를 바퀴마다 부른다.
 */
export const JS_BOX = { maxSource: 8000, maxNodes: 8, memory: 8 << 20, stack: 256 << 10, loadMs: 100, stepMs: 20, limit: 1e6 } as const
export const JS_BOX_START = `// x = 들어온 값 · t = 초 · dt = 한 바퀴. 숫자 하나를 돌려주세요.
let y = 0
function step(x, t, dt) {
  y += (x - y) * 0.1
  return y
}
`
/** 같은 글인지 가리는 짧은 지문(사람이 "이 글을 봤다"고 한 것을 글에 묶음 — 글이 한 글자라도 바뀌면 다시 물음) */
export function jsSourceKey(source: string): string { let h = 0x811c9dc5; for (let i = 0; i < source.length; i++) { h ^= source.charCodeAt(i); h = Math.imul(h, 0x01000193) } return `${source.length}:${(h >>> 0).toString(16)}` }
