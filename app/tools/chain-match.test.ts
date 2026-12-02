/**
 * FX-15 3차 — i119-chain 시험의 장부 고르기 규칙(e2e/chain-match.ts). 2차 규칙(Codex FAIL)이 틀리게 받던 경우를 재현하고 새 규칙이 거르는지.
 */
import { describe, expect, it } from 'vitest'
import { boundTo, continuedAfterBlocked, cutShort, directNext, heldWords, overwrittenBy, readsOf, type Delivery, type Ev, type Read, type ReadRec } from '../e2e/chain-match.ts'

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
  it('(b) 다시 보냄은 앱이 실제로 읽은 값이 그 값이 아니고 그 값이 보낸 뒤 들어온 가짜 TD 답일 때만 — 2차(at + 25 ≥ t5 − 30)는 1초 뒤 무관한 호출도 받았다', () => {
    const t5 = 5000
    const ds: Delivery[] = [{ src: 'test', value: 0.71, at: t5 + 1 }, { src: 'td', value: reply(0.4), at: t5 + 1001, call: { value: 0.4, at: t5 + 976 } }]
    const old2 = ds.some((d) => d.src === 'td' && d.call!.at + 25 >= t5 - 30)
    expect(old2).toBe(true) // 재현: 2차 규칙은 1초 뒤 호출로 다시 보냄을 허락(첫 유실을 가림)
    expect(overwrittenBy(ds, [{ at: t5 + 60, value: 0.71 }], 0.71, t5, reply)).toBeNull() // 앱이 0.71을 읽었음 — 덮이지 않음(다시 보낼 까닭 없음)
    expect(overwrittenBy(ds, [{ at: t5 + 60, value: 0.5 }], 0.71, t5, reply)).toBeNull() // 다른 값을 읽었지만 그 값이 보낸 뒤 온 답이 아님
    // 진짜 덮음: 보낸 뒤 · 읽기 전에 답이 왔고 앱이 읽은 값이 그 답
    const ds2: Delivery[] = [{ src: 'test', value: 0.71, at: t5 + 1 }, { src: 'td', value: reply(0.4), at: t5 + 30, call: { value: 0.4, at: t5 + 5 } }]
    const r2: Read[] = [{ at: t5 - 40, value: 0.33 }, { at: t5 + 60, value: reply(0.4) }]
    expect(overwrittenBy(ds2, r2, 0.71, t5, reply)).toEqual({ by: ds2[1], readAt: t5 + 60 })
    // 답 값이 그 호출로 낼 값이 아니면 그 호출의 답이 아님
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, value: 0.123 }], [{ at: t5 + 60, value: 0.123 }], 0.71, t5, reply)).toBeNull()
    // 보내기 전에 온 답 · 읽은 뒤에 온 답은 덮음이 아님
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, at: t5 }], r2, 0.71, t5, reply)).toBeNull()
    expect(overwrittenBy([ds2[0]!, { ...ds2[1]!, at: t5 + 61 }], r2, 0.71, t5, reply)).toBeNull()
    expect(overwrittenBy(ds2, [], 0.71, t5, reply)).toBeNull() // 아직 읽지 않음
    // Codex 3차: test 0.71 → TD 0.2 → TD 0.71(원래 값이 다시) → 읽음 0.71 = 덮임 아님
    const back: Delivery[] = [ds2[0]!, { src: 'td', value: reply(0.4), at: t5 + 20, call: { value: 0.4, at: t5 } }, { src: 'td', value: 0.71, at: t5 + 40, call: { value: 0.71 / 0.37, at: t5 + 15 } }]
    expect(overwrittenBy(back, [{ at: t5 + 60, value: 0.71 }], 0.71, t5, reply)).toBeNull()
  })
  it('(c) 직접 결과 = 그 단계의 관찰을 원인으로 보낸 단계(같은 사건 뒤쪽 아무 blender:seen이 아님)', () => {
    const ev: Ev = { id: 'e9', steps: [
      st('a', 'max', 0.71, 100, { seenAt: 180 }),
      st('b', 'blender', 0.2, 150, { appMs: 20 }), // 원인 130 — 다른(앞) 관찰의 결과
      st('c', 'blender', 0.3, 200, { appMs: 20 }), // 원인 180 = 0.71 단계 관찰
    ] }
    expect(directNext(ev, 0)?.key).toBe('c')
    expect(directNext({ id: 'x', steps: [st('a', 'max', 0.71, 100, { state: 'blocked' }), ev.steps[1]!] }, 0)).toBeNull() // 관찰 안 됨 → '직접 결과'는 없음(그래서 막힘 판정에는 쓰지 않음 — 아래)
  })
  it('(d) 막힌 단계 뒤로 이어짐 — 관찰 여부와 따로: 막힌 뒤 원인 시각의 단계 가운데 다른 단계 관찰로 설명 안 되는 것(Codex 3차: directNext는 막힌 단계에서 늘 null이라 자동 통과)', () => {
    const blocked = st('m', 'max', 0.47, 100, { state: 'blocked' })
    // 재현: 막힌 Max 뒤에 (제품 결함으로) Blender가 보내짐 — directNext는 null, 새 판정은 잡음
    const bad: Ev = { id: 'e', steps: [blocked, st('b', 'blender', 0.2, 230, { state: 'sent', appMs: 100 })] }
    expect(directNext(bad, 0)).toBeNull()
    expect(continuedAfterBlocked(bad, 0, ['blender']).map((x) => x.key)).toEqual(['b'])
    // 막힌 단계가 관찰까지 됐으면(있을 수 없는 일) 그것도 이어짐
    expect(continuedAfterBlocked({ id: 'e', steps: [{ ...blocked, seenAt: 150 }] }, 0, ['blender']).map((x) => x.key)).toEqual(['m'])
    // 막히기 전 원인(앞 관찰)의 Blender · 다른 Max 단계 관찰로 설명되는 Blender(가는 중이던 앞 사건)는 이어짐이 아님
    const ok: Ev = { id: 'e', steps: [st('m0', 'max', 0.3, 50, { seenAt: 160 }), blocked, st('b0', 'blender', 0.1, 90, { appMs: 20 }), st('b1', 'blender', 0.2, 200, { appMs: 40 })] }
    expect(continuedAfterBlocked(ok, 1, ['blender'])).toEqual([])
    // 원인 시각이 없는(appMs 없음) 막힌 뒤 Blender 단계도 이어짐으로 봄(설명 못 함)
    expect(continuedAfterBlocked({ id: 'e', steps: [blocked, st('b', 'blender', 0.2, 230)] }, 0, ['blender']).map((x) => x.key)).toEqual(['b'])

  })
  it('(e) 덮임 판정의 읽기는 받기 이름으로 고른 그 받기 하나만 — 다른 받기가 같은 값을 읽어도 섞지 않음(Codex 4차: 4차 판은 시험 값과 같은 값을 한 번이라도 읽은 받기를 모두 섞었음)', () => {
    const t5 = 5000
    const ds: Delivery[] = [{ src: 'test', value: 0.33, at: 1000 }, { src: 'test', value: 0.71, at: t5 + 1 }, { src: 'td', value: reply(0.4), at: t5 + 20, call: { value: 0.4, at: t5 } }]
    const recs: ReadRec[] = [
      { read: 'B', label: 'freq', value: 0.33, at: 1100 }, // 다른 받기가 우연히 과거 시험 값과 같은 값
      { read: 'B', label: 'freq', value: reply(0.4), at: t5 + 30 }, // B가 먼저 TD 답과 같은 값을 읽음
      { read: 'A', label: 'spin', value: 0.71, at: t5 + 40 }, // 진짜 TD 받기 A는 0.71을 읽음 → 덮이지 않음
    ]
    // 재현: 4차 판 고르기(시험 값과 같은 값을 읽은 받기 전부 → 섞음)
    const sent = ds.filter((d) => d.src === 'test').map((d) => d.value), ids = new Set(recs.filter((r) => sent.some((v) => Math.abs(v - r.value) < 1e-9)).map((r) => r.read))
    const old4: Read[] = recs.filter((r) => ids.has(r.read)).map((r) => ({ at: r.at, value: r.value }))
    expect(overwrittenBy(ds, old4, 0.71, t5, reply)).not.toBeNull() // 잘못 덮임으로 봄(처리 유실을 다시 보내기로 가릴 수 있었음)
    expect(overwrittenBy(ds, readsOf(recs, /(^|\W)spin(\W|$)/), 0.71, t5, reply)).toBeNull()
    expect(() => readsOf(recs, /nothing/)).toThrow(/0개/)
    expect(() => readsOf([...recs, { read: 'C', label: 'spin', value: 0, at: 0 }], /(^|\W)spin(\W|$)/)).toThrow(/2개/) // 이름이 겹치면 고르지 않음
  })
  it('(f) 같은 ms로 깎인 시각: 순서는 페이지 안 줄 번호(seq)로 — 6차 실측(답 도착과 읽기가 둘 다 +15 ms → 시각만으론 덮임 못 봄)', () => {
    const ds: Delivery[] = [{ src: 'test', value: 0.05, at: 0, seq: 1 }, { src: 'td', value: reply(0.4), at: 15, call: { value: 0.4, at: -10 }, seq: 2 }]
    const reads: Read[] = [{ at: -2, value: reply(0.4), seq: 0 }, { at: 15, value: reply(0.4), seq: 3 }]
    expect(overwrittenBy(ds.map(({ seq, ...d }) => d), reads.map(({ seq, ...r }) => r), 0.05, 0, reply)).toBeNull() // 재현: 시각만으론 '진짜 유실'로 봄
    expect(overwrittenBy(ds, reads, 0.05, 0, reply)).toEqual({ by: ds[1], readAt: 15 })
    // 읽기가 답보다 앞이면(같은 ms라도) 덮임 아님
    expect(overwrittenBy(ds, [{ at: 15, value: 0.05, seq: 1.5 }], 0.05, 0, reply)).toBeNull()
  })
  it('(g) 지연 시험 진단(cutShort): 바뀜 · 창 전체를 보고 이어짐 · 모름을 가름 — 6차는 읽기가 모자라도 null(= "600 ms 넘게 이어짐")', () => {
    const ds: Delivery[] = [{ src: 'test', value: 0.05, at: 0, seq: 1 }, { src: 'td', value: reply(0.4), at: 15, call: { value: 0.4, at: -10 }, seq: 3 }]
    const reads: Read[] = [{ at: 14, value: 0.05, seq: 2 }, { at: 114, value: reply(0.4), seq: 4 }, { at: 214, value: reply(0.4), seq: 5 }]
    expect(cutShort(ds, reads, 0.05, 0, 600, reply)).toEqual({ kind: 'cut', readAt: 114, value: reply(0.4), by: ds[1] })
    expect(cutShort(ds, [{ at: 14, value: 0.05, seq: 2 }, { at: 114, value: 0.05, seq: 4 }, { at: 700, value: 0.3, seq: 6 }], 0.05, 0, 600, reply)).toEqual({ kind: 'held', firstAt: 14, lastAt: 700 }) // 창 끝 뒤 읽기까지 봄
    expect(cutShort([ds[0]!], [{ at: 14, value: 0.05, seq: 2 }, { at: 114, value: 0.7, seq: 4 }], 0.05, 0, 600, reply)).toEqual({ kind: 'cut', readAt: 114, value: 0.7, by: null }) // 바뀌었지만 TD 답이 아님
    // Codex 6차 7 재현: 14·114 ms 두 읽기만 — 6차 판은 null('600 ms 넘게 이어짐')이었음 → 모름
    const short = cutShort([ds[0]!], [{ at: 14, value: 0.05, seq: 2 }, { at: 114, value: 0.05, seq: 4 }], 0.05, 0, 600, reply)
    expect(short.kind).toBe('unobserved')
    expect(heldWords(short, 0, 600)).toMatch(/모름 — 읽기가 600 ms 창 끝까지 가지 않음/)
    expect(cutShort([ds[0]!], [], 0.05, 0, 600, reply)).toEqual({ kind: 'unobserved', why: '보낸 뒤 그 값을 읽은 기록 없음' })
    expect(cutShort([], reads, 0.05, 0, 600, reply)).toEqual({ kind: 'unobserved', why: '보낸 기록 없음' })
  })
})
