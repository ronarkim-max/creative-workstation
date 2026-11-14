/**
 * PK-07 TD 합성 결과 고르기 — 앱 쪽 어댑터. 등급: unit. 고정 답(td-pick.fixtures.json)은 **진짜 다리 코드**(touchdesigner_setup.py +
 * td_pick.py)가 가짜 TD 위에서 낸 답 그대로이고, Python 시험 PickFixture가 다리 답과 이 파일이 같은지 지킨다(두 언어 사이 계약).
 * 확인하는 뜻: 렌더 고르기(3D 물체)와 TOP 픽셀을 구분 · 합성 몫은 식이 맞을 때만 재구성 · 번짐·되먹임은 추정 · 보호된 COMP·오래된 장·
 * 장면 바뀜은 모름 + 이유 · Blender/앱 그림으로 이어 고를 자리 · 앱 물체(정확)와 합치기 · 믿지 않는 답 모양은 쓰지 않음.
 * 확인 못 함: 진짜 TD의 값(real-app — docs/working/pk-reports/PK-07.md 순서).
 */
import { describe, expect, it } from 'vitest'
import fixturesRaw from './td-pick.fixtures.json?raw'
import { contribCandidate, contribCommand, mergeTdIntoAppReply, parseTdPickAnswer, replyFromTdPick, tdPickCommand, type TdPickResult } from './td-pick.ts'
import { replyProblems, type FrameManifest, type SelectionReply } from './selection-contract.ts'
import { replyForPick, replyLines } from './result-selection.ts'
import { firstArtworkProject } from './artwork.ts'
import { SIM_NODE_TEMPLATE_ID } from './particles.ts'
import type { TdStructure } from './td-structure.ts'

const fx = JSON.parse(fixturesRaw) as Record<'composite' | 'render' | 'bloom' | 'protected' | 'old' | 'changed', unknown>
const frame: FrameManifest = { source: 'td', frameId: 7, width: 640, height: 360, view: { x: 0, y: 30, w: 800, h: 450 }, receivedAt: 1000 }
const query: SelectionReply['query'] = { kind: 'pixel', frame, x: 200, y: 255 }
const ok = (data: unknown): TdPickResult => ({ status: 'applied', detail: '', data })
const structure = (paths: string[]): TdStructure => ({ v: 1, root: '/cw_probe/out_picture', ops: paths.map((path) => ({ path, name: path.split('/').at(-1)!, type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] })) })

describe('PK-07 클릭 → TD에 보낼 pick', () => {
  it('그림 안 클릭: 장 번호 · 그림 기준 u,v(왼쪽 위) · 장 나이 · 보는 단계', () => {
    const c = tdPickCommand({ frame, x: 200, y: 255, now: 1040 }, null)
    expect(c).toEqual({ frameId: 7, u: 0.25, v: 0.5, ageMs: 40, view: null })
    expect(tdPickCommand({ frame, x: 799.99, y: 479.99, now: 1000 }, '/cw_probe/look')).toMatchObject({ u: expect.closeTo(1, 3), view: '/cw_probe/look' })
  })
  it('빈 테두리·오래된 장은 보내지 않고 이유', () => {
    expect(tdPickCommand({ frame, x: 10, y: 10, now: 1000 }, null)).toEqual({ unknown: expect.stringMatching(/빈 테두리/) })
    expect(tdPickCommand({ frame, x: 200, y: 255, now: 3600 }, null)).toEqual({ unknown: expect.stringMatching(/2\.6초 전 장/) })
  })
})

describe('PK-07 TD 답 → 선택 계약', () => {
  it('두 소스 합성(screen): TD 소스·Blender 그림의 몫은 식이 맞아 재구성 · 앱 그림 몫 0 · Blender로 이어 고를 자리', () => {
    const r = replyFromTdPick(query, ok(fx.composite), { ageMs: 40, roundTripMs: 20 })
    expect(replyProblems(r)).toEqual([])
    expect(r.unknown).toBeUndefined()
    const look = r.candidates.find((c) => c.owner.objectPath === '/cw_probe/look')!
    const blender = r.candidates.find((c) => c.owner.engineId === 'blender')!
    expect(look.evidence).toBe('RECONSTRUCTED'); expect(blender.evidence).toBe('RECONSTRUCTED')
    expect(look.weight! + blender.weight!).toBeCloseTo(1, 3)
    expect(blender.weight!).toBeGreaterThan(look.weight!)
    expect(look.why).toMatch(/^TOP 픽셀/); expect(look.why).toMatch(/회전을 거슬러/)
    expect(r.candidates.find((c) => c.owner.engineId === 'app-gpu')!.weight).toBe(0)
    const combine = r.candidates.find((c) => c.owner.objectPath === '/cw_probe/combine')!
    expect(combine.why).toMatch(/식이 관찰 값과 맞음/)
    expect(r.follow).toEqual([{ engine: 'blender', u: 0.25, v: 0.5, weight: expect.any(Number) }, { engine: 'app', u: 0.25, v: 0.5, weight: 0 }])
    expect(r.ambiguous).toMatch(/약 60ms 뒤/)
    expect(r.chain.map((s) => s.path)).toContain('/cw_probe/turn') // 지나는 단계(구조 화면 강조)
  })
  it('Render TOP: 렌더 고르기(3D 물체 경로·인스턴스·위치)는 TOP 픽셀과 다른 후보', () => {
    const r = replyFromTdPick(query, ok(fx.render))
    expect(replyProblems(r)).toEqual([])
    const first = r.candidates[0]!
    expect(first.owner.objectPath).toBe('/project1/tree/branch3')
    expect(first.why).toMatch(/^렌더 고르기\(3D 표면\) · \/project1\/tree\/branch3 · 인스턴스 3 · 위치 1\.50, 2\.00, -0\.50/)
    expect(first.evidence).toBe('RECONSTRUCTED') // 물체는 관찰, 결과 픽셀 몫(< 1)은 합성 식으로 재구성
    expect(r.candidates.filter((c) => /^TOP 픽셀/.test(c.why)).map((c) => c.owner.engineId)).toEqual(['blender', 'app-gpu'])
  })
  it('Feedback → Bloom: 빛 번짐은 근처 밝은 원천을 추정으로, 되먹임은 앞 장들이라 추정 · 몫 없음', () => {
    const r = replyFromTdPick(query, ok(fx.bloom))
    expect(replyProblems(r)).toEqual([])
    const bloom = r.candidates.find((c) => c.owner.objectPath === '/project1/bloom')!
    expect(bloom.why).toMatch(/근처 밝은 곳\(u 0\.(69|7)\d* v 0\.\d+\)에서 퍼진 것/)
    const spot = r.candidates.filter((c) => c.owner.objectPath === '/project1/spot')
    expect(spot.length).toBeGreaterThan(0)
    expect(spot.every((c) => c.evidence === 'HYPOTHESIS' && c.weight === undefined)).toBe(true)
    expect(r.candidates.find((c) => /^시간 되먹임/.test(c.why))!.evidence).toBe('HYPOTHESIS')
    expect(r.candidates.some((c) => c.evidence === 'RECONSTRUCTED')).toBe(false)
  })
  it('보호된 네트워크는 근거 없음(안을 읽지 않음) · 오래된 장·장면 바뀜은 모름 + 이유', () => {
    const p = replyFromTdPick(query, ok(fx.protected))
    expect(p.candidates.find((c) => c.owner.objectPath === '/vendor/secret')).toMatchObject({ evidence: 'UNAVAILABLE', owner: { readPermission: false } })
    const old = replyFromTdPick(query, ok(fx.old))
    expect(old.unknown).toMatch(/2\.5초 전/); expect(old.candidates).toEqual([]); expect(replyProblems(old)).toEqual([])
    expect(replyFromTdPick(query, ok(fx.changed)).unknown).toMatch(/네트워크가 바뀌어/)
  })
  it('앱이 가진 구조에 없는 단계(경로가 바뀜)는 알리고, 있으면 고칠 수 있는 OP로', () => {
    const missing = replyFromTdPick(query, ok(fx.composite), { structure: structure(['/cw_probe/out_picture']) })
    expect(missing.ambiguous).toBeTruthy()
    const all = replyFromTdPick(query, ok(fx.render), { structure: structure(['/project1/render1', '/project1/tree/branch3']) })
    expect(all.candidates[0]!.owner.access).toBe('ADAPTER_ADDRESSABLE')
    expect(all.candidates[0]!.owner.writePermission).toBe(false)
    expect(all.ambiguous).not.toMatch(/구조에 없는/)
    expect(replyFromTdPick(query, ok(fx.render), { structure: structure([]) }).ambiguous).toMatch(/구조에 없는 단계/)
  })
  it('연결 없음·답 없음·거절·고르기 코드 없음·틀린 모양 → 모름(지어내지 않음)', () => {
    expect(replyFromTdPick(query, { status: 'not-connected', detail: '' }).unknown).toMatch(/이어져 있지 않아요/)
    expect(replyFromTdPick(query, { status: 'unknown', detail: '3초 안에 답하지 않았어요' }).unknown).toMatch(/3초/)
    expect(replyFromTdPick(query, { status: 'rejected', detail: 'pick code is not installed …: run touchdesigner_refresh_bridge.py once' }).unknown).toMatch(/refresh_bridge\.py를 한 번/)
    const bad = (mut: (d: Record<string, unknown>) => void) => { const d = JSON.parse(JSON.stringify(fx.composite)) as Record<string, unknown>; mut(d); return parseTdPickAnswer(d) }
    expect(typeof bad((d) => { (d.steps as Record<string, unknown>[])[1]!.weight = 7 })).toBe('string')
    expect(typeof bad((d) => { (d.steps as Record<string, unknown>[])[1]!.path = 'relative' })).toBe('string')
    expect(typeof bad((d) => { (d.steps as Record<string, unknown>[])[2]!.from = 5 })).toBe('string')
    expect(typeof bad((d) => { d.steps = []; })).toBe('string')
    expect(typeof bad((d) => { (d.steps as Record<string, unknown>[])[0]!.rgba = [1, 2, Number.NaN, 1] })).toBe('string')
    expect(replyFromTdPick(query, ok({ v: 2 })).unknown).toMatch(/모양이 틀려/)
    for (const k of Object.keys(fx) as (keyof typeof fx)[]) expect(typeof parseTdPickAnswer(fx[k])).toBe('object')
  })
})

describe('PK-07 앱 물체와 합치기 · 우회 실험 답', () => {
  const w1 = firstArtworkProject()
  const sel = { particles: [], shapes: [], sim: [{ nodeId: SIM_NODE_TEMPLATE_ID, key: 'k', indices: [1] }] }
  const through = { frame: { ...frame, receivedAt: 1000 }, x: 200, y: 255, now: 1040 }
  it('TD 자리표시(추정·엔진만)를 실제 TD 후보로 바꾸고 앱 물체는 그대로 정확', () => {
    const app = replyForPick(w1, sel, through)
    expect(app.candidates.some((c) => c.owner.engineId === 'td' && !c.owner.objectPath)).toBe(true)
    const m = mergeTdIntoAppReply(app, replyFromTdPick(app.query, ok(fx.composite)))
    expect(m.candidates.some((c) => c.owner.engineId === 'td' && !c.owner.objectPath)).toBe(false)
    expect(m.candidates[0]!.evidence).toBe('SOURCE_VERIFIED')
    expect(m.candidates.some((c) => c.owner.objectPath === '/cw_probe/look')).toBe(true)
    expect(m.ambiguous).toMatch(/앱이 그린 물체\(정확\)와 TD 단계/)
    expect(replyProblems(m)).toEqual([])
    expect(replyLines(m).join('\n')).toMatch(/TouchDesigner · 재구성 · TOP 픽셀/)
  })
  it('TD가 모르면 앱 물체는 남기고 TD 쪽 이유를 덧붙임', () => {
    const app = replyForPick(w1, sel, through)
    const m = mergeTdIntoAppReply(app, replyFromTdPick(app.query, ok(fx.changed)))
    expect(m.candidates[0]!.evidence).toBe('SOURCE_VERIFIED')
    expect(m.ambiguous).toMatch(/TD 쪽은 모름 · 고른 장 뒤/)
  })
  it('우회 실험(사본): 명령 모양 · 답 → 실험 근거 후보, 사본이 원래와 다르면 추정', () => {
    expect(contribCommand(0.25, 0.5, '/cw_probe/from_blender')).toEqual({ contrib: { u: 0.25, v: 0.5, target: '/cw_probe/from_blender' } })
    const c = contribCandidate('/cw_probe/from_blender', { target: '/cw_probe/from_blender', kind: 'without', delta: 0.31, copyMatches: true })!
    expect(c).toMatchObject({ evidence: 'EXPERIMENT_SUPPORTED', weight: 0.31 })
    expect(c.why).toMatch(/뺐더니 그 점 밝기가 0\.310 줄었어요/)
    expect(contribCandidate('/x', { target: '/x', kind: 'bypass', delta: -0.1, copyMatches: false })!.evidence).toBe('HYPOTHESIS')
    expect(contribCandidate('/x', { target: '/y', kind: 'bypass', delta: 0.1, copyMatches: true })).toBeNull()
  })
})
