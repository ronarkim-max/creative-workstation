/**
 * PD-MCP-PORT-01 6D 예제: 종류마다 작은 바닐라 Pd 패치(앱 FUDI 꼴) + 의도 명세 + 일부러 틀린 패치(실패로 잡혀야 함).
 * 줄 앞 번호 주석은 없음 — 상자 번호 = 만든 순서(0부터). 시작 신호가 필요한 것은 [r trig] + 명세 before '__send trig bang;'
 * (FUDI로 동적으로 지은 상자에는 loadbang이 오지 않음 — Pd 동작).
 */
import type { IntentSpec } from './checks.ts'

export interface Example { name: string; intent: string; patch: string; spec: IntentSpec; wrong: { why: string; patch: string; spec?: IntentSpec } }
const L = (...s: string[]) => s.map((x) => `${x};`).join('\n') + '\n'
const out = (from: number, dac: number) => [`connect ${from} 0 ${dac} 0`, `connect ${from} 0 ${dac} 1`]

const sine = (o: string) => L(`obj 10 10 ${o}`, 'obj 10 40 *~ 0.2', 'obj 10 70 dac~', 'connect 0 0 1 0', ...out(1, 2))
const lop = (f: string) => L('obj 10 10 noise~', `obj 10 40 ${f}`, 'obj 10 70 *~ 0.5', 'obj 10 100 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', ...out(2, 3))
const fm = (dev: number) => L('obj 10 10 osc~ 200', `obj 10 40 *~ ${dev}`, 'obj 10 70 +~ 1000', 'obj 10 100 osc~', 'obj 10 130 *~ 0.2', 'obj 10 160 dac~',
  'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 4 0', ...out(4, 5))
const RING = L('obj 10 10 osc~ 500', 'obj 90 10 osc~ 120', 'obj 10 40 *~', 'obj 10 70 *~ 0.3', 'obj 10 100 dac~', 'connect 0 0 2 0', 'connect 1 0 2 1', 'connect 2 0 3 0', ...out(3, 4))
const AM = L('obj 10 10 osc~ 500', 'obj 90 10 osc~ 120', 'obj 90 40 *~ 0.5', 'obj 90 70 +~ 1', 'obj 10 100 *~', 'obj 10 130 *~ 0.3', 'obj 10 160 dac~',
  'connect 0 0 4 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 4 1', 'connect 4 0 5 0', ...out(5, 6))
const delay = (ms: number) => L('obj 10 10 noise~', 'obj 10 40 delwrite~ d1 1000', `obj 10 70 delread~ d1 ${ms}`, 'obj 10 100 *~ 0.5', 'obj 10 130 dac~', 'connect 0 0 1 0', 'connect 2 0 3 0', ...out(3, 4))
/** 낟알 하나(10ms 잡음 터짐) → 100ms 지연 고리(이득 g) */
const feedback = (g: number) => L('obj 10 10 r trig', 'msg 10 40 1 \\, 0 0 10', 'obj 10 70 vline~', 'obj 90 70 noise~', 'obj 10 100 *~', 'obj 10 130 +~', 'obj 10 160 delwrite~ fb 1000',
  'obj 120 130 delread~ fb 100', `obj 120 160 *~ ${g}`, 'obj 10 190 *~ 0.3', 'obj 10 220 dac~',
  'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 4 1', 'connect 3 0 4 0', 'connect 4 0 5 0', 'connect 5 0 6 0', 'connect 7 0 8 0', 'connect 8 0 5 1', 'connect 5 0 9 0', ...out(9, 10))
const env = (a: number, r: number) => L('obj 10 10 r trig', `msg 10 40 1 ${a} \\, 0 ${r} 300`, 'obj 10 70 vline~', 'obj 90 70 osc~ 300', 'obj 10 100 *~', 'obj 10 130 *~ 0.5', 'obj 10 160 dac~',
  'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 4 1', 'connect 3 0 4 0', 'connect 4 0 5 0', ...out(5, 6))
/** 낟알 구름: phasor~ 밀도 → Hann 창(0.5−0.5·cos) × osc~ 800 */
const grains = (rate: number) => L(`obj 10 10 phasor~ ${rate}`, 'obj 10 40 cos~', 'obj 10 70 *~ -0.5', 'obj 10 100 +~ 0.5', 'obj 90 100 osc~ 800', 'obj 10 130 *~', 'obj 10 160 *~ 0.5', 'obj 10 190 dac~',
  'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 5 0', 'connect 4 0 5 1', 'connect 5 0 6 0', ...out(6, 7))

export const EXAMPLES: Example[] = [
  { name: 'sine', intent: '440Hz 사인', patch: sine('osc~ 440'), spec: { seconds: 1, checks: [{ kind: 'sine', hz: 440 }, { kind: 'healthy' }] },
    wrong: { why: '[phasor~ 440] — 440Hz지만 톱니(배음)', patch: sine('phasor~ 440') } },
  { name: 'lowpass', intent: '1kHz 저역 통과 −3dB 근처', patch: lop('lop~ 1000'), spec: { seconds: 2, probes: [{ id: 'in', path: '0' }], checks: [{ kind: 'filter', type: 'lowpass', cutoffHz: 1000, input: 'in', output: 'out0', tolPct: 25 }, { kind: 'healthy' }] },
    wrong: { why: '[hip~ 1000] — 고역 통과', patch: lop('hip~ 1000') } },
  { name: 'fm', intent: 'FM 측대역 fc±n·fm (fc 1000, fm 200, β=1)', patch: fm(200), spec: { seconds: 1, checks: [{ kind: 'fm', fc: 1000, fm: 200, n: 2, minDb: -30 }, { kind: 'healthy' }] },
    wrong: { why: '변조 깊이 0 — 측대역 없음', patch: fm(0) } },
  { name: 'ring', intent: '링 변조 500×120 → 620·380, 반송파 없음', patch: RING, spec: { seconds: 1, checks: [{ kind: 'am', f1: 500, f2: 120, ring: true }, { kind: 'healthy' }] },
    wrong: { why: 'AM 패치(반송파 남음)를 링으로 검사', patch: AM } },
  { name: 'am', intent: 'AM 500 (120Hz, 깊이 0.5) → 합·차 + 반송파', patch: AM, spec: { seconds: 1, checks: [{ kind: 'am', f1: 500, f2: 120, ring: false }, { kind: 'healthy' }] },
    wrong: { why: '링 패치(반송파 억압)를 AM으로 검사', patch: RING } },
  { name: 'delay', intent: '지연 250ms', patch: delay(250), spec: { seconds: 2, probes: [{ id: 'in', path: '0' }], checks: [{ kind: 'delay', ms: 250, input: 'in', output: 'out0', tolMs: 1 }, { kind: 'healthy' }] },
    wrong: { why: '[delread~ d1 100]', patch: delay(100) } },
  { name: 'feedback', intent: '피드백 감쇠(100ms 고리, 이득 0.5 → T60≈1s)', patch: feedback(0.5), spec: { seconds: 3, before: '__send trig bang;', checks: [{ kind: 'decay', minT60: 0.7, maxT60: 1.4 }, { kind: 'healthy' }] },
    wrong: { why: '고리 이득 1.1 — 줄지 않고 커짐', patch: feedback(1.1) } },
  { name: 'envelope', intent: '엔벨로프 어택 50ms · 릴리스 200ms', patch: env(50, 200), spec: { seconds: 1, before: '__send trig bang;', checks: [{ kind: 'envelope', attackMs: 50, releaseMs: 200, tolPct: 25, winSec: 0.004 }, { kind: 'healthy' }] },
    wrong: { why: '어택 5ms', patch: env(5, 200) } },
  { name: 'granular', intent: '그래뉼러 밀도 초당 20낟알', patch: grains(20), spec: { seconds: 2, checks: [{ kind: 'density', grainsPerSec: 20, tolPct: 15 }, { kind: 'healthy' }] },
    wrong: { why: '[phasor~ 5] — 초당 5낟알', patch: grains(5) } },
]

/** 일부러 고장 낸 패치(introspection 점검용) */
export const BROKEN = {
  /** lop~ 입력이 끊김 */ unconnected: L('obj 10 10 noise~', 'obj 10 40 lop~ 1000', 'obj 10 70 dac~', 'connect 1 0 2 0'),
  /** 지연 없는 신호 피드백: osc~ → +~ → *~ 0.5 → +~ 오른쪽 */ loop: L('obj 10 10 osc~ 220', 'obj 10 40 +~', 'obj 10 70 *~ 0.5', 'obj 10 100 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 1 1', 'connect 2 0 3 0'),
  /** 없는 객체 이름(Max groove~ — cyclone에도 없음. cycle~는 PD-LIBS-01 뒤 cyclone으로 만들어짐) */ failed: L('obj 10 10 osc~ 220', 'obj 10 40 groove~ 440', 'obj 10 70 dac~', 'connect 0 0 2 0', 'connect 1 0 2 1'),
}
