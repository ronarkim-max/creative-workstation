/**
 * RUST-PUSH-01 잇는 곳(push-rs.ts) 시험 — 등급: unit + **가짜 wasm 출구**(진짜 Memory, 안은 JS stepPushCpu). 진짜 Rust wasm 아님(BLOCKED).
 * Rust f32 계산의 비트 같음은 engine/rust-push(cargo test) + tools/perf/push-diff.ts(네이티브 차등·fast-check 300)가 본다.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { initPushState, pushConstants, stepPushCpu } from './push-field.ts'
import { PUSH_RS, PUSH_RS_MAX, pushRsStatus, setPushRsFactory, stepPushCpuSel, type PushRsFactory } from './push-rs.ts'

const calls: number[][] = []
const fake = (o: { abi?: number; initOk?: number; trap?: boolean } = {}): PushRsFactory => () => {
  const memory = new WebAssembly.Memory({ initial: Math.ceil((8 * 4 * PUSH_RS_MAX + 64) / 65536) })
  const P = 0, V = 16 * PUSH_RS_MAX, C = 32 * PUSH_RS_MAX
  let inside = 0
  return {
    memory, abi_version: () => o.abi ?? 1, init: () => o.initOk ?? 1, ptr_pos: () => P, ptr_vel: () => V, ptr_c: () => C, inside: () => inside,
    step(count, limit) {
      calls.push([count, limit]); if (o.trap) throw new Error('trap')
      const st = { count, seed: 0, pos: new Float32Array(memory.buffer, P, 4 * count), vel: new Float32Array(memory.buffer, V, 4 * count), tick: 0, inside: 0 }
      const ran = stepPushCpu(st, new Float32Array(memory.buffer, C, 8), limit); inside = st.inside; return ran
    },
  }
}
const same = (a: Float32Array, b: Float32Array) => a.length === b.length && new Uint32Array(a.buffer, a.byteOffset, a.length).every((v, i) => v === new Uint32Array(b.buffer, b.byteOffset, b.length)[i])
afterEach(() => { PUSH_RS.on = true; setPushRsFactory(null); calls.length = 0 })

describe('RUST-PUSH-01 스위치·잇기', () => {
  it('RUST-ON-01 기본 켬 · 저장소의 진짜 wasm(cw_push.wasm)으로 돌고 JS 판과 비트 같음(pos·vel·inside·tick·돌린 수) · 끄면 JS 판', () => {
    expect(PUSH_RS.on).toBe(true)
    const st = pushRsStatus(); expect(st.available).toBe(true); expect(st.why).toBe('')
    const s = { count: 0, seed: 0, cx: 0.1, cy: -0.2, cz: 0.05, radius: 0.55, strength: 5, damping: 1.4, bound: 1 }
    for (const on of [true, false]) {
      PUSH_RS.on = on
      const a = initPushState(3000, 4), b = initPushState(3000, 4)
      for (let i = 0; i < 90; i++) { const c = pushConstants({ ...s, cx: s.cx + Math.sin(i * 0.2) * 0.4 }, i % 11 === 5 ? 0 : 1 / 60), lim = i % 13 === 2 ? 2100.5 : 1e9; expect(stepPushCpuSel(a, c, lim)).toBe(stepPushCpu(b, c, lim)); expect(a.inside).toBe(b.inside); expect(a.tick).toBe(b.tick) }
      expect(same(a.pos, b.pos) && same(a.vel, b.vel)).toBe(true)
    }
    expect(pushRsStatus().available).toBe(true); expect(pushRsStatus().fallbacks).toBe(0)
  })
  it('켜고 출구가 있으면 그 길로: 같은 pos·vel·inside·tick·돌린 수 · dt 0이면 돌지 않음(JS와 같음) · limit 넘김(올림·NaN = 0)', () => {
    setPushRsFactory(fake()); PUSH_RS.on = true
    const s = { count: 0, seed: 0, cx: 0.2, cy: 0, cz: -0.1, radius: 0.6, strength: 6, damping: 1.2, bound: 1 }
    const a = initPushState(2000, 9), b = initPushState(2000, 9)
    for (let i = 0; i < 40; i++) { const c = pushConstants(s, i % 9 === 4 ? 0 : 1 / 60), lim = i % 7 === 3 ? 1500.5 : 1e9; expect(stepPushCpuSel(a, c, lim)).toBe(stepPushCpu(b, c, lim)); expect(a.inside).toBe(b.inside); expect(a.tick).toBe(b.tick) }
    expect(same(a.pos, b.pos) && same(a.vel, b.vel)).toBe(true)
    expect(calls.length).toBe(40 - 4) // dt 0인 네 번(i = 4·13·22·31)은 부르지 않음
    expect(calls.find((x) => x[1] !== 2000)?.[1]).toBe(1501)
    const n = initPushState(10, 1); stepPushCpuSel(n, pushConstants(s, 1 / 60), NaN); expect(calls.at(-1)![1]).toBe(0)
  })
  it('ABI 판 다름·init 거절 → JS 판 · 단계 실패 → 그 단계를 JS 판으로 다시(값 같음) + 그 뒤 JS(설정은 그대로 · 까닭이 보임) · 작업 칸보다 큰 상태 → JS 판', () => {
    const s = { count: 0, seed: 0, cx: 0, cy: 0, cz: 0, radius: 0.5, strength: 3, damping: 1, bound: 1 }, c = pushConstants(s, 1 / 60)
    for (const [o, re] of [[{ abi: 2 }, /ABI/], [{ initOk: 0 }, /init 거절/]] as const) {
      setPushRsFactory(fake(o)); PUSH_RS.on = true
      const a = initPushState(50, 1), b = initPushState(50, 1); stepPushCpuSel(a, c); stepPushCpu(b, c)
      expect(same(a.pos, b.pos)).toBe(true); expect(pushRsStatus().why).toMatch(re); expect(calls.length).toBe(0)
    }
    setPushRsFactory(fake({ trap: true })); PUSH_RS.on = true
    const a = initPushState(50, 1), b = initPushState(50, 1)
    expect(stepPushCpuSel(a, c)).toBe(stepPushCpu(b, c)); expect(same(a.pos, b.pos) && a.tick === b.tick).toBe(true)
    expect(PUSH_RS.on).toBe(true); expect(pushRsStatus().available).toBe(false); expect(pushRsStatus().why).toMatch(/단계 실패 — 그 단계를 JS로 다시/); expect(pushRsStatus().fallbacks).toBe(1)
    const a2 = initPushState(50, 1), b2 = initPushState(50, 1); calls.length = 0
    expect(stepPushCpuSel(a2, c)).toBe(stepPushCpu(b2, c)); expect(same(a2.pos, b2.pos)).toBe(true); expect(calls.length).toBe(0) // 그 뒤 JS
    setPushRsFactory(fake()); PUSH_RS.on = true; calls.length = 0
    const big = initPushState(PUSH_RS_MAX + 1, 1); stepPushCpuSel(big, c); expect(calls.length).toBe(0)
  })
})
