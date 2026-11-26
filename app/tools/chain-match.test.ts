/**
 * FX-15 3차 — i119-chain 시험의 장부 고르기 규칙(e2e/chain-match.ts). 2차 규칙(Codex FAIL)이 틀리게 받던 경우를 재현하고 새 규칙이 거르는지.
 */
import { describe, expect, it } from 'vitest'
import { boundTo, directNext, overwrittenBy, type Delivery, type Ev } from '../e2e/chain-match.ts'

const reply = (m: number) => (m * 0.37) % 1
const st = (key: string, program: string, value: number, sentAt: number, extra: Partial<Ev['steps'][number]> = {}) => ({ key, program, state: 'seen', value, sentAt, ...extra })

describe('i119-chain 장부 고르기', () => {
  it('(a) 보내기 전에 있던 같은 값 단계는 받지 않음 — 2차(TICK 200 ms 창)는 150 ms 전 단계를 받았다', () => {
    const t0 = 1000
    const evs: Ev[] = [{ id: 'e1', steps: [st('e1>max#0', 'max', 0.61, t0 - 150)] }] // 보내기 150 ms 전 같은 값(새 입력은 유실)
    const old2 = (prog: string, v: number) => evs.flatMap((e) => e.steps).some((x) => x.program === prog && Math.abs(x.value - v) < 1e-9 && x.sentAt >= t0 - 200)
    expect(old2('max', 0.61)).toBe(true) // 재현: 2차 규칙은 이 옛 단계를 그 입력의 단계로 봄
    expect(boundTo(evs, 'max', 0.61, { t0, keys: [] })).toBeNull()
    // sentAt이 t0 뒤여도 보내기 때 이미 있던 열쇠는 아님
    const evs2: Ev[] = [{ id: 'e1', steps: [st('e1>max#0', 'max', 0.61, t0 + 5)] }]
    expect(boundTo(evs2, 'max', 0.61, { t0, keys: ['e1>max#0'] })).toBeNull()
    expect(boundTo(evs2, 'max', 0.61, { t0, keys: [] })).toEqual({ ev: evs2[0], i: 0 })
  })
  it('(b) 다시 보냄은 그 값을 읽은 바퀴 전에 가짜 TD 답이 덮었을 때만 — 2차(at + 25 ≥ t5 − 30)는 1초 뒤 무관한 호출도 받았다', () => {
    const t5 = 5000
    const ds: Delivery[] = [{ src: 'test', value: 0.71, at: t5 + 1 }, { src: 'td', value: reply(0.4), at: t5 + 1001, call: { value: 0.4, at: t5 + 976 } }]
    const ticks = [t5 + 60, t5 + 160]
    const old2 = ds.some((d) => d.src === 'td' && d.call!.at + 25 >= t5 - 30)
    expect(old2).toBe(true) // 재현: 2차 규칙은 1초 뒤 호출로 다시 보냄을 허락(첫 유실을 가림)
    expect(overwrittenBy(ds, ticks, 0.71, t5, reply)).toBeNull()
    // 진짜 덮음: 보낸 뒤 · 그 값을 읽은 첫 바퀴(t5+60) 전에 답이 옴
    const ds2: Delivery[] = [{ src: 'test', value: 0.71, at: t5 + 1 }, { src: 'td', value: reply(0.4), at: t5 + 30, call: { value: 0.4, at: t5 + 5 } }]
    expect(overwrittenBy(ds2, ticks, 0.71, t5, reply)).toEqual({ by: ds2[1], readAt: t5 + 60 })
    // 답 값이 그 호출로 낼 값이 아니면 그 호출의 답이 아님
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, value: 0.123 }], ticks, 0.71, t5, reply)).toBeNull()
    // 보내기 전에 온 답 · 읽은 바퀴 뒤에 온 답은 덮음이 아님
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, at: t5 }], ticks, 0.71, t5, reply)).toBeNull()
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, at: t5 + 61 }], ticks, 0.71, t5, reply)).toBeNull()
    expect(overwrittenBy(ds2, [], 0.71, t5, reply)).toBeNull() // 아직 읽은 바퀴 없음
  })
  it('(c) 직접 결과 = 그 단계의 관찰을 원인으로 보낸 단계(같은 사건 뒤쪽 아무 blender:seen이 아님)', () => {
    const ev: Ev = { id: 'e9', steps: [
      st('a', 'max', 0.71, 100, { seenAt: 180 }),
      st('b', 'blender', 0.2, 150, { appMs: 20 }), // 원인 130 — 다른(앞) 관찰의 결과
      st('c', 'blender', 0.3, 200, { appMs: 20 }), // 원인 180 = 0.71 단계 관찰
    ] }
    expect(directNext(ev, 0)?.key).toBe('c')
    expect(directNext({ id: 'x', steps: [st('a', 'max', 0.71, 100, { state: 'blocked' }), ev.steps[1]!] }, 0)).toBeNull() // 관찰 안 됨 → 결과 없음
  })
})
