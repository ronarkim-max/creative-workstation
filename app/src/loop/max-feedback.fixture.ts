/**
 * MAX-FEEDBACK-01 시험·측정용 **새로 만든** .maxpat 글(되먹임 고리가 든 작은 패치)과 미리 적은 정답.
 * 정답(점화식·지연·거절 여부)은 개발 에이전트가 Max 물체 설명에 따라 적었다 — 실제 Max에서 돌려 확인한 것이 아니다. 제품 코드가 아님. 사용자 파일 없음.
 */
type B = [id: string, text: string, ins?: number, outs?: number]
type L = [from: string, fo: number, to: string, ti: number]
function pat(boxes: B[], lines: L[]): string {
  return JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [60, 60, 640, 420],
    boxes: boxes.map(([id, text, ins = 2, outs = 1], i) => ({ box: { id, maxclass: 'newobj', numinlets: ins, numoutlets: outs, outlettype: Array.from({ length: outs }, () => (text.includes('~') ? 'signal' : '')), patching_rect: [40 + (i % 3) * 180, 40 + Math.floor(i / 3) * 60, 120, 22], text } })),
    lines: lines.map(([a, ao, b, bi]) => ({ patchline: { source: [a, ao], destination: [b, bi] } })) } }, null, '\t')
}
/** 빗 필터 꼴: 바깥 신호 → [+~] → [tapin~] → [tapout~ ms] → [*~ g] → [+~] 오른쪽 입구 (+ 고리 밖으로 dac~) */
const comb = (ms: number, g: number, extra: B[] = [], between: L[] | null = null) => pat(
  [['src', 'cycle~ 2', 2, 1], ['sum', '+~', 2, 1], ['tin', 'tapin~ 2000', 1, 1], ['tout', `tapout~ ${ms}`, 1, 1], ['g', `*~ ${g}`, 2, 1], ['out', 'dac~', 2, 0], ...extra],
  [['src', 0, 'sum', 0], ['sum', 0, 'tin', 0], ['tin', 0, 'tout', 0], ...(between ?? [['tout', 0, 'g', 0], ['g', 0, 'sum', 1]] as L[]), ['sum', 0, 'out', 0]])

export interface FbCase { name: string; text: string; /** 옮길 수 있나 */ ok: boolean; /** 30장/초에서 걸음 수 */ steps?: number; /** 정답 점화식을 직접 적은 함수(v = D걸음 전 y, x = 지금 입력) */ step?: (v: number, x: number) => number; init?: number; hasInput?: boolean; /** 거절 이유에 들어 있어야 할 낱말 */ why?: string }
export function feedbackCases(): FbCase[] {
  return [
    { name: 'comb-100ms-0.9', text: comb(100, 0.9), ok: true, steps: 3, step: (v, x) => x + 0.9 * v, hasInput: true },
    { name: 'comb-33ms-0.5', text: comb(33.3, 0.5), ok: true, steps: 1, step: (v, x) => x + 0.5 * v, hasInput: true },
    { name: 'comb-400ms-neg0.7', text: comb(400, -0.7), ok: true, steps: 12, step: (v, x) => x + -0.7 * v, hasInput: true },
    // 가두기가 낀 고리: tapout~ → *~ 1.6 → clip~ −1 1 → +~
    { name: 'comb-clip-200ms', text: comb(200, 1.6, [['lim', 'clip~ -1 1', 3, 1]], [['tout', 0, 'g', 0], ['g', 0, 'lim', 0], ['lim', 0, 'sum', 1]]), ok: true, steps: 6, step: (v, x) => x + Math.min(1, Math.max(-1, 1.6 * v)), hasInput: true },
    // 빼기 꼴: 되먹임이 [-~]의 오른쪽 입구 → y = x − g·y[n−D]
    { name: 'comb-minus-66ms', text: pat([['src', 'cycle~ 2', 2, 1], ['sub', '-~', 2, 1], ['tin', 'tapin~ 500', 1, 1], ['tout', 'tapout~ 66.7', 1, 1], ['g', '*~ 0.8', 2, 1], ['out', 'dac~', 2, 0]],
      [['src', 0, 'sub', 0], ['sub', 0, 'tin', 0], ['tin', 0, 'tout', 0], ['tout', 0, 'g', 0], ['g', 0, 'sub', 1], ['sub', 0, 'out', 0]]), ok: true, steps: 2, step: (v, x) => x - 0.8 * v, hasInput: true },
    // 곱한 뒤가 아니라 합친 뒤에 곱함: tapout~ → +~(바깥과 합침) → *~ 0.6 → tapin~  → y = 0.6·(x + y[n−D])
    { name: 'gain-after-sum-166ms', text: pat([['src', 'cycle~ 2', 2, 1], ['sum', '+~', 2, 1], ['g', '*~ 0.6', 2, 1], ['tin', 'tapin~ 1000', 1, 1], ['tout', 'tapout~ 166.7', 1, 1], ['out', 'dac~', 2, 0]],
      [['src', 0, 'sum', 0], ['tout', 0, 'sum', 1], ['sum', 0, 'g', 0], ['g', 0, 'tin', 0], ['tin', 0, 'tout', 0], ['g', 0, 'out', 0]]), ok: true, steps: 5, step: (v, x) => 0.6 * (x + v), hasInput: true },
    // 제어: 셈 — [metro] → [i] → [+ 1] → [i]의 오른쪽 입구
    { name: 'counter-int', text: pat([['clk', 'metro 100', 2, 1], ['mem', 'i', 2, 1], ['inc', '+ 1', 2, 1], ['show', 'print n', 1, 0]], [['clk', 0, 'mem', 0], ['mem', 0, 'inc', 0], ['inc', 0, 'mem', 1], ['inc', 0, 'show', 0]]), ok: true, steps: 1, step: (v) => v + 1, init: 0, hasInput: false },
    // 제어: 줄어듦 — [f 1.] ↔ [* 0.85]
    { name: 'decay-float', text: pat([['clk', 'metro 50', 2, 1], ['mem', 'f 1.', 2, 1], ['dec', '* 0.85', 2, 1], ['show', 'print v', 1, 0]], [['clk', 0, 'mem', 0], ['mem', 0, 'dec', 0], ['dec', 0, 'mem', 1], ['dec', 0, 'show', 0]]), ok: true, steps: 1, step: (v) => v * 0.85, init: 1, hasInput: false },
    // 제어: 5에서 시작해 3씩 — [i 5] ↔ [+ 3]
    { name: 'counter-from-5', text: pat([['clk', 'metro 100', 2, 1], ['mem', 'i 5', 2, 1], ['inc', '+ 3', 2, 1]], [['clk', 0, 'mem', 0], ['mem', 0, 'inc', 0], ['inc', 0, 'mem', 1]]), ok: true, steps: 1, step: (v) => v + 3, init: 5, hasInput: false },
    // ── 옮길 수 없는 것(이유를 말해야 함) ──
    { name: 'no-delay-signal', text: pat([['src', 'cycle~ 2', 2, 1], ['sum', '+~', 2, 1], ['g', '*~ 0.5', 2, 1]], [['src', 0, 'sum', 0], ['sum', 0, 'g', 0], ['g', 0, 'sum', 1]]), ok: false, why: '지연 없는 신호 고리' },
    { name: 'unknown-box-in-loop', text: comb(100, 0.5, [['lp', 'onepole~ 800', 2, 1]], [['tout', 0, 'lp', 0], ['lp', 0, 'g', 0], ['g', 0, 'sum', 1]]), ok: false, why: 'onepole~' },
    { name: 'gain-from-outside', text: comb(100, 0.5, [['knob', 'sig~ 0.3', 1, 1]], [['tout', 0, 'g', 0], ['knob', 0, 'g', 1], ['g', 0, 'sum', 1]]), ok: false, why: '바깥에서 바뀌는' },
    { name: 'two-taps', text: comb(100, 0.5).replace('tapout~ 100', 'tapout~ 100 250'), ok: false, why: '탭이 하나' },
    { name: 'int-float-mixed', text: pat([['clk', 'metro 100', 2, 1], ['mem', 'i 8', 2, 1], ['dec', '* 0.5', 2, 1]], [['clk', 0, 'mem', 0], ['mem', 0, 'dec', 0], ['dec', 0, 'mem', 1]]), ok: false, why: '정수와 실수가 섞여' },
    { name: 'send-receive-loop', text: pat([['src', 'cycle~ 2', 2, 1], ['sum', '+~', 2, 1], ['s', 'send~ fb', 1, 0], ['r', 'receive~ fb', 1, 1], ['g', '*~ 0.5', 2, 1]], [['src', 0, 'sum', 0], ['sum', 0, 's', 0], ['r', 0, 'g', 0], ['g', 0, 'sum', 1]]), ok: false, why: 'send~/receive~' },
  ]
}
