/** FX-03 readWorkText — 어떤 크기에서도 온전한 JSON · 뺀 것을 말함 · 범위 읽기. 등급: unit(순수 함수). */
import { describe, expect, it } from 'vitest'
import { READ_MIN_CHARS, minimalKeep, readRange, readWorkText } from './ai-read-fit.ts'

const node = (i: number, code = 'x'.repeat(900)) => ({ id: `n${i}`, label: `노드 ${i}`, kind: i === 0 ? 'output' : 'expr', ports: [{ id: 'out' }], code })
const chain = (n: number) => ({ nodes: Array.from({ length: n }, (_, i) => node(i)), edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `n${i + 1}.out`, to: `n${i}.in` })), kinds: [] })
const seq = (tracks: number, clips: number) => ({ bpm: 120, tracks: Array.from({ length: tracks }, (_, t) => ({ id: `t${t}`, name: `트랙${t}`, clips: Array.from({ length: clips }, (_, c) => ({ id: `c${t}-${c}`, start: c * 4, length: 4, end: c * 4 + 4, content: 'x...'.repeat(16) })) })) })

describe('FX-03 readWorkText', () => {
  it('작으면 전부 그대로(표시 없음)', () => {
    const j = JSON.parse(readWorkText(chain(3), null, { revision: '7' }))
    expect(j.nodes).toHaveLength(3); expect(j.omitted).toBeUndefined(); expect(j.partial).toBeUndefined(); expect(j.revision).toBe('7')
  })
  it('그래프가 크면: 결과 둘레 전문 + 나머지 목록 + note · 상한 안', () => {
    const t = readWorkText(chain(400), null, {}, {}, 60_000)
    expect(t.length).toBeLessThanOrEqual(60_000)
    const j = JSON.parse(t)
    expect(j.nodes[0].id).toBe('n0'); expect(j.nodes.length + j.omitted.nodes).toBe(400)
    expect(j.partial.note).toMatch(/그래프 일부/)
  })
  it('시퀀서가 크면 트랙 요약(클립 수·처음/끝) · focus에 트랙 id → 그 트랙만 전부', () => {
    const big = seq(6, 400)
    const j = JSON.parse(readWorkText(chain(3), big, {}, {}, 150_000))
    expect(j.sequencer.omitted.clips).toBe(6 * 400)
    expect(j.sequencer.tracks[0].clips).toMatchObject({ count: 400, first: { id: 'c0-0' }, last: { id: 'c0-399' } })
    expect(j.nodes).toHaveLength(3) // 그래프는 그대로(작음)
    const k = JSON.parse(readWorkText(chain(3), big, {}, { focus: ['t2'] }, 150_000))
    expect(k.sequencer.tracks[2].clips).toHaveLength(400)
    expect(k.sequencer.tracks[1].clips.count).toBe(400)
  })
  it('둘레로도 못 실으면 작은 온전한 JSON(종류별 개수 · 지어내지 말라는 note) · keep 칸은 남음', () => {
    const g = chain(50); g.nodes[0] = node(0, 'y'.repeat(5000)) // 결과 노드 하나도 상한보다 큼
    const t = readWorkText(g, null, { revision: '3' }, {}, 3_000)
    expect(t.length).toBeLessThanOrEqual(3_000)
    const j = JSON.parse(t)
    expect(j.nodes).toEqual([]); expect(j.omitted.byKind).toEqual({ output: 1, expr: 49 }); expect(j.partial.note).toMatch(/지어내지/); expect(j.revision).toBe('3')
  })
  it('범위 읽기 hops: n5 둘레 1단계 = n4·n5·n6 전문', () => {
    const j = JSON.parse(readWorkText(chain(20), null, {}, { focus: ['n5'], hops: 1 }))
    expect(j.nodes.map((x: { id: string }) => x.id).sort()).toEqual(['n4', 'n5', 'n6'])
    expect(j.omitted.note).toMatch(/범위 읽기/)
  })
  it('readRange: 모양이 틀린 입력은 버림 · hops 0..6', () => {
    expect(readRange({ focus: ['a', 3, ''], hops: 9 })).toEqual({ focus: ['a'], hops: 6 })
    expect(readRange({ hops: -1 })).toEqual({})
    expect(readRange(null)).toEqual({})
  })
  it('검토 FX-03①: 후보(staged)가 아주 커도 revision은 늘 남고 staged는 정직하게 줄여 표시 · 마지막 반환도 상한 안', () => {
    const staged = Array.from({ length: 300 }, (_, i) => ({ add: 'expr', as: `s${i}`, code: 'z'.repeat(1000) }))
    for (const g of [chain(3), chain(400)]) {
      const t = readWorkText(g, seq(2, 3), { revision: '9', staged }, {}, 150_000)
      expect(t.length).toBeLessThanOrEqual(150_000)
      const j = JSON.parse(t)
      expect(j.revision).toBe('9')
      expect(j.staged.omitted.count).toBe(300); expect(j.staged.omitted.note).toMatch(/후보/)
      expect(Array.isArray(j.staged.items)).toBe(true); expect(j.staged.items.length).toBeLessThan(300)
      expect(j.partial.note).toMatch(/staged/)
    }
  })
  it('검토 FX-03②: 종류가 아주 많아 종류별 개수도 넘치면 마지막 반환도 다시 재서 상한 안 · revision 남음', () => {
    const g = { nodes: Array.from({ length: 3000 }, (_, i) => ({ id: `n${i}`, label: 'x', kind: `kind-${i}-${'k'.repeat(40)}`, code: 'y'.repeat(50) })), edges: [], kinds: [] }
    const t = readWorkText(g, null, { revision: '4', staged: [] }, {}, 20_000)
    expect(t.length).toBeLessThanOrEqual(20_000)
    const j = JSON.parse(t)
    expect(j.revision).toBe('4'); expect(j.omitted.nodes).toBe(3000); expect(j.partial.note).toMatch(/지어내지/)
  })
  it('검토 FX-03③: 작아도 focus 범위대로 — 트랙 하나를 고르면 그 트랙만 클립 전부 · 나머지 트랙은 요약 · 그래프는 이름·종류만 · 모르는 id는 말함', () => {
    const j = JSON.parse(readWorkText(chain(3), seq(2, 3), {}, { focus: ['t1', 'nope'] }))
    expect(j.sequencer.tracks[1].clips).toHaveLength(3)
    expect(j.sequencer.tracks[0].clips).toMatchObject({ count: 3 })
    expect(j.nodes).toEqual([]); expect(j.omitted.list).toHaveLength(3); expect(j.omitted.note).toMatch(/범위 읽기/)
    expect(j.partial.unknownFocus).toEqual(['nope'])
    const k = JSON.parse(readWorkText(chain(3), seq(2, 3), {}, { focus: ['n1'], hops: 0 }))
    expect(k.nodes.map((x: { id: string }) => x.id)).toEqual(['n1'])
    expect(k.sequencer.tracks[0].clips).toMatchObject({ count: 3 }) // 노드만 골랐으면 시퀀서도 범위 밖 = 요약
  })
  it('검토2 ①: keep에 아주 큰 글 값이 있어도 revision은 늘 남고, 큰 글은 omitted로 표시(빠지지 않음)', () => {
    for (const g of [chain(3), chain(400)]) {
      const t = readWorkText(g, null, { revision: '9', huge: 'x'.repeat(160_000), staged: [{ a: 1 }] }, {}, 150_000)
      expect(t.length).toBeLessThanOrEqual(150_000)
      const j = JSON.parse(t)
      expect(j.revision).toBe('9'); expect(j.huge.omitted.chars).toBe(160_002); expect(j.staged).toEqual([{ a: 1 }])
    }
    const tiny = JSON.parse(readWorkText(chain(400), seq(4, 50), { revision: '9', huge: 'x'.repeat(160_000), staged: Array(200).fill({ k: 'v'.repeat(50) }) }, {}, 2_000))
    expect(tiny.revision).toBe('9')
  })
  it('검토2 ②: 상한 최소값(READ_MIN_CHARS) 아래는 거절 · 최소값에서도 큰 작품이 상한 안 + revision', () => {
    expect(() => readWorkText(chain(3), null, {}, {}, READ_MIN_CHARS - 1)).toThrow(/READ_MIN_CHARS|상한/)
    for (const n of [3, 400, 3000]) {
      const t = readWorkText(chain(n), seq(3, 100), { revision: 'r1', staged: Array(50).fill({ add: 'expr', code: 'q'.repeat(200) }) }, {}, READ_MIN_CHARS)
      expect(t.length).toBeLessThanOrEqual(READ_MIN_CHARS); expect(JSON.parse(t).revision).toBe('r1')
    }
  })
  it('검토2 ③: 범위 때문에 줄인 시퀀서는 "범위 읽기"라고, 커서 줄인 것은 "커서"라고 적음', () => {
    const r = JSON.parse(readWorkText(chain(3), seq(2, 3), {}, { focus: ['n1'] }))
    expect(r.sequencer.omitted.note).toMatch(/범위 읽기/); expect(r.sequencer.omitted.note).not.toMatch(/커서/)
    const b = JSON.parse(readWorkText(chain(3), seq(6, 400), {}, {}))
    expect(b.sequencer.omitted.note).toMatch(/커서/)
  })
  it('검토3 P2: 마지막 최소 반환에서 못 실은 keep 칸은 표시 없이 건너뛰지 않음(keepOmitted에 수·이름) · revision 먼저', () => {
    const keep: Record<string, unknown> = { revision: '9' }
    for (let k = 0; k < 400; k++) keep[`f${k}`] = `v${k}`
    const t = readWorkText(chain(3000), seq(3, 100), keep, {}, READ_MIN_CHARS)
    expect(t.length).toBeLessThanOrEqual(READ_MIN_CHARS)
    const j = JSON.parse(t)
    expect(j.revision).toBe('9')
    const shown = Object.keys(keep).filter((k) => k in j).length
    expect(j.keepOmitted.count).toBe(401 - shown); expect(j.keepOmitted.count).toBeGreaterThan(0)
  })
  it('검토4 P2: 못 실은 keep 칸 이름이 이스케이프로 늘어나도(따옴표·제어 문자) 마지막 반환이 상한 안', () => {
    const keep: Record<string, unknown> = { revision: '9' }
    for (let k = 0; k < 6; k++) { keep['"'.repeat(110) + k] = 'v'.repeat(190); keep['\u0001'.repeat(110) + k] = 'w'.repeat(190) }
    for (let k = 0; k < 300; k++) keep[`f${k}`] = `v${k}`
    for (const n of [3000, 400]) {
      const t = readWorkText(chain(n), seq(3, 100), keep, {}, READ_MIN_CHARS)
      expect(t.length).toBeLessThanOrEqual(READ_MIN_CHARS)
      const j = JSON.parse(t); expect(j.revision).toBe('9'); expect(j.keepOmitted.count).toBeGreaterThan(0)
    }
  })
  it('검토4 P2: minimalKeep은 직렬화 길이로 room을 지킴(이스케이프로 늘어나는 못 실은 칸 이름 포함)', () => {
    const keep: Record<string, unknown> = { revision: '9' }
    for (let k = 0; k < 5; k++) keep['\u0001'.repeat(110) + k] = 1 // 못 실은 칸 맨 앞 = 이스케이프로 6배 늘어나는 이름
    for (let k = 0; k < 40; k++) keep[`f${k}`] = 'x'.repeat(30)
    for (const room of [300, 600, 1200]) {
      const m = minimalKeep(keep, room)
      expect(JSON.stringify(m).length).toBeLessThanOrEqual(room); expect(m.revision).toBe('9')
      expect((m.keepOmitted as { count: number }).count).toBeGreaterThan(0)
    }
  })
})

