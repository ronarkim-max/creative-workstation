import { describe, expect, it } from 'vitest'
import { musicExample } from './music-examples.ts'
import { deriveTrackStructure } from './music-structure.ts'
import { defaultRack } from './music-rack.ts'
import { moduleDef } from './music-modules.ts'
import type { MusicSection } from './music.ts'

const ids = () => { let n = 0; return (p: string) => `${p}-${++n}` }
const kinds = (s: ReturnType<typeof deriveTrackStructure>) => s!.edges.map((e) => `${e.kind}:${e.from}>${e.to}`)

describe('MUSIC-STRUCT-01 음악 트랙 파생 구조(읽기 전용)', () => {
  it('체인 트랙: 스텝 → 노트 모듈 → 음원 → 효과 → 믹서 → 마스터(엔진 순서) · 조절원 → 보낼 값', () => {
    const m = musicExample('poly-filter', ids())
    const t = m.tracks.find((x) => x.chain.some((y) => y.type === 'lfo'))!
    const s = deriveTrackStructure(m, t.id, [0])!
    const inst = t.chain.find((x) => moduleDef(x.type)?.role === 'inst')!, filt = t.chain.find((x) => x.type === 'filter')!, lfo = t.chain.find((x) => x.type === 'lfo')!
    expect(s.rack).toBe(false)
    expect(kinds(s)).toContain(`audio:m:${inst.id}>m:${filt.id}`)
    expect(kinds(s)).toContain('audio:mixer>master')
    // 체인 소리 길이 하나로 이어짐: 스텝에서 믹서까지 따라가기
    let at = 'step'; const seen = [at]
    while (at !== 'mixer') { const e = s.edges.find((x) => x.from === at && (x.kind === 'note' || x.kind === 'audio')); expect(e, `${at}에서 끊김`).toBeTruthy(); at = e!.to; seen.push(at) }
    expect(seen).toContain(`m:${inst.id}`)
    for (const x of lfo.targets ?? []) expect(s.edges.some((e) => e.kind === 'mod' && e.from === `m:${lfo.id}` && e.to === `m:${x.module}`)).toBe(true)
    // 노드마다 음악 편집의 그 자리(jump)
    expect(s.nodes.find((n) => n.id === `m:${filt.id}`)!.jump).toEqual({ to: 'module', trackId: t.id, moduleId: filt.id })
    expect(s.nodes.find((n) => n.id === 'mixer')!.jump).toEqual({ to: 'mixer', trackId: t.id })
  })

  it('고른 스텝의 락 → 그 모듈 값(고르지 않은 스텝의 락은 안 그림)', () => {
    const m = musicExample('slice-lock', ids())
    const t = m.tracks.find((x) => x.steps.some((s) => s.locks?.length))!
    const li = t.steps.findIndex((s) => s.locks?.length)
    const plain = t.steps.findIndex((s, i) => i < t.length && !s.locks?.length)
    const withLock = deriveTrackStructure(m, t.id, [li])!
    const l = t.steps[li]!.locks![0]!
    expect(withLock.edges.some((e) => e.kind === 'lock' && e.from === 'step' && e.to === `m:${l.module}`)).toBe(true)
    expect(deriveTrackStructure(m, t.id, [plain])!.edges.some((e) => e.kind === 'lock')).toBe(false)
  })

  it('센드 > 0이면 → 센드 리턴(리턴 효과 차례대로) → 마스터 · 센드 0이면 리턴을 그리지 않음(엔진도 안 보냄)', () => {
    const m = musicExample('perc-send', ids())
    const t = m.tracks.find((x) => x.mix.send > 0)!
    expect(m.ret.chain.length).toBeGreaterThan(0)
    const s = deriveTrackStructure(m, t.id, [0])!
    expect(s.edges.some((e) => e.kind === 'send' && e.from === 'mixer' && e.to === `r:${m.ret.chain[0]!.id}`)).toBe(true)
    expect(s.edges.some((e) => e.from === `r:${m.ret.chain.at(-1)!.id}` && e.to === 'master')).toBe(true)
    const dry: MusicSection = { ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, mix: { ...x.mix, send: 0 } } : x)) }
    expect(deriveTrackStructure(dry, t.id, [0])!.nodes.some((n) => n.kind === 'return')).toBe(false)
  })

  it('랙 트랙: 랙 모듈·케이블 그대로 · 스텝 → 스텝 입력(keys) · jump는 랙 모듈', () => {
    const m = musicExample('basic', ids())
    const rack = defaultRack(ids())
    const t0 = m.tracks[0]!
    const mm: MusicSection = { ...m, tracks: m.tracks.map((x) => (x.id === t0.id ? { ...x, rack } : x)) }
    const s = deriveTrackStructure(mm, t0.id, [0, 4])!
    expect(s.rack).toBe(true)
    expect(s.nodes.filter((n) => n.kind === 'rack')).toHaveLength(rack.modules.length)
    expect(s.edges.filter((e) => e.kind === 'cable')).toHaveLength(rack.cables.length)
    const keys = rack.modules.find((x) => x.type === 'keys')!
    expect(kinds(s)).toContain(`note:step>k:${keys.id}`)
    expect(s.nodes.find((n) => n.id === `k:${keys.id}`)!.jump).toEqual({ to: 'rack', trackId: t0.id, moduleId: keys.id })
    expect(s.nodes[0]!.label).toBe('스텝 1, 5')
  })

  it('작품을 바꾸지 않음(순수) · 없는 트랙 = null · 길이 밖 스텝은 버림', () => {
    const m = musicExample('poly-filter', ids())
    const before = JSON.stringify(m)
    const a = deriveTrackStructure(m, m.tracks[0]!.id, [0, 999, -1])
    expect(JSON.stringify(m)).toBe(before)
    expect(a!.steps).toEqual([0])
    expect(deriveTrackStructure(m, m.tracks[0]!.id, [0])).toEqual(a)
    expect(deriveTrackStructure(m, 'nope', [0])).toBeNull()
  })
})
