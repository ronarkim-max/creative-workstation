import { describe, expect, it } from 'vitest'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { GeoScheduler, colMajor, frameAtSeconds, invert4, mul4, sampleTracks, timePreview, trackValue, withGeometry, type GeoJob, type RtTrack } from './blend-rt-time.ts'

const T = (x: number): number[] => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] // 행 우선 이동
const mesh = (object: string, tag = 0, matrix?: number[]): EvaluatedMesh => ({ object, positions: [tag, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], ...(matrix ? { xform: { location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], mode: 'XYZ', matrix, basis: [] } } : {}) })

/** 손으로 푸는 가짜 평가(약속을 시험이 끝냄) */
function rig(o: { ahead?: number; capacity?: number } = {}) {
  const jobs: { job: GeoJob; done: (m: EvaluatedMesh[] | null) => void }[] = []
  let clock = 0
  const s = new GeoScheduler({ evaluate: (job) => new Promise((done) => jobs.push({ job, done })), now: () => clock, ...o })
  const finish = async (ms = 10) => { const j = jobs.shift()!; clock += ms; j.done([mesh('Tree', j.job.frame)]); await Promise.resolve(); await Promise.resolve(); return j.job }
  return { s, jobs, finish }
}

describe('RT-VIEW-01 RT3 트랙 표본(지어낸 보간 없음)', () => {
  it('프레임 = 시작 + 반올림(초 × fps) · 그 프레임 값 그대로 · 구간 밖은 끝 값', () => {
    expect(frameAtSeconds(1.02, 24, 1)).toBe(25)
    expect(frameAtSeconds(-3, 24, 1)).toBe(1)
    const t: RtTrack = { target: 'Key', path: 'energy', frames: [10, 12], values: [100, 200, 300] }
    expect(trackValue(t, 11)).toEqual([200])
    expect(trackValue(t, 11.4)).toEqual([200]) // 사이 값을 지어내지 않음
    expect(trackValue(t, 3)).toEqual([100]); expect(trackValue(t, 99)).toEqual([300])
    expect(trackValue({ ...t, values: [1, 2] }, 11)).toBeNull() // 모양이 틀리면 버림
  })
  it('행렬·빛·재질·세계·지오메트리 표시를 갈래마다', () => {
    const s = sampleTracks([
      { target: 'Rock', path: 'matrix', frames: [1, 2], values: [...T(3), ...T(4)] },
      { target: 'Key', path: 'color', frames: [1, 2], values: [1, 0, 0, 0, 1, 0] },
      { target: 'Glass', path: 'material:Glass:roughness', frames: [1, 2], values: [0.1, 0.2] },
      { target: 'World', path: 'world:strength', frames: [1, 2], values: [0.5, 0.7] },
      { target: 'Brine', path: 'geometry', frames: [1, 2], values: [] },
    ], 2)
    expect(s.matrices.get('Rock')![3]).toBe(4)
    expect(s.color.get('Key')).toEqual([0, 1, 0])
    expect(s.materials.get('Glass')).toEqual({ roughness: 0.2 })
    expect(s.world.strength).toBe(0.7)
    expect(s.geometry).toEqual(['Brine'])
  })
  it('시간 미리보기 = 지금 세계 행렬 · 평가 때 세계 행렬⁻¹(열 우선) · 같으면 빠짐 · 변환 모르는 메시는 그대로', () => {
    const s = sampleTracks([{ target: 'Rock', path: 'matrix', frames: [1, 1], values: T(5) }, { target: 'Same', path: 'matrix', frames: [1, 1], values: T(1) }, { target: 'Bare', path: 'matrix', frames: [1, 1], values: T(9) }], 1)
    const p = timePreview([mesh('Rock', 0, T(3)), mesh('Same', 0, T(1)), mesh('Bare')], s)
    expect([...p.keys()]).toEqual(['Rock'])
    expect(p.get('Rock')![12]).toBeCloseTo(2) // 열 우선 이동 칸 = 5 − 3
    const R = [0, -1, 0, 1, 1, 0, 0, 2, 0, 0, 2, 3, 0, 0, 0, 1]
    const I = mul4(R, invert4(R)!); for (let i = 0; i < 16; i++) expect(I[i]).toBeCloseTo(i % 5 === 0 ? 1 : 0)
    expect(colMajor(T(7))[12]).toBe(7)
  })
  it('지오메트리 물체만 그 프레임의 메시로 바꿈 · 나머지는 같은 객체(GPU 버퍼 재사용)', () => {
    const a = mesh('Tree'), b = mesh('Rock'), g = mesh('Tree', 9)
    const out = withGeometry([a, b], [g], ['Tree'])
    expect(out[0]).toBe(g); expect(out[1]).toBe(b)
    expect(withGeometry([a, b], null, ['Tree'])).toEqual([a, b])
  })
})

describe('RT-VIEW-01 RT3 GeoScheduler', () => {
  it('늦은 것-이김: 도는 동안 쌓인 옛 프레임은 건너뛰고 마지막 것만 · 한 번에 하나', async () => {
    const { s, jobs, finish } = rig()
    s.want(10, 'k', false)
    s.want(11, 'k', false); s.want(12, 'k', false); s.want(40, 'k', false)
    expect(jobs.length).toBe(1)
    expect((await finish()).frame).toBe(10)
    expect(jobs.map((j) => j.job.frame)).toEqual([40]) // 11·12는 안 받음
    await finish()
    expect(s.pick(40, 'k')!.frame).toBe(40)
    expect(s.stats.skipped).toBeGreaterThan(0)
    expect(jobs.length).toBe(0) // 멈춰 있으면 미리 받지 않음
  })
  it('재생 중에는 앞 프레임을 정해진 수만 미리 · 그 범위(장면 끝)를 넘지 않음 · 캐시가 맞으면 다시 안 받음', async () => {
    const { s, jobs, finish } = rig({ ahead: 3 })
    s.setSpan([1, 12])
    s.want(10, 'k', true)
    const seen: number[] = []
    for (let i = 0; i < 6 && jobs.length; i++) seen.push((await finish(1)).frame)
    expect(seen).toEqual([10, 11, 12]) // 13 이상은 장면 밖
    s.want(11, 'k', true); expect(jobs.length).toBe(0) // 이미 있음
    expect(s.pick(11, 'k')!.frame).toBe(11)
    expect(s.stats.prefetched).toBe(2)
  })
  it('편집 = 줄 맨 앞: 미리 받기를 버리고 지금 프레임을 새 열쇠로 · 그사이 끝난 옛 열쇠 답은 버림(캐시 무효) · 실행 취소(같은 열쇠)는 캐시 그대로', async () => {
    const { s, jobs, finish } = rig({ ahead: 4 })
    s.want(5, 'A', true)
    await finish() // A|5
    expect(jobs[0]!.job).toMatchObject({ frame: 6, why: 'ahead' })
    s.edit('B') // 도는 중인 A|6은 버려질 것
    await finish()
    expect(s.has(6, 'A')).toBe(false); expect(s.stats.dropped).toBe(1)
    expect(jobs[0]!.job).toMatchObject({ frame: 5, key: 'B', why: 'edit' })
    await finish()
    expect(s.pick(5, 'B')!.meshes[0]!.positions[0]).toBe(5)
    // 실행 취소 → A: 받아 둔 A|5가 바로 맞음(다시 안 받음)
    s.want(5, 'A', false)
    expect(s.pick(5, 'A')!.frame).toBe(5)
    expect(jobs.map((j) => j.job.key)).toEqual(['B']) // 도는 중이던 B의 미리 받기만 — A는 새로 안 받음
    await finish(); expect(jobs.length).toBe(0); expect(s.has(6, 'B')).toBe(false) // 그 답도 버림(지금 열쇠가 아님)
  })
  it('없는 프레임은 같은 열쇠의 가장 가까운 아래(재생 방향) 것을 그 번호와 함께 · 다른 열쇠 것은 안 보임 · LRU 상한', async () => {
    const { s, finish, jobs } = rig({ capacity: 3 })
    for (const f of [1, 2, 3, 4]) { s.want(f, 'k', false); await finish() }
    expect(s.size).toBe(3); expect(s.has(1, 'k')).toBe(false) // 가장 오래 안 쓴 것부터 나감
    s.want(9, 'k', false) // 아직 안 옴
    expect(s.pick(9, 'k')!.frame).toBe(4)
    expect(s.pick(9, 'other')).toBeNull()
    expect(jobs.length).toBe(1)
  })
})

describe('RT-VIEW-01 RT3 GeoScheduler 느린 평가', () => {
  it('평가가 재생보다 느리면 지금 프레임을 쫓지 않고 답이 올 때의 프레임(평가 시간 × fps 앞)을 받음', async () => {
    const { s, jobs, finish } = rig({ ahead: 2 })
    s.fps = 24
    s.want(100, 'k', true)
    await finish(1000) // 첫 평가 1 s → 앞 = 24프레임
    expect(jobs[0]!.job).toMatchObject({ frame: 124, why: 'ahead' }) // 지금 100은 받았고 1 s 뒤 = 124
    s.want(110, 'k', true) // 재생이 감 — 110은 없음
    await finish(1000)
    expect(jobs[0]!.job.frame).not.toBe(110) // 늦을 지금 프레임을 쫓지 않음
    expect(jobs[0]!.job).toMatchObject({ why: 'ahead' })
    expect(jobs[0]!.job.frame).toBeGreaterThanOrEqual(110 + 24)
  })
})

describe('RT-GEO-SPIN-01 못 받은 지오메트리(null·실패)를 곧바로 다시 묻지 않음 — 화면 스레드가 멈추지 않게', () => {
  // PC P59 · VM TIDE-ANIM-01(20분 시간 초과): 조수정에서 GN 값을 고치면 열쇠가 바뀌어 새 트랙(지오메트리 물체 목록)이 오기 전까지 evaluate가 곧바로 null →
  // pump가 같은 일을 다시 → 마이크로태스크만 끝없이 돌아 화면 스레드가 90 s 넘게 응답 없음(Debugger.pause로 잡은 스택: next ← pump ← evaluate.then)
  it('null 답 뒤에는 마이크로태스크에서 다시 안 물음 · 시간이 지나면(later) 다시 물어 받음', async () => {
    let calls = 0, ok = false; const timers: (() => void)[] = []
    const s = new GeoScheduler({ evaluate: async (j) => { calls++; if (calls > 500) return new Promise(() => undefined); return ok ? [mesh('Tree', j.frame)] : null }, now: () => 0, later: (_ms, f) => { timers.push(f) } })
    s.want(10, 'k', false)
    for (let i = 0; i < 200; i++) await Promise.resolve()
    expect(calls).toBe(1)
    ok = true; timers.shift()!()
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect(calls).toBe(2); expect(s.pick(10, 'k')?.frame).toBe(10)
  })
  it('실패(거절)도 같음', async () => {
    let calls = 0; const timers: (() => void)[] = []
    const s = new GeoScheduler({ evaluate: async () => { calls++; if (calls > 500) return new Promise(() => undefined); throw new Error('x') }, now: () => 0, later: (_ms, f) => { timers.push(f) } })
    s.want(3, 'k', true)
    for (let i = 0; i < 200; i++) await Promise.resolve()
    expect(calls).toBe(1); expect(timers.length).toBe(1)
  })
})
