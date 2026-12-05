// BLEND-EMBED-01(#112) 갈래 C — 잇기 계층 · 오디오 독립 · 늦은 답 버리기 · #111 .blend 근거. 등급: unit(가짜 사이드카 — 실제 Blender 아님).
import { describe, it, expect } from 'vitest'
import { BlendLink, branchArea, fakeSlowSidecar, mapRange, musicPerformCopy, stepEnvelope, type BlendLinks } from './blend-link.ts'
import { beatAreaExample, GN_SCENE_SHAPE } from './beat-area-example.ts'
import { blendEvidence, gnChains } from './ref-analyze-blend.ts'
import { analyzeProject } from './ref-analyze-project.ts'
import { MUSIC_PPQ } from '../model/music.ts'
import type { BlendScene, Measure } from './blend-sidecar.ts'
import type { RefAttachment } from './ref-evidence.ts'

const ids = () => { let n = 0; return (p: string) => `${p}-${++n}` }

/** 손으로 돌리는 시계(가짜 사이드카 지연·간격을 결정적으로) */
function clock() {
  let now = 0
  const q: { at: number; f: () => void }[] = []
  return {
    now: () => now,
    setTimer: (ms: number, f: () => void) => { q.push({ at: now + ms, f }); return q.length },
    async advance(ms: number, step = 5) {
      const end = now + ms
      while (now < end) { now = Math.min(end, now + step); for (const t of q.filter((x) => x.at <= now)) { q.splice(q.indexOf(t), 1); t.f() } await Promise.resolve(); await Promise.resolve(); await Promise.resolve() }
    },
  }
}

describe('범위 맵퍼·박 봉우리', () => {
  it('맵퍼는 범위 밖을 자르고 곡선을 따름', () => {
    expect(mapRange(0.5, { inMin: 0, inMax: 1, outMin: 1, outMax: 12 })).toBeCloseTo(6.5)
    expect(mapRange(-3, { inMin: 0, inMax: 1, outMin: 1, outMax: 12 })).toBe(1)
    expect(mapRange(0.5, { inMin: 0, inMax: 1, outMin: 0, outMax: 1, curve: 2 })).toBeCloseTo(0.25)
  })
  it('킥 스텝(0·4·8·12)마다 1로 솟고 감쇠 · 스텝 사이는 작아짐 · 뮤트면 0', () => {
    const { music, links } = beatAreaExample(ids())
    const src = links.inputs[0]!.source as { trackId: string }
    const at = (stepIdx: number, frac = 0) => stepEnvelope(music, src.trackId, (stepIdx + frac) * MUSIC_PPQ / 4, MUSIC_PPQ / 2)
    expect(at(0)).toBeGreaterThan(0.6); expect(at(4)).toBeCloseTo(at(0)); expect(at(3)).toBeLessThan(at(0) * 0.3)
    expect(at(0, 0.5)).toBeLessThan(at(0)); expect(at(0, 0.5)).toBeGreaterThan(at(3))
    const muted = { ...music, tracks: music.tracks.map((t) => (t.id === src.trackId ? { ...t, mute: true } : t)) }
    expect(stepEnvelope(muted, src.trackId, 0)).toBe(0)
  })
})

describe('앱 → 3D(박 → GN 입력) · 3D → 음악(면적 → FM 지수)', () => {
  it('박 봉우리가 Spread로 가고 계산된 면적이 FM 지수로 돌아옴 — 문서는 그대로(연주 값)', async () => {
    const c = clock(), side = fakeSlowSidecar({ delayMs: 40, setTimer: c.setTimer })
    const { music, links } = beatAreaExample(ids())
    const got: { value: number; measure: Measure }[] = []
    const link = new BlendLink(links, { send: side.send, nowMs: c.now, gen: () => ({ work: 'w', seq: 0 }), onMusicParam: (_t, value, measure) => got.push({ value, measure }) }, { minIntervalMs: 0, musicMinIntervalMs: 0 })
    link.feedMusic(music, 0) // 킥 바로 위
    link.tick(); await c.advance(200)
    const spread = side.state.get('Spread')!
    expect(spread).toBeGreaterThan(0.6)
    expect(got.at(-1)!.measure.value).toBeCloseTo(branchArea(spread))
    expect(got.at(-1)!.value).toBeCloseTo(mapRange(branchArea(spread), links.outputs[0]!.map))
    const o = links.outputs[0]!.target
    const perf = musicPerformCopy(music, new Map([['x', { ...o, value: got.at(-1)!.value }]]))
    const fmNow = (m: typeof music) => m.tracks.find((t) => t.id === o.trackId)!.chain.find((x) => x.id === o.moduleId)!.params.index
    expect(fmNow(perf)).toBeCloseTo(got.at(-1)!.value) // 엔진에 보낼 사본
    expect(fmNow(music)).toBe(2.5) // 작품 문서는 그대로(Undo 기록 늘리지 않음)
    const input = links.inputs[0]!
    if (input.source.kind !== 'step-envelope') throw new Error('missing beat source')
    for (let beat = 0; beat < 4; beat++) {
      input.source.chance = beat % 2
      link.feedMusic(music, beat * MUSIC_PPQ)
    }
    const pattern = link.captureGateLoop(input.id, 4)
    expect(pattern).toEqual([false, true, false, true])
    input.source.gateLoop = pattern!
    input.source.chance = 0
    for (let beat = 4; beat < 8; beat++) {
      link.feedMusic(music, beat * MUSIC_PPQ)
      link.tick(); await c.advance(200)
      if (beat % 2) expect(side.state.get('Spread')).toBeGreaterThan(0.6)
      else expect(side.state.get('Spread')).toBe(input.map.outMin)
    }
    link.feedMusic(music, 20 * MUSIC_PPQ)
    expect(link.captureGateLoop(input.id, 20)).toBeNull()

  })

  it('3D 답이 2초 늦어도 막히지 않음: 그사이 값은 마지막 것만 남고(coalesce) 한 번에 하나만 날아감', async () => {
    const c = clock(), side = fakeSlowSidecar({ delayMs: 2000, setTimer: c.setTimer })
    const { music, links } = beatAreaExample(ids())
    const link = new BlendLink(links, { send: side.send, nowMs: c.now, gen: () => ({ work: 'w', seq: 0 }), onMusicParam: () => undefined }, { minIntervalMs: 0, staleMs: 5000 })
    let ticks = 0
    for (let ms = 0; ms < 1900; ms += 20) { link.feedMusic(music, ms * 4); link.tick(); ticks++; await c.advance(20) } // 화면 바퀴는 계속 돎(기다리지 않음)
    expect(ticks).toBe(95)
    expect(side.log.filter((r) => r.type === 'edit').length).toBe(1) // 첫 요청 답을 기다리는 동안 더 안 보냄
    expect(link.stats.coalesced).toBeGreaterThan(50)
    await c.advance(2500)
    link.feedMusic(music, 0); link.tick(); await c.advance(2100)
    expect(side.log.filter((r) => r.type === 'edit').length).toBe(2) // 답이 온 뒤 최신 값 하나
  })

  it('늦은 답이 최신 값을 덮지 않음: 먼저 보낸 요청의 답이 나중에 오면 버림 · 다른 작품 세대의 답도 버림', async () => {
    const c = clock()
    // 첫 요청(Spread 높음)은 3초 늦게, 둘째(낮음)는 바로 — 둘째 답 뒤에 첫째 답이 옴
    const side = fakeSlowSidecar({ setTimer: c.setTimer, delayMs: (r) => (r.gen.seq === 1 ? 3000 : 10) })
    const { links } = beatAreaExample(ids())
    const vlinks: BlendLinks = { ...links, inputs: [{ ...links.inputs[0]!, source: { kind: 'value', label: 'lv' } }] }
    let work = 'w'
    const got: number[] = []
    const link = new BlendLink(vlinks, { send: side.send, nowMs: c.now, gen: () => ({ work, seq: 0 }), onMusicParam: (_t, _v, m) => got.push(m.value) }, { minIntervalMs: 0, staleMs: 100, musicMinIntervalMs: 0 })
    link.feedValue('lv', 1); link.tick()         // seq 1 — 늦음
    await c.advance(200)                          // staleMs 지남 → 막히지 않고 다음을 보냄
    link.feedValue('lv', 0); link.tick()         // seq 2 — 빠름
    await c.advance(6500) // 첫 요청은 편집·평가 둘 다 3초씩 늦음 → 6초 뒤에 옴
    expect(link.stats.lateTimedOut).toBe(1)
    expect(link.stats.staleDropped).toBe(1)      // seq 1 답(늦게 옴)은 버려짐
    expect(link.stats.lastAppliedSeq).toBe(2)
    expect(got.at(-1)).toBeCloseTo(branchArea(0.05)) // 최신(낮은 값)의 면적이 남음
    // 작품이 바뀌면(다시 가져오기) 옛 작품 답은 버림
    link.feedValue('lv', 1); link.tick(); work = 'w2'; await c.advance(500)
    expect(link.stats.staleDropped).toBe(2)
  })
})

describe('#111 연결: 첨부 .blend → 내장 Blender가 읽은 장면 → 근거', () => {
  const att: RefAttachment = { id: 'p1', kind: 'project', name: 'scene.blend', bytes: 10, mime: 'application/octet-stream', ordinal: 1, format: 'blender' }
  it('GN 그룹의 노드·링크·값 사슬이 구조 근거가 됨', () => {
    const s = blendEvidence(GN_SCENE_SHAPE, att)
    expect(s.state).toBe('ok')
    const ev = (s as { evidence: { feature: string; grade: string; data: Record<string, unknown> }[] }).evidence
    expect(ev.map((e) => e.feature)).toEqual(['graph', 'modulation'])
    expect(ev.every((e) => e.grade === 'structure')).toBe(true)
    expect(gnChains(GN_SCENE_SHAPE.groups[0]!)).toContainEqual(['Group Input', 'Math', 'Instance on Points', 'Group Output'])
  })
  it('같은 요청에 다른 실제 .blend 두 개 → 근거가 달라짐(노드·링크·사슬)', async () => {
    const other: BlendScene = structuredClone(GN_SCENE_SHAPE)
    const g = other.groups[0]!
    g.nodes = g.nodes.filter((n) => n.name !== 'Math')
    g.links = g.links.filter((l) => l.from.node !== 'Math' && l.to.node !== 'Math')
    g.links.push({ from: { node: 'Group Input', socket: 'Spread', dir: 'out', index: 1 }, to: { node: 'Instance on Points', socket: 'Scale', dir: 'in', index: 6 } })
    const read = (sc: BlendScene) => analyzeProject(new Blob(['x']), att, new AbortController().signal, { blend: async () => sc })
    const [a, b] = [await read(GN_SCENE_SHAPE), await read(other)]
    const chains = (s: typeof a) => JSON.stringify((s as { evidence: { feature: string; data: { chains?: unknown } }[] }).evidence.find((e) => e.feature === 'modulation')!.data.chains)
    expect(chains(a)).not.toBe(chains(b))
    expect(chains(b)).toContain('"Group Input","Instance on Points"')
  })
  it('실행기가 없거나 못 읽으면 지금처럼 파일별 이유(지어내지 않음) · 없는 자료는 notRead', async () => {
    const none = await analyzeProject(new Blob(['x']), att, new AbortController().signal, { blend: async () => null })
    expect(none.state).toBe('unsupported')
    expect((none as { why: string }).why).toContain('Blender 실행기')
    const part = blendEvidence({ ...GN_SCENE_SHAPE, missing: ['//textures/bark.png'], unsupported: ['소켓 종류 NodeSocketMenu'] }, att)
    expect(part.state).toBe('partial')
    expect((part as { notRead: string[] }).notRead).toEqual(['없음: //textures/bark.png', '지원 안 함: 소켓 종류 NodeSocketMenu'])
  })
})

describe('SEMPORT-05 다른 길이 몬 평가도 나오는 잇기로(feedEvaluated)', () => {
  const out: BlendLinks = { inputs: [], outputs: [{ id: 'o', measure: 'area', object: 'Branches', target: { trackId: 't', moduleId: 'pd', param: 'cw_area' }, map: { inMin: 0, inMax: 4, outMin: 0, outMax: 4 } }] }
  it('들어가는 잇기가 없어도 실제 평가 값을 보냄 · 같은 받는 곳은 간격마다 한 번 · 없는 값·NaN은 안 보냄', () => {
    let t = 0; const got: number[] = []
    const link = new BlendLink(out, { send: () => Promise.reject(new Error('보내지 않아야 함')), nowMs: () => t, gen: () => ({ work: 'w', seq: 0 }), onMusicParam: (_t, v) => got.push(v) }, { minIntervalMs: 0, musicMinIntervalMs: 50 })
    link.tick() // 들어가는 값이 없으니 요청도 없음
    expect(link.feedEvaluated([{ object: 'Branches', name: 'area', value: 1.5 }])).toBe(1)
    t = 10; expect(link.feedEvaluated([{ object: 'Branches', name: 'area', value: 1.7 }])).toBe(0) // 50 ms 안
    t = 60; expect(link.feedEvaluated([{ object: 'Other', name: 'area', value: 9 }])).toBe(0)
    expect(link.feedEvaluated([{ object: 'Branches', name: 'area', value: Number.NaN }])).toBe(0)
    expect(link.feedEvaluated([{ object: 'Branches', name: 'area', value: 2.25 } as Measure])).toBe(1)
    expect(got).toEqual([1.5, 2.25])
  })
})
