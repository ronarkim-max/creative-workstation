/**
 * PK-08 소리 구간 고르기 — 등급: unit(E1). 합성 PCM(정확히 아는 소리)을 목소리별 탭에 넣고, 고른 구간·대역에서 누가 그 소리를 냈는지·
 * 샘플 시각이 맞는지 본다. 탭 처리기 원문(TAP_WORKLET)은 Node에서 가짜 AudioWorkletGlobalScope로 돌려 같은 덩어리 규칙을 확인한다.
 * 확인 못 함(여기서는): 진짜 브라우저 Web Audio(→ e2e/audio-select.spec.ts) · 실제 스피커·장치·사람 귀(real-app/human).
 */
import { describe, expect, it } from 'vitest'
import { AudioTapStore, PcmRing, TAP_HEARD, audioTearItem, bandEnvelope, hzAtY, sampleAtX, selectAudio, transients, voiceRule, xAtSample, yAtHz, type VoiceRule } from './audio-selection.ts'
import { replyProblems, type AudioWindow } from './selection-contract.ts'
import { TAP_WORKLET } from '../app/audio-engine.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { exprVoiceNode, exprVoices } from './expr-voice.ts'
import { fmSettingsFor } from './fm.ts'
import { buildMotionPlug, plugFactor } from './fragment.ts'
import { buildAssembly, fragmentOutlets } from './cut.ts'
import { readLibrary, writeLibrary, emptyLibrary } from './library.ts'

const SR = 48000, CLOCK = 'app-audio:test'
const TWO_PI = 2 * Math.PI
const gen = (n: number, f: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => f(i))
const sine = (hz: number, amp = 0.5, phase = 0) => (i: number) => amp * Math.sin(TWO_PI * hz * (i / SR) + phase)
const fmWave = (fc: number, fm: number, index: number, amp = 0.5) => (i: number) => amp * Math.sin(TWO_PI * fc * (i / SR) + index * Math.sin(TWO_PI * fm * (i / SR)))
const ringWave = (fa: number, fb: number, amp = 0.5) => (i: number) => amp * Math.sin(TWO_PI * fa * (i / SR)) * Math.sin(TWO_PI * fb * (i / SR))
function lcg(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32 * 2 - 1 } }

/** 탭 저장 하나 + 목소리 PCM을 일부러 들쭉날쭉한 덩어리(128이 아님)로 넣는다 */
function storeWith(voices: Record<string, Float32Array>, start = 1000, opts: { chunks?: number[]; skip?: [number, number]; heard?: Float32Array; device?: string } = {}) {
  const st = new AudioTapStore()
  st.context(CLOCK, SR); st.device(opts.device ?? 'running')
  const sizes = opts.chunks ?? [96, 300, 2048, 7, 1024]
  const feed = (id: string, pcm: Float32Array) => {
    let at = 0, k = 0
    while (at < pcm.length) {
      const n = Math.min(sizes[k++ % sizes.length]!, pcm.length - at)
      const f = start + at
      if (!(opts.skip && f >= opts.skip[0] && f + n <= opts.skip[1])) st.chunk(id, f, pcm.subarray(at, at + n), n, { receivedAt: 1e6 + Math.random() * 50 }) // 받은 시각은 들쭉날쭉 — 샘플 위치에 안 쓰임
      at += n
    }
  }
  for (const [id, pcm] of Object.entries(voices)) feed(id, pcm)
  if (opts.heard) feed(TAP_HEARD, opts.heard)
  return st
}
const W = (startSample: number, endSample: number, band: { fMin?: number; fMax?: number } = {}): AudioWindow => ({ clockId: CLOCK, sampleRate: SR, startSample, endSample, ...band })
const rules = (kinds: Record<string, VoiceRule['kind']>) => (id: string): VoiceRule => ({ nodeId: id, label: `목소리 ${id}`, kind: kinds[id] ?? 'audio', exists: true, mock: false, upstream: [] })
const weightOf = (r: ReturnType<typeof selectAudio>, id: string) => r.reply.candidates.find((c) => c.nodeId === id)?.weight ?? 0
const ok = (r: ReturnType<typeof selectAudio>) => expect(replyProblems(r.reply)).toEqual([])

describe('샘플 시계: 고른 구간 = 실제 샘플(받은 시각과 무관)', () => {
  it('들쭉날쭉한 덩어리로 넣은 한 샘플 펄스가 정확히 그 샘플 번호에서 읽힌다', () => {
    const pcm = new Float32Array(20000); pcm[12345 - 1000] = 1
    const st = storeWith({ a: pcm }, 1000)
    const r = st.rings.get('a')!.read(12335, 12355)
    expect(r.covered).toBe(20)
    expect([...r.pcm].findIndex((v) => v === 1)).toBe(10)
  })
  it('갑작스런 변화(클릭)의 샘플 번호가 넣은 자리와 같다(±1)', () => {
    const click = 30000
    const a = gen(60000, (i) => (i >= click - 5000 && i < click - 5000 + 4 ? 0.8 : 0))
    const st = storeWith({ a }, 5000)
    const r = selectAudio(st, W(click - 2048, click + 2048), rules({}))
    ok(r)
    expect(r.events.length).toBe(1)
    expect(Math.abs(r.events[0]!.frame - click)).toBeLessThanOrEqual(1)
  })
  it('화면 x ↔ 샘플, y ↔ Hz 변환이 서로 되돌아간다', () => {
    expect(sampleAtX(0, 800, 1000, 49000)).toBe(1000)
    expect(sampleAtX(800, 800, 1000, 49000)).toBe(49000)
    expect(sampleAtX(400, 800, 1000, 49000)).toBe(25000)
    expect(xAtSample(25000, 800, 1000, 49000)).toBeCloseTo(400, 6)
    for (const hz of [20, 440, 1000, 8000, 23999]) expect(hzAtY(yAtHz(hz, 300, SR), 300, SR)).toBeCloseTo(hz, 3)
  })
})

describe('두 목소리 겹침 · 대역으로 가르기(사영 몫)', () => {
  const a = gen(48000, sine(440)), b = gen(48000, sine(1000))
  const st = storeWith({ a, b })
  it('전체 대역: 둘 다 약 반 — 겹친다고(ambiguous) 말하고 하나로 정하지 않음', () => {
    const r = selectAudio(st, W(10000, 30000), rules({ a: 'fm', b: 'expr' }))
    ok(r)
    expect(r.reply.ambiguous).toMatch(/겹쳐요/)
    expect(weightOf(r, 'a')).toBeGreaterThan(0.4); expect(weightOf(r, 'b')).toBeGreaterThan(0.4)
    expect(r.voices.reduce((s, v) => s + v.share, 0)).toBeCloseTo(1, 6) // 사영 몫의 합 = 1(섞기는 더하기)
    expect(r.reply.candidates.every((c) => c.evidence === 'RUNTIME_OBSERVED' && c.owner.engineId === 'app-audio')).toBe(true)
  })
  it('900~1100Hz만: b가 거의 전부, 겹침 아님 · 400~480Hz만: a', () => {
    const hi = selectAudio(st, W(10000, 30000, { fMin: 900, fMax: 1100 }), rules({}))
    ok(hi)
    expect(weightOf(hi, 'b')).toBeGreaterThan(0.97); expect(hi.reply.ambiguous).toBeUndefined()
    expect(hi.reply.candidates[0]!.nodeId).toBe('b')
    const lo = selectAudio(st, W(10000, 30000, { fMin: 400, fMax: 480 }), rules({}))
    expect(weightOf(lo, 'a')).toBeGreaterThan(0.97)
  })
  it('같은 주파수에서 반대 위상: 들린 소리는 차이 — 상쇄라고 말하고 몫을 지어내지 않음', () => {
    const st2 = storeWith({ a: gen(48000, sine(440, 0.5)), b: gen(48000, sine(440, 0.3, Math.PI)) })
    const r = selectAudio(st2, W(10000, 30000), rules({}))
    ok(r)
    expect(r.reply.ambiguous).toMatch(/상쇄/)
    const va = r.voices.find((v) => v.id === 'a')!, vb = r.voices.find((v) => v.id === 'b')!
    expect(va.share).toBeCloseTo(2.5, 1); expect(vb.share).toBeCloseTo(-1.5, 1) // 0.5·0.2/0.04, −0.3·0.2/0.04
    expect(r.reply.candidates.find((c) => c.nodeId === 'b')!.why).toMatch(/상쇄함/)
  })
})

describe('갑작스런 transient', () => {
  it('큰 지속음(a) 아래 작은 글리치(b): 에너지 몫은 a지만 "변화"는 b — 샘플까지 알려 줌', () => {
    const at = 24000
    const a = gen(48000, sine(220, 0.5)), b = gen(48000, (i) => (i >= at && i < at + 3 ? 0.4 : 0))
    const st = storeWith({ a, b }, 0)
    const r = selectAudio(st, W(at - 4096, at + 4096), rules({}))
    ok(r)
    expect(r.reply.candidates[0]!.nodeId).toBe('a')
    const ev = r.events.filter((e) => e.voiceId === 'b')
    expect(ev.length).toBe(1); expect(Math.abs(ev[0]!.frame - at)).toBeLessThanOrEqual(1)
    expect(r.events.some((e) => e.voiceId === 'a')).toBe(false) // 지속음은 변화가 아님
    expect(r.voices.find((v) => v.id === 'b')!.change).toBeGreaterThan(0.5)
    expect(r.reply.candidates.find((c) => c.nodeId === 'b')!.why).toMatch(/갑작스런 변화 1번\(첫 샘플 2400[0-1]/)
  })
})

describe('FM vs 링 변조: 같은 옆띠, 다른 법칙', () => {
  // FM fc=1000, fm=200, I=0.6 → 800·1200Hz 옆띠 / 링 1000×200 → 800·1200Hz. 들린 소리만으로는 이 대역의 법칙을 가를 수 없다.
  const n = 48000, half = 24000
  const fmV = gen(n, (i) => (i < half ? fmWave(1000, 200, 0.6)(i) : 0)), ring = gen(n, (i) => (i >= half ? ringWave(1000, 200)(i) : 0))
  const kinds = { fm: 'fm', ring: 'expr' } as const
  it('탭이 있으면: 앞 반의 1200Hz는 FM, 뒤 반의 1200Hz는 링(식) — 스펙트럼이 같아도 실제로 낸 목소리', () => {
    const st = storeWith({ fm: fmV, ring })
    const r1 = selectAudio(st, W(4000, 20000, { fMin: 1150, fMax: 1250 }), rules(kinds))
    const r2 = selectAudio(st, W(28000, 44000, { fMin: 1150, fMax: 1250 }), rules(kinds))
    ok(r1); ok(r2)
    expect(r1.reply.candidates.map((c) => c.nodeId)).toEqual(['fm']); expect(r2.reply.candidates.map((c) => c.nodeId)).toEqual(['ring'])
    expect(r1.reply.candidates[0]!.why).toMatch(/FM, 비선형.*하나로 나눌 수 없어/)
    expect(r2.reply.candidates[0]!.why).toMatch(/식 소리/)
  })
  it('둘이 함께 날 때 800Hz: 둘 다 후보 + 겹침', () => {
    const st = storeWith({ fm: gen(n, fmWave(1000, 200, 0.6)), ring: gen(n, ringWave(1000, 200)) })
    const r = selectAudio(st, W(4000, 40000, { fMin: 750, fMax: 850 }), rules(kinds))
    ok(r)
    expect(r.reply.candidates.length).toBe(2); expect(r.reply.ambiguous).toMatch(/겹쳐요/)
  })
  it('목소리별 탭 없이 들린 소리만: 가설(HYPOTHESIS)만, 몫 없음 — 관찰한 분해와 구분', () => {
    const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
    const mix = gen(n, (i) => fmV[i]! + ring[i]!)
    st.chunk(TAP_HEARD, 0, mix, n, {})
    st.control({ frame: 0, fm: new Map([['fm', { active: true, carrier: 1000, modFreq: 200, index: 0.6, depth: 120 }]]), expr: new Map([['ring', { source: 'sin(2*pi*1000*t)*sin(2*pi*200*t)', x: 0, level: 0.5 }]]), audible: ['fm', 'ring'], volume: 0.2 })
    const r = selectAudio(st, W(4000, 40000, { fMin: 1150, fMax: 1250 }), rules(kinds))
    ok(r)
    expect(r.reply.candidates.every((c) => c.evidence === 'HYPOTHESIS' && c.weight === undefined)).toBe(true)
    expect(r.reply.ambiguous).toMatch(/FM·링/)
    expect(r.notes.join(' ')).toMatch(/관찰한 분해가 아니에요/)
  })
})

describe('잡음', () => {
  const rnd = lcg(7)
  const noise = gen(48000, () => 0.3 * rnd()), tone = gen(48000, sine(3000, 0.3))
  const st = storeWith({ noise, tone })
  it('3000Hz 근처는 음(tone), 500~1500Hz는 잡음, 전체는 겹침', () => {
    const t = selectAudio(st, W(8000, 40000, { fMin: 2950, fMax: 3050 }), rules({}))
    const z = selectAudio(st, W(8000, 40000, { fMin: 500, fMax: 1500 }), rules({}))
    const all = selectAudio(st, W(8000, 40000), rules({}))
    ok(t); ok(z); ok(all)
    expect(weightOf(t, 'tone')).toBeGreaterThan(0.8)
    expect(weightOf(z, 'noise')).toBeGreaterThan(0.97)
    expect(all.reply.ambiguous).toMatch(/겹쳐요/)
  })
})

describe('소리 없음 · 끊긴 원천 · 끊긴 기록', () => {
  it('조용한 목소리는 후보가 아니고 그렇다고 적음 · 전부 조용하면 unknown(무음)', () => {
    const st = storeWith({ quiet: new Float32Array(48000), loud: gen(48000, sine(500)) })
    const r = selectAudio(st, W(5000, 20000), rules({}))
    ok(r)
    expect(r.reply.candidates.map((c) => c.nodeId)).toEqual(['loud'])
    expect(r.notes.join(' ')).toMatch(/조용한 목소리: 목소리 quiet/)
    const silent = selectAudio(storeWith({ quiet: new Float32Array(48000) }), W(5000, 20000), rules({}))
    ok(silent)
    expect(silent.reply.candidates).toEqual([]); expect(silent.reply.unknown).toMatch(/무음/)
  })
  it('기록이 빈 곳(덩어리가 안 옴)은 끊김으로 — 0을 소리라고 하지 않음 · 통째로 빈 구간은 unknown', () => {
    const st = storeWith({ a: gen(48000, sine(500)) }, 0, { chunks: [1000], skip: [20000, 30000] })
    const part = selectAudio(st, W(15000, 25000), rules({}))
    ok(part)
    expect(part.gaps.some((g) => g.from === 20000 && g.to === 25000)).toBe(true)
    expect(part.reply.candidates[0]!.why).toMatch(/기록 50%만/)
    const none = selectAudio(st, W(21000, 29000), rules({}))
    ok(none); expect(none.reply.unknown).toMatch(/끊겼/)
  })
  it('입력 연결이 없던 덩어리 = 소리 원천 끊김으로 표시', () => {
    const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
    st.chunk('a', 0, gen(4096, sine(500)), 4096, {}); st.chunk('a', 4096, new Float32Array(4096), 4096, { disconnected: true })
    st.chunk('b', 0, gen(8192, sine(900)), 8192, {})
    const r = selectAudio(st, W(0, 8192), rules({}))
    ok(r)
    expect(r.gaps.some((g) => /입력 연결 없음/.test(g.why) && g.from === 4096)).toBe(true)
    expect(r.voices.find((v) => v.id === 'a')!.disconnected).toBe(true)
  })
})

describe('템포가 바뀌어도: 샘플 번호로 고르고 결과 시계는 잰 대응으로만', () => {
  it('간격이 줄어드는 클릭들(점점 빨라짐)을 모두 정확한 샘플에서 찾는다', () => {
    const clicks = [2000, 11000, 18000, 23000, 26000, 28000]
    const a = gen(32000, (i) => (clicks.some((c) => i >= c && i < c + 2) ? 0.7 : 0))
    const st = storeWith({ a }, 0)
    const r = selectAudio(st, W(0, 32000), rules({}))
    expect(r.events.map((e) => e.frame)).toEqual(clicks)
  })
  it('결과 시계가 중간에 반 빠르기로 바뀌어도 샘플→결과 시각은 짝 사이 직선 + 불확실(간격/2 + GLIDE)', () => {
    const st = storeWith({ a: gen(96000, sine(300)) }, 0)
    // 0.5초마다 짝: 결과 시계 0, 0.5, 1.0(1배) → 1.25, 1.5(반 빠르기)
    const pairs = [[0, 0], [24000, 0.5], [48000, 1.0], [72000, 1.25], [96000, 1.5]] as const
    for (const [frame, resultT] of pairs) st.control({ frame, resultT, fm: new Map(), expr: new Map(), audible: [], volume: 0.2 })
    const a = st.resultTimeAt(36000)!, b = st.resultTimeAt(84000)!
    expect(a.t).toBeCloseTo(0.75, 6); expect(b.t).toBeCloseTo(1.375, 6)
    expect(a.uncertainty).toBeCloseTo(0.25 + 0.03, 6)
    const r = selectAudio(st, W(36000, 84000), rules({}))
    expect(r.resultTime!.from).toBeCloseTo(0.75, 6); expect(r.resultTime!.to).toBeCloseTo(1.375, 6)
    expect(r.window.startSample).toBe(36000) // 고른 것은 샘플 그대로(결과 시계로 바꿔 다시 잡지 않음)
  })
})

describe('장치 suspended · 다른 시계 · 지나간 구간', () => {
  it('멈춘 뒤 구간은 unknown(멈춤 이유) · 멈추기 전 구간은 그대로 답 + 알림', () => {
    const st = storeWith({ a: gen(24000, sine(500)) }, 0, { device: 'suspended' })
    const after = selectAudio(st, W(25000, 30000), rules({}))
    ok(after); expect(after.reply.unknown).toMatch(/suspended/)
    const before = selectAudio(st, W(4000, 20000), rules({}))
    ok(before); expect(before.reply.candidates.map((c) => c.nodeId)).toEqual(['a'])
    expect(before.notes.join(' ')).toMatch(/suspended/)
  })
  it('다른 소리 시계 · 고리 버퍼에서 지나간 구간 · 아직 안 온 구간은 이유와 함께 unknown', () => {
    const st = storeWith({ a: gen(48000, sine(500)) }, 0)
    for (const [w, why] of [[{ ...W(0, 100), clockId: 'app-audio:other' }, /다른 소리 시계/], [W(60000, 61000), /아직 오지 않은/]] as const) {
      const r = selectAudio(st, w, rules({})); ok(r); expect(r.reply.unknown).toMatch(why)
    }
    const ring = new PcmRing(1000)
    ring.push(0, new Float32Array(3000).fill(0.5), 3000)
    expect(ring.start).toBe(2000) // 앞 2000은 덮어씀
    const old = new AudioTapStore(1000 / SR); old.context(CLOCK, SR); old.device('running')
    old.chunk('a', 0, gen(3000, sine(500)), 3000, {})
    const r = selectAudio(old, W(0, 1500), rules({})); ok(r); expect(r.reply.unknown).toMatch(/덮어쓴/)
  })
})

describe('탭 처리기(TAP_WORKLET 원문, 가짜 AudioWorkletGlobalScope)', () => {
  type Msg = { frame: number; n: number; data: Float32Array | null; dropped: number; disconnected: boolean }
  function tap(opts: { chunk: number; pool: number; on?: boolean }) {
    const scope = { currentFrame: 0 }, posted: Msg[] = []
    let Cls: (new (o: unknown) => { port: { onmessage: (m: { data: unknown }) => void }; process(i: Float32Array[][], o: Float32Array[][]): boolean }) | undefined
    class Base { port = { onmessage: null as unknown, postMessage: (m: Msg) => { posted.push(m) } } }
    // 시험에서만 원문을 함수로 올린다(앱은 AudioWorklet.addModule). currentFrame은 소리 스레드 전역 → with로 바꿀 수 있게
    new Function('scope', 'registerProcessor', 'AudioWorkletProcessor', `with (scope) { ${TAP_WORKLET} }`)(scope, (_: string, c: typeof Cls) => { Cls = c }, Base)
    const proc = new Cls!({ processorOptions: { on: true, ...opts } })
    return { proc, scope, posted }
  }
  it('그대로 지나감 · 블록 길이 96(128 아님)에도 덩어리 샘플 번호 = currentFrame · 돌려받은 덩어리를 다시 씀', () => {
    const { proc, scope, posted } = tap({ chunk: 256, pool: 2 })
    const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
    const src = gen(96 * 40, sine(700, 0.5)); src[1234 - 777] = 0.99 // 샘플 1234에 표시(src[0] = 샘플 777)
    for (let b = 0; b < 40; b++) {
      scope.currentFrame = 777 + b * 96
      const inp = src.subarray(b * 96, b * 96 + 96), out = new Float32Array(96)
      proc.process([[inp]], [[out]])
      expect([...out]).toEqual([...inp]) // 소리는 바뀌지 않음
      while (posted.length) { const m = posted.shift()!; st.chunk('a', m.frame, m.data!, m.n, { dropped: m.dropped }); proc.port.onmessage({ data: { give: m.data } }) }
    }
    const ring = st.rings.get('a')!
    expect(ring.start).toBe(777); expect(ring.dropped).toBe(0)
    expect(ring.read(1234, 1235).pcm[0]).toBeCloseTo(0.99, 6)
  })
  it('메인이 덩어리를 안 돌려주면(늦음) 버리고 센다 → 끊김으로 보임(0으로 채워 소리라 하지 않음)', () => {
    const { proc, scope, posted } = tap({ chunk: 128, pool: 2 })
    for (let b = 0; b < 8; b++) { scope.currentFrame = b * 64; proc.process([[gen(64, sine(500))]], [[new Float32Array(64)]]) }
    // 덩어리 2개(=256샘플) + 덩어리가 떨어진 **그 순간** 버린 수만 알림(64) + 덩어리 하나만큼(128) 쌓였을 때 또 알림 — 덩어리가 끝내 안 돌아와도 버린 수가 0으로 남지 않음
    expect(posted.map((m) => [m.n, m.dropped])).toEqual([[128, 0], [128, 0], [0, 64], [0, 128]])
    expect(posted[2]!.data).toBeNull()
    const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
    for (const m of posted) st.chunk('a', m.frame, m.data ?? new Float32Array(0), m.n, { dropped: m.dropped })
    expect(st.rings.get('a')!.dropped).toBe(192) // 덩어리를 하나도 돌려주지 않은 상태에서도 이미 셈
    proc.port.onmessage({ data: { give: posted[0]!.data } })
    scope.currentFrame = 512; proc.process([[gen(64, sine(500))]], [[new Float32Array(64)]])
    scope.currentFrame = 576; proc.process([[gen(64, sine(500))]], [[new Float32Array(64)]])
    const m = posted[4]!
    expect(m.frame).toBe(512); expect(m.dropped).toBe(64) // 아직 안 알린 나머지는 다음 덩어리에 — 합 256 = 실제로 버린 샘플
    expect(posted.reduce((n, x) => n + x.dropped, 0)).toBe(256)
    st.chunk('a', m.frame, m.data!, m.n, { dropped: m.dropped })
    const r = selectAudio(st, W(0, 640), rules({}))
    expect(r.gaps.some((g) => g.from === 256 && g.to === 512 && /넘쳐 버린 샘플 256/.test(g.why))).toBe(true)
  })
  it('버리는 중에 꺼지면(on:false) 아직 안 알린 버린 수를 알리고 멈춤 — 끝까지 0으로 남지 않음', () => {
    const { proc, scope, posted } = tap({ chunk: 128, pool: 1 })
    for (let b = 0; b < 3; b++) { scope.currentFrame = b * 64; proc.process([[gen(64, sine(500))]], [[new Float32Array(64)]]) }
    expect(posted.reduce((n, x) => n + x.dropped, 0)).toBe(64) // 덩어리 1개 + 버리기 시작 알림 64
    scope.currentFrame = 192; proc.process([[gen(64, sine(500))]], [[new Float32Array(64)]]) // 64 더 버림(아직 덩어리 하나만큼 안 됨 → 알림 대기)
    proc.port.onmessage({ data: { on: false } })
    expect(posted.reduce((n, x) => n + x.dropped, 0)).toBe(128)
  })
  it('블록이 건너뛰면 덩어리를 끊어 보냄 · 입력 연결 없음 = disconnected · 꺼지면 보내지 않음', () => {
    const { proc, scope, posted } = tap({ chunk: 1024, pool: 4 })
    scope.currentFrame = 0; proc.process([[gen(128, sine(500))]], [[new Float32Array(128)]])
    scope.currentFrame = 1000; proc.process([[]], [[new Float32Array(128)]]) // 건너뜀 + 연결 없음
    expect(posted.length).toBe(1); expect(posted[0]!.frame).toBe(0); expect(posted[0]!.n).toBe(128)
    proc.port.onmessage({ data: { on: false } })
    scope.currentFrame = 1128; proc.process([[gen(128, sine(500))]], [[new Float32Array(128)]])
    expect(posted.length).toBe(1)
    proc.port.onmessage({ data: { on: true } })
    for (let b = 0; b < 8; b++) { scope.currentFrame = 2000 + b * 128; proc.process([[]], [[new Float32Array(128)]]) }
    expect(posted.at(-1)!.disconnected).toBe(true)
  })
})

describe('규칙 열기 · 뜯기 · 다른 소리에 잇기(기존 cut/꽂기/잇기 그대로)', () => {
  // 원래 작품 A(seed): 바람 → Mapper → FM(node-audio-fm) → 결과 소리
  const A = createSeedProject()
  const fmEnvelope = gen(48000, (i) => (0.2 + 0.8 * (i / 48000)) * fmWave(220, 220, 2)(i)) // 점점 커지는 FM
  function torn() {
    const st = storeWith({ 'node-audio-fm': fmEnvelope }, 0)
    st.control({ frame: 0, resultT: 3, fm: new Map([['node-audio-fm', { active: true, carrier: 220, modFreq: 220, index: 2, depth: 440 }]]), expr: new Map(), audible: ['node-audio-fm'], volume: 0.2 })
    st.control({ frame: 24000, resultT: 3.5, fm: new Map([['node-audio-fm', { active: true, carrier: 220, modFreq: 220, index: 2.4, depth: 528 }]]), expr: new Map(), audible: ['node-audio-fm'], volume: 0.2 })
    st.control({ frame: 48000, resultT: 4, fm: new Map([['node-audio-fm', { active: true, carrier: 220, modFreq: 220, index: 2.2, depth: 484 }]]), expr: new Map(), audible: ['node-audio-fm'], volume: 0.2 })
    const sel = selectAudio(st, W(4800, 43200), (id) => voiceRule(A, id))
    return { st, sel }
  }
  it('후보 = 그 소리 노드, 규칙 = 위쪽 실제 노드(Mapper·바람) + 그때 실제 FM 값', () => {
    const { sel } = torn()
    ok(sel)
    const c = sel.reply.candidates[0]!
    expect(c.nodeId).toBe('node-audio-fm'); expect(c.weight).toBeCloseTo(1, 6)
    expect(c.why).toMatch(/변조 지수 2\.00~2\.40/)
    const rule = voiceRule(A, 'node-audio-fm')
    expect(rule.kind).toBe('fm'); expect(rule.upstream.map((u) => u.nodeId)).toEqual(['node-sensor-noise', 'node-mapper'])
    expect(voiceRule(A, 'gone').exists).toBe(false)
  })
  it('뜯기 = 라이브러리 항목(규칙 JSON·Closure·그 구간 실제 세기 곡선) — 저장·다시 읽어도 남음, 원본 작품은 그대로', () => {
    const { st, sel } = torn()
    const before = JSON.stringify(A)
    const t = audioTearItem(A, 5, st, sel, 'node-audio-fm', new Date(2026, 10, 9, 10, 0))
    if ('error' in t) throw new Error(t.error)
    expect(JSON.stringify(A)).toBe(before)
    const o = t.item.object!
    expect(o.ruleNodeIds.sort()).toEqual(['node-audio-fm', 'node-mapper', 'node-sensor-noise'])
    expect(o.closure!.lineage.revision).toBe(5)
    expect(t.item.record.speed.length).toBeGreaterThan(50)
    const sp = t.item.record.speed
    expect(sp[sp.length - 1]!).toBeGreaterThan(sp[0]! * 2) // 점점 커진 소리 = 실제 세기 곡선
    expect(t.item.record.t[0]).toBeCloseTo(3.1, 3) // 결과 시계로 잰 대응(샘플 4800 = 3초 + 0.1초)
    expect(t.item.media.join(' ')).toMatch(/샘플 4800–43200/)
    const mem = new Map<string, string>(), storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    const w = writeLibrary(storage, { ...emptyLibrary(), items: [t.item] }); expect(w.ok).toBe(true)
    const back = readLibrary(storage).items[0]!
    expect(back.object!.ruleJson).toBe(o.ruleJson); expect(back.media).toEqual(t.item.media)
  })
  it('다른 작품 B의 소리에 잇기 ①: 세기 곡선을 B의 FM에 꽂으면 B의 변조 지수가 그 곡선대로 바뀜', () => {
    const { st, sel } = torn()
    const t = audioTearItem(A, 5, st, sel, 'node-audio-fm'); if ('error' in t) throw new Error(t.error)
    const B = createSeedProject()
    const plug = buildMotionPlug(B, t.item, { fragment: 'frag-aud', shape: 'unused', edge: 'e-aud' }, 'node-audio-fm')
    const r = executeTransaction({ document: B, revision: 0 }, { id: 'p', label: '꽂기', origin: 'user', ops: plug.ops })
    if (!r.ok) throw new Error(r.error.message)
    const B2 = r.state.document
    const f = [0, 0.3, 0.6].map((tt) => plugFactor(B2, 'node-audio-fm', tt))
    expect(new Set(f.map((x) => x.toFixed(3))).size).toBeGreaterThan(1) // 시간에 따라 변함
    expect(f[2]!).toBeGreaterThan(f[0]!) // 커지는 소리 → 커지는 배율
    expect(fmSettingsFor(B2, 'node-audio-fm', 1, f[2]!).index).toBeGreaterThan(fmSettingsFor(B2, 'node-audio-fm', 1, f[0]!).index)
  })
  it('다른 작품 B의 소리에 잇기 ②: 뜯은 규칙(Mapper 출력)을 B의 식 소리 x에 이으면 x가 0에서 움직임', () => {
    const { st, sel } = torn()
    const t = audioTearItem(A, 5, st, sel, 'node-audio-fm'); if ('error' in t) throw new Error(t.error)
    const add = executeTransaction({ document: createSeedProject(), revision: 0 }, { id: 'v', label: '식 소리', origin: 'user', ops: [
      { type: 'node.add', args: { node: exprVoiceNode('v1'), position: { x: 0, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-v1', source: { nodeId: 'v1', portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
    ] })
    if (!add.ok) throw new Error(add.error.message)
    const B = add.state.document
    expect(exprVoices(B, 1).voices.get('v1')!.x).toBe(0)
    const outlet = fragmentOutlets(t.item.object!.ruleJson).find((o) => o.nodeId === 'node-mapper')!
    const asm = buildAssembly(B, t.item.object!.ruleJson, {}, t.item.object!.closure!, { outlets: { [`${outlet.nodeId}.${outlet.portId}`]: { nodeId: 'v1', portId: 'in' } } }, 'aud', [])
    const xs = [0.5, 1, 2, 3].map((tt) => exprVoices(asm.after, tt).voices.get('v1')!.x)
    expect(xs.some((x) => Math.abs(x) > 1e-6)).toBe(true)
  })
  it('지워진 노드·기록 없는 목소리는 뜯지 않고 이유', () => {
    const { st, sel } = torn()
    expect(audioTearItem(A, 5, st, sel, 'nobody')).toEqual({ error: '이 목소리의 기록이 없어요' })
    const B = createSeedProject(); delete (B.composition.nodes as Record<string, unknown>)['node-audio-fm']
    expect('error' in audioTearItem(B, 5, st, sel, 'node-audio-fm')).toBe(true)
  })
})

describe('도우미', () => {
  it('transients: 지속음·잡음 바닥에서는 거짓 변화 없음', () => {
    expect(transients(gen(8192, sine(300)), 0, 'a')).toEqual([])
    const rnd = lcg(3); expect(transients(gen(8192, () => 0.2 * rnd()), 0, 'a')).toEqual([])
  })
  it('bandEnvelope: 대역 밖 소리는 세기 0에 가깝다', () => {
    const e = bandEnvelope(gen(48000, sine(3000)), SR, 200, 600)
    expect(Math.max(...e.rms)).toBeLessThan(0.01)
    const all = bandEnvelope(gen(48000, sine(3000)), SR)
    expect(all.rms[10]!).toBeCloseTo(0.5 / Math.SQRT2, 2)
  })
})
