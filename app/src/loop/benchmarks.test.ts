/**
 * CW-007 기준 작품 두 개(마스터 플랜 P0): 같은 seed·같은 파일로 몇 번이고 같은 결과가 나오는지 고정한다.
 * 시나리오·실제/MOCK 구분은 `docs/working/BENCHMARK_WORKS_CW007.md`.
 *  - A: 바람(MOCK 신호, seed 결정적) → Mapper → **실제 FM 소리 계산**(audio-engine이 쓰는 fmVoices) + MOCK 입자.
 *  - B: A와 같은 작품에서 멈칫을 포착 → 그 움직임을 뜯어 → **소리(FM)에 꽂기**(매체를 건너는 이식).
 * 등급: unit. 실제 스피커로 듣는 것·Web Audio 파형은 e2e(audio-real.spec)와 사용자 몫이다.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op, type Transaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { measureTraits, recordFromWindow } from './capture.ts'
import { captureFidelity } from './fidelity.ts'
import { fmVoices } from './fm.ts'
import { buildMotionPlug, plugFactor } from './fragment.ts'
import type { LibraryItem } from './library.ts'
import { plan } from './plan.ts'
import { windAt } from './signal.ts'
import { TraceRecorder } from './trace.ts'
// 기준 파일은 빌드 도구가 글자 그대로 읽는다(?raw). 원본 보전은 "명령 뒤에도 원래 문서를 다시 저장하면 파일과 글자까지 같다"로 확인.
import aJson from '../../fixtures/benchmarks/A-wind-mapper-fm.v3.json?raw'
import aBaseline from '../../fixtures/benchmarks/A.baseline.json?raw'
import bJson from '../../fixtures/benchmarks/B-capture-transplant.v3.json?raw'

const FILES: Record<string, string> = { 'A-wind-mapper-fm.v3.json': aJson, 'A.baseline.json': aBaseline, 'B-capture-transplant.v3.json': bJson }
const text = (name: string) => FILES[name]!
const load = (name: string): Project => {
  const r = parseProject(text(name))
  if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.message}`)
  return r.document
}
const apply = (p: Project, ops: Op[], label: string): Project => {
  const tx: Transaction = { id: `bench-${label}`, label, origin: 'user', ops }
  const r = executeTransaction({ document: p, revision: 0 }, tx)
  if (!r.ok) throw new Error(`${label}: ${JSON.stringify(r.error)}`)
  return r.state.document
}
const param = (p: Project, node: string, id: string) => p.composition.nodes[node]!.params.find((x) => x.id === id)!.base
const FM = 'node-audio-fm'
const TIMES = Array.from({ length: 16 }, (_, i) => 0.5 + i * 0.5)
const indexAt = (p: Project, t: number, plug: (id: string) => number = () => 1) => fmVoices(p, t, plug).voices.get(FM)?.index ?? null
const r6 = (v: number | null) => (v === null ? null : Math.round(v * 1e6) / 1e6)

/** 결과 화면(result-stage.tsx)과 같은 식으로 기록: 빠르기 = 입자 기본 빠르기 × 바람. 그림 자체는 MOCK. */
function simulateTrace(p: Project, seconds: number) {
  const seed = param(p, 'node-sensor-noise', 'seed'), rate = param(p, 'node-sensor-noise', 'rate'), base = param(p, 'node-particle-motion', 'speed')
  const rec = new TraceRecorder(seconds + 1)
  let phase = 0
  for (let t = 0; t <= seconds + 1e-9; t += 1 / 60) {
    const wind = windAt(t, seed, rate), speed = base * wind
    phase += speed / 60
    rec.push({ t, wind, speed, phase, amount: param(p, 'node-mapper', 'amount'), revision: 0 })
  }
  return rec
}

describe('CW-007 기준 작품 A — 바람 → Mapper → 실제 FM 소리', () => {
  it('파일이 v3로 열리고, 다시 저장하면 글자까지 같다', () => {
    const p = load('A-wind-mapper-fm.v3.json')
    expect(p.schemaVersion).toBe(3)
    expect(serializeProject(p) + '\n').toBe(text('A-wind-mapper-fm.v3.json'))
  })

  it('무엇이 실제고 무엇이 MOCK인지 계획(plan)이 정직하게 말한다', () => {
    const pl = plan(load('A-wind-mapper-fm.v3.json'))
    const ex = (id: string) => pl.nodes.find((n) => n.id === id)!.executors
    expect(ex(FM)).toContain('web-audio')
    expect(ex('node-mapper')).toContain('web-audio') // 소리 조절 입력 위쪽 — 연결대로 계산
    expect(ex('node-particle-motion')).toEqual(['mock-visual']) // 입자는 실제 그림이 아니다
    expect(ex('node-particle-motion')).not.toContain('web-audio')
  })

  it('기준선: 같은 seed·시각이면 변조 지수가 늘 같다(골든 값)', () => {
    const p = load('A-wind-mapper-fm.v3.json')
    const got = TIMES.map((t) => r6(indexAt(p, t)))
    expect(got).toEqual(TIMES.map((t) => r6(indexAt(load('A-wind-mapper-fm.v3.json'), t)))) // 두 번 열어도 같음
    const golden = JSON.parse(text('A.baseline.json')) as { times: number[]; index: (number | null)[] }
    expect(golden.times).toEqual(TIMES)
    expect(got).toEqual(golden.index)
    expect(got.some((v) => v !== null && v > 0)).toBe(true)
    expect(new Set(got).size).toBeGreaterThan(4) // 바람을 따라 실제로 변한다
  })

  it('구조를 바꾸면 실제 소리 계산이 바뀐다: Mapper Amount 0 → 지수 0, 소리 → 결과 연결을 끊으면 목소리 없음', () => {
    const p = load('A-wind-mapper-fm.v3.json')
    const zero = apply(p, [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0 } }], 'amount0')
    if (param(zero, 'node-mapper', 'offset') === 0) expect(TIMES.every((t) => indexAt(zero, t) === 0)).toBe(true)
    const edge = Object.values(p.composition.edges).find((e) => e.source.nodeId === FM && p.composition.nodes[e.target.nodeId]?.kind === 'output')!
    const cut = apply(p, [{ type: 'edge.disconnect', args: { edgeId: edge.id } }], 'cut')
    expect(TIMES.every((t) => indexAt(cut, t) === null)).toBe(true)
    expect(plan(cut).nodes.find((n) => n.id === FM)!.executors).not.toContain('web-audio')
    // 원본 문서는 그대로(명령은 새 문서를 만든다)
    expect(serializeProject(p) + '\n').toBe(text('A-wind-mapper-fm.v3.json'))
  })
})

describe('CW-007 기준 작품 B — 멈칫 포착 → 움직임 뜯기 → 소리에 이식', () => {
  const p = load('B-capture-transplant.v3.json')
  const json = serializeProject(p)
  const rec = simulateTrace(p, 30)
  const win = rec.window(10)
  const record = recordFromWindow(win, json, 0)
  const item: LibraryItem = {
    id: 'bench-capture-1', kind: 'capture', name: '기준 B 멈칫', nameEdited: false, folder: '', tags: [], createdAt: 0,
    seconds: 10, media: ['wind', 'particles'], traits: measureTraits(win.frames), preview: [], record,
  }

  it('포착: 기록 10초 안에 멈칫이 있고, 보증 수준은 "결정적 재생(MOCK)"이며 복원하지 않는 것을 말한다', () => {
    expect(item.traits.hesitations).toBeGreaterThan(0)
    const f = captureFidelity(record)
    expect(f.level).toBe('deterministic-mock')
    expect(f.lines.join(' ')).toContain('복원하지 않는 것')
    expect(record.projectJson).toBe(json) // 잡은 순간의 구조 = 기준 작품 그대로
  })

  it('이식: 뜯은 움직임을 FM 소리에 꽂으면 실제 소리 계산이 그 움직임을 따르고, 원래 문서는 그대로(다시 저장하면 파일과 같은 글자)', () => {
    const { ops } = buildMotionPlug(p, item, { fragment: 'frag-bench', shape: 'unused-shape', edge: 'edge-bench-plug' }, FM)
    const plugged = apply(p, ops, 'plug-sound')
    const factors = TIMES.map((t) => plugFactor(plugged, FM, t))
    expect(factors.some((f) => Math.abs(f - 1) > 0.01)).toBe(true) // 움직임이 실제로 들어옴
    const plain = TIMES.map((t) => indexAt(p, t)), moved = TIMES.map((t) => indexAt(plugged, t, (id) => plugFactor(plugged, id, t)))
    expect(moved).not.toEqual(plain)
    TIMES.forEach((_t, i) => { if (plain[i] !== null && plain[i]! > 0 && moved[i]! < 20) expect(moved[i]!).toBeCloseTo(plain[i]! * factors[i]!, 6) })
    expect(Object.keys(plugged.composition.nodes)).toContain('frag-bench')
    expect(Object.keys(p.composition.nodes)).not.toContain('frag-bench')
    expect(serializeProject(p) + '\n').toBe(text('B-capture-transplant.v3.json'))
  })

  it('같은 seed로 다시 하면 같은 포착·같은 이식 결과(재현)', () => {
    const again = recordFromWindow(simulateTrace(load('B-capture-transplant.v3.json'), 30).window(10), json, 0)
    expect(again).toEqual(record)
  })
})
