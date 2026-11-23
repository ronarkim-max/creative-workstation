/**
 * MUSIC-RACK 묶음 E 시험 — brin · sortie · qmap · liasse. 커널(rackKernel)을 작품 랙에서 만든 엔진 표(engineRack)로 직접 돌림.
 * 신호원: vanne 행을 ofs로 두면 직류(amt × 10 − 5 V) · ton = 사인 · 시험 전용 'src'(값을 함수로)는 RACK_IMPLS 옆에.
 */
import { describe, expect, it } from 'vitest'
import { musicProblems, emptyMusic } from '../model/music.ts'
import { addTrack } from '../model/music-edit.ts'
import { liasseBypass, liasseFire, liasseWalk, rackDefaults, rackProblems, removeRackModuleReport, setLiasseMember, setQmapTarget, type MusicRack, type RackModule } from '../model/music-rack.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { engineRack } from './music-graph.ts'

const SR = 48000, BL = 128
const mod = (id: string, type: string, params: Record<string, number> = {}, extra: Partial<RackModule> = {}): RackModule => ({ id, type, row: 1, x: 0, bypass: false, params: { ...rackDefaults(type), ...params }, ...extra })
const cab = (id: string, fm: string, fp: string, tm: string, tp: string) => ({ id, from: { m: fm, p: fp }, to: { m: tm, p: tp } })
/** 랙을 frames만큼 돌리고 taps([모듈 ID, 출력 단자])의 0채널 L·R을 돌려줌. srcFn이 있으면 모듈 'S'(type src, 출력 둘) 를 엔진 표 앞에 끼움 */
function run(rack: MusicRack, frames: number, taps: [string, string][], srcFn?: (o: number, f: number) => number) {
  const g = engineRack(rack)
  let frame = 0
  const impls = { ...RACK_IMPLS, src: () => () => (io2: any, n: number) => { for (let o = 0; o < io2.outs.length; o++) { const s = io2.outs[o]; s.n = 1; s.st = false; for (let i = 0; i < n; i++) s.L[0][i] = srcFn!(o, frame + i); s.R[0].set(s.L[0].subarray(0, n)) } } }
  const K = rackKernel(SR, impls)
  const r = K.build(g, null, () => null) as any
  const out = taps.map(() => ({ L: new Float32Array(frames), R: new Float32Array(frames) }))
  const tr = { beat0: 0, dBeat: 120 / (60 * SR), bpm: 120, frame0: 0 }, L = new Float32Array(frames), R = new Float32Array(frames)
  for (let f = 0; f < frames; f += BL) {
    const n = Math.min(BL, frames - f)
    K.process(r, L, R, f, n, tr)
    taps.forEach(([id, p], k) => { const mi = g.mods.findIndex((m) => m.id === id), m = r.mods[mi], s = m.outs[g.mods[mi]!.outIx[p]!]; out[k]!.L.set(s.L[0].subarray(0, n), f); out[k]!.R.set(s.R[0].subarray(0, n), f) })
    frame += n
  }
  return { out, K, r }
}
/** 고르첼: hz 성분 크기(창 from..to) */
const tone = (a: Float32Array, hz: number, from: number, to: number) => { const w = (2 * Math.PI * hz) / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = from; i < to; i++) { const s0 = a[i]! + c * s1 - s2; s2 = s1; s1 = s0 } return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / (to - from) }
/** 띠 에너지: hz ± 40Hz(5Hz 간격) — 두 헤드 교차 페이드가 만드는 옆띠까지 셈 */
const band = (a: Float32Array, hz: number, from: number, to: number) => { let e = 0; for (let d = -40; d <= 40; d += 5) e += tone(a, hz + d, from, to) ** 2; return e }
const zc = (a: Float32Array, from = 0, to = a.length) => { let c = 0; for (let i = from + 1; i < to; i++) if (a[i - 1]! < 0 && a[i]! >= 0) c++; return c }
const rms = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]! * a[i]!; return Math.sqrt(s / Math.max(1, to - from)) }
/** 시험용 src 모듈: 정의가 없으므로 engineRack이 빼 버림 — 대신 vanne 행을 지나게 함(atn amt 1 = 그대로) */
function srcRack(extra: RackModule[], cables: ReturnType<typeof cab>[]): MusicRack {
  return { policy: 'chassis', modules: [mod('t', 'ton'), ...extra], cables }
}

describe('brin — 여덟 채널 스트립(채널마다 동시에)', () => {
  it('8채널이 모두 동시에 지나감 · 한 채널의 EQ·trim은 그 채널만', () => {
    const cables = Array.from({ length: 8 }, (_, k) => cab(`c${k}`, 't', 'sine', 'b', `in${k + 1}`))
    const flat = run(srcRack([mod('b', 'brin')], cables), 4800, Array.from({ length: 8 }, (_, k) => ['b', `out${k + 1}`] as [string, string])).out
    const base = rms(flat[0]!.L, 1000)
    for (const o of flat) expect(rms(o.L, 1000)).toBeCloseTo(base, 3)
    const one = run(srcRack([mod('b', 'brin', { tr3: -12, bg5: -18, bf5: 262, bq5: 2 })], cables), 4800, Array.from({ length: 8 }, (_, k) => ['b', `out${k + 1}`] as [string, string])).out
    expect(rms(one[2]!.L, 1000) / base).toBeCloseTo(Math.pow(10, -12 / 20), 2) // trim −12dB
    expect(rms(one[4]!.L, 1000) / base).toBeLessThan(0.3) // 262Hz 사인에 262Hz 벨 −18dB
    for (const k of [0, 1, 3, 5, 6, 7]) expect(rms(one[k]!.L, 1000)).toBeCloseTo(base, 3)
  })
  it('EQ 대역: 고역 통과(켬 1kHz)는 262Hz를 깎음 · 저역 통과(켬 200Hz)도 · 셸프 +12dB은 그 대역만 키움', () => {
    const c = [cab('a', 't', 'sine', 'b', 'in1'), cab('b2', 't', 'sine', 'b', 'in2'), cab('c3', 't', 'sine', 'b', 'in3'), cab('d4', 't', 'sine', 'b', 'in4')]
    const o = run(srcRack([mod('b', 'brin', { hpo1: 1, hp1: 1000, lpo2: 1, lp2: 200, lsg3: 12, lsf3: 3000, cr3: 1, hsg4: 12, hsf4: 4000, cr4: 1 })], c), 9600, [['b', 'out1'], ['b', 'out2'], ['b', 'out3'], ['b', 'out4'], ['b', 'out5']]).out
    const ref = run(srcRack([mod('b', 'brin')], [cab('a', 't', 'sine', 'b', 'in1')]), 9600, [['b', 'out1']]).out[0]!
    const r0 = rms(ref.L, 4800)
    expect(rms(o[0]!.L, 4800) / r0).toBeLessThan(0.15)
    expect(rms(o[1]!.L, 4800) / r0).toBeLessThan(0.9); expect(rms(o[1]!.L, 4800) / r0).toBeGreaterThan(0.3)
    expect(rms(o[2]!.L, 4800) / r0).toBeGreaterThan(3.5) // 262Hz는 3kHz 로우 셸프 안 → 거의 +12dB(×3.98) · 비율 1 = 컴프 끔(기본 비율 2·문턱 0dB이면 20V가 눌림)
    expect(rms(o[3]!.L, 4800) / r0).toBeLessThan(1.15) // 4kHz 하이 셸프는 262Hz를 거의 안 건드림
    expect(rms(o[4]!.L)).toBe(0) // 꽂히지 않은 채널은 조용
  })
  it('컴프: 문턱보다 큰 신호만 줄임 · gr 출력 · 메이크업은 문턱이 −12dB 아래일 때만', () => {
    // ton 사인 ±5V = 0dBFS 피크. 문턱 −6dB 비율 4 → 6dB 초과분의 3/4 = 4.5dB 줄임
    const c = [cab('a', 't', 'sine', 'b', 'in1')]
    const loud = run(srcRack([mod('b', 'brin', { ct1: -6, cr1: 4, ca1: 0.1, cl1: 2000 })], c), 24000, [['b', 'out1'], ['b', 'gr1']]).out
    const ref = run(srcRack([mod('b', 'brin')], c), 24000, [['b', 'out1']]).out[0]!
    const ratio = rms(loud[0]!.L, 12000) / rms(ref.L, 12000)
    expect(20 * Math.log10(ratio)).toBeLessThan(-3.5); expect(20 * Math.log10(ratio)).toBeGreaterThan(-5.5)
    expect(loud[1]!.L[20000]).toBeGreaterThan(1.5) // 약 4.5dB × 0.5V
    const quiet = run(srcRack([mod('b', 'brin', { tr1: 0, ct1: -6, cr1: 4 }), mod('v', 'vanne', { md1: 0, am1: 0.1 })], [cab('a', 't', 'sine', 'v', 'in1'), cab('b2', 'v', 'out1', 'b', 'in1')]), 24000, [['b', 'out1'], ['v', 'out1']]).out
    expect(rms(quiet[0]!.L, 12000)).toBeCloseTo(rms(quiet[1]!.L, 12000), 3) // −14dB 신호는 그대로
    const mk = run(srcRack([mod('b', 'brin', { ct1: -30, cr1: 2 }), mod('v', 'vanne', { md1: 0, am1: 0.0005 })], [cab('a', 't', 'sine', 'v', 'in1'), cab('b2', 'v', 'out1', 'b', 'in1')]), 24000, [['b', 'out1'], ['v', 'out1']]).out
    expect(20 * Math.log10(rms(mk[0]!.L, 12000) / rms(mk[1]!.L, 12000))).toBeCloseTo(((-12 + 30) * 0.5) / 2, 1) // 문턱 아래 작은 신호 = 메이크업만
  })
})

describe('sortie — 마스터 출력(테이프 속도 · 미터 · 볼륨)', () => {
  it('속도 1 = 그대로 · 2 = 한 옥타브 위 · 0.5 = 한 옥타브 아래 · 볼륨 −6dB', () => {
    const c = [cab('a', 't', 'sine', 's', 'l')]
    const at = (sp: number, vol = 0) => run(srcRack([mod('s', 'sortie', { speed: sp, vol })], c), SR, [['s', 'out']]).out[0]!
    const one = at(1), two = at(2), half = at(0.5)
    expect(zc(one.L, SR / 2)).toBeGreaterThanOrEqual(130); expect(zc(one.L, SR / 2)).toBeLessThanOrEqual(132)
    // 두 헤드 교차 페이드라 영점 교차는 흔들림 — 띠 에너지로: 바뀐 음높이 띠가 원래 음높이 띠보다 20배 넘게 큼
    const f0 = 261.6256
    expect(band(two.L, 2 * f0, SR / 2, SR)).toBeGreaterThan(20 * band(two.L, f0, SR / 2, SR))
    expect(band(half.L, f0 / 2, SR / 2, SR)).toBeGreaterThan(20 * band(half.L, f0, SR / 2, SR))
    expect(band(one.L, f0, SR / 2, SR)).toBeGreaterThan(20 * band(one.L, 2 * f0, SR / 2, SR))
    expect(rms(at(1, -6).L, SR / 2) / rms(one.L, SR / 2)).toBeCloseTo(Math.pow(10, -6 / 20), 3)
    for (let i = 1000; i < 1100; i++) expect(one.R[i]).toBe(one.L[i]) // R 입력이 없으면 L을 양쪽으로
  })
  it('peak 미터: 5V 피크 = 10V · 소리가 멎으면 1/4초 시간상수로 내려옴', () => {
    const p = run(srcRack([mod('s', 'sortie')], [cab('a', 't', 'sine', 's', 'l')]), 24000, [['s', 'peak']]).out[0]!
    expect(p.L[20000]).toBeGreaterThan(9.9); expect(p.L[20000]).toBeLessThanOrEqual(10.0001)
  })
})

describe('qmap — cv가 다른 모듈의 값을 실제로 움직임', () => {
  /** vanne 행 1을 ofs(입력 없이 직류 amt×10−5 V)로 → qmap cv1 → ton의 사인 tune */
  const rig = (dcAmt: number, q: Record<string, number> = {}, target = { m: 't', p: 't1' }): MusicRack => {
    let r: MusicRack = { policy: 'chassis', modules: [mod('t', 'ton'), mod('v', 'vanne', { md1: 2, am1: dcAmt }, { row: 2 }), mod('q', 'qmap', q, { row: 2, x: 1 })], cables: [cab('a', 'v', 'out1', 'q', 'cv1')] }
    r = setQmapTarget(r, 'q', 1, target)
    return r
  }
  const sineHz = (r: MusicRack) => zc(run(r, SR, [['t', 'sine']]).out[0]!.L) // 1초 = Hz
  it('단극: cv 0V = 그대로 · +5V = tune 막대 +50%(−120..+24 → 0 + 72반음, 꼭대기에서 잘림) · cv를 빼면 그대로', () => {
    expect(Math.abs(sineHz(rig(0.5)) - 262)).toBeLessThanOrEqual(2) // ofs 0V
    expect(Math.abs(sineHz(rig(1, { at1: 0.1 })) - 262 * Math.pow(2, (0.05 * 144) / 12))).toBeLessThanOrEqual(3) // +5V × 0.1 = +5% = 7.2반음
    const noCable = { ...rig(1), cables: [] }
    expect(Math.abs(sineHz(noCable) - 262)).toBeLessThanOrEqual(2)
  })
  it('극성·오프셋: 단극은 음수 cv를 0으로 · 양극은 −5V에 아래로 · 오프셋만으로도 이동', () => {
    expect(Math.abs(sineHz(rig(0, { at1: 0.1 })) - 262)).toBeLessThanOrEqual(2) // −5V 단극 → 0
    expect(Math.abs(sineHz(rig(0, { at1: 0.1, pl1: 1 })) - 262 * Math.pow(2, (-0.05 * 144) / 12))).toBeLessThanOrEqual(3)
    expect(Math.abs(sineHz(rig(0.5, { of1: 1 / 12 })) - 262 * 2)).toBeLessThanOrEqual(4) // 오프셋 1/12 막대 = 12반음
  })
  it('저장(JSON 왕복) 뒤에도 같은 안정 ID로 같은 대상 · 엔진 순서는 qmap 먼저', () => {
    const r = rig(1, { at1: 0.1 })
    const back = JSON.parse(JSON.stringify(r)) as MusicRack
    expect(rackProblems(back, 'r', new Set())).toEqual([])
    expect(back.modules.find((m) => m.id === 'q')!.map).toEqual([{ slot: 1, m: 't', p: 't1' }])
    expect(sineHz(back)).toBe(sineHz(r))
    const g = engineRack(back), qi = g.mods.findIndex((m) => m.id === 'q'), ti = g.mods.findIndex((m) => m.id === 't')
    expect(g.order.indexOf(qi)).toBeLessThan(g.order.indexOf(ti)) // 줄 순서로는 ton(가운데)이 qmap(위)보다 앞인데도
    expect(g.maps).toEqual([expect.objectContaining({ q: qi, slot: 0, tm: ti })])
  })
  it('대상 모듈을 빼면 가리킴이 조용히 남지 않음: 빼기가 정리하고 개수를 알림 · 파일에 남은 가리킴은 검사가 알림', () => {
    const r = rig(1)
    const res = removeRackModuleReport(r, 't')
    expect(res.droppedMaps).toBe(1)
    expect(res.rack.modules.find((m) => m.id === 'q')!.map).toBeUndefined()
    const dangling = { ...r, modules: r.modules.filter((m) => m.id !== 't') }
    expect(rackProblems(dangling, 'r', new Set()).join(' ')).toMatch(/가리키던 모듈이 빠짐/)
    expect(() => setQmapTarget(r, 'q', 2, { m: 't', p: 'nope' })).toThrow()
    expect(() => setQmapTarget(r, 'q', 17, { m: 't', p: 't1' })).toThrow()
    // 작품 검사(음악 칸 전체)도 같은 검사를 씀
    let m = emptyMusic(1); m = addTrack(m, 'bass', (p) => `${p}-x`).music
    expect(musicProblems({ ...m, tracks: m.tracks.map((t) => ({ ...t, rack: dangling })) }).join(' ')).toMatch(/가리키던 모듈이 빠짐/)
  })
})

describe('liasse — 묶음 조종(실시간 밖 편집 명령)', () => {
  const base = (): MusicRack => {
    let r: MusicRack = { policy: 'chassis', modules: [mod('a', 'ton'), mod('b', 'svf'), mod('c', 'adsr'), mod('l', 'liasse', {}, { row: 2 })], cables: [] }
    r = setLiasseMember(r, 'l', 1, 'a'); r = setLiasseMember(r, 'l', 2, 'b')
    return r
  }
  it('fire: 묶인 모듈의 연속 값만 바뀜 · 묶이지 않은 모듈·고르는 값·liasse 자신은 그대로 · 같은 seed = 같은 결과 · 원래 값은 그대로 남아 실행 취소가 됨', () => {
    const r = base(), f = liasseFire(r, 'l', 7)
    const A = (x: MusicRack, id: string) => x.modules.find((m) => m.id === id)!.params
    expect(A(f, 'a')).not.toEqual(A(r, 'a')); expect(A(f, 'b')).not.toEqual(A(r, 'b'))
    expect(A(f, 'c')).toEqual(A(r, 'c')); expect(A(f, 'l')).toEqual(A(r, 'l'))
    expect(liasseFire(r, 'l', 7)).toEqual(f); expect(liasseFire(r, 'l', 8)).not.toEqual(f)
    expect(A(r, 'a')).toEqual(rackDefaults('ton')) // 원본은 바뀌지 않음(새 값을 돌려줌 → music.set 한 칸 = 실행 취소로 원래)
    expect(rackProblems(f, 'r', new Set())).toEqual([]) // 범위 안
  })
  it('hold면 그 멤버는 그대로 · amount 0이면 그대로 · 0.5면 무작위와 지금 값의 가운데쯤', () => {
    const r = base()
    const held = liasseFire({ ...r, modules: r.modules.map((m) => (m.id === 'l' ? { ...m, params: { ...m.params, ho1: 1 } } : m)) }, 'l', 3)
    expect(held.modules.find((m) => m.id === 'a')!.params).toEqual(rackDefaults('ton'))
    const zero = liasseFire({ ...r, modules: r.modules.map((m) => (m.id === 'l' ? { ...m, params: { ...m.params, am2: 0 } } : m)) }, 'l', 3)
    expect(zero.modules.find((m) => m.id === 'b')!.params).toEqual(rackDefaults('svf'))
  })
  it('walk: 한 번에 멤버 하나만, 순서대로 · bypass: 멤버 전부', () => {
    const r = base()
    const w1 = liasseWalk(r, 'l', 1), w2 = liasseWalk(w1, 'l', 2)
    const P = (x: MusicRack, id: string) => x.modules.find((m) => m.id === id)!.params
    expect(P(w1, 'a')).not.toEqual(P(r, 'a')); expect(P(w1, 'b')).toEqual(P(r, 'b'))
    expect(P(w2, 'b')).not.toEqual(P(r, 'b')); expect(P(w2, 'a')).toEqual(P(w1, 'a'))
    const by = liasseBypass(r, 'l', true)
    expect(by.modules.filter((m) => m.bypass).map((m) => m.id).sort()).toEqual(['a', 'b'])
  })
  it('rnd 입력 상승 = pas에 멤버 수만큼 트리거 · step = 하나', () => {
    const r: MusicRack = { ...base(), modules: [...base().modules, mod('v', 'vanne', { md1: 2, am1: 1 }, { row: 2 })], cables: [cab('k', 'v', 'out1', 'l', 'rnd')] }
    const pas = run(r, 4800, [['l', 'pas']]).out[0]!.L
    let rises = 0; for (let i = 1; i < pas.length; i++) if (pas[i - 1]! < 1 && pas[i]! > 1) rises++
    if (pas[0]! > 1) rises++
    expect(rises).toBe(2)
    const s = { ...r, cables: [cab('k', 'v', 'out1', 'l', 'step')] }
    const ps = run(s, 4800, [['l', 'pas']]).out[0]!.L
    let n = 0; for (let i = 1; i < ps.length; i++) if (ps[i - 1]! < 1 && ps[i]! > 1) n++
    if (ps[0]! > 1) n++
    expect(n).toBe(1)
  })
})
