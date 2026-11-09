import { describe, expect, it } from 'vitest'
import { blenderPickAt, blenderPickResult, frameMeta, unknownText } from './blender-pick.ts'
import { replyProblems, type SelectionQuery } from './selection-contract.ts'
import { replyLines } from './result-selection.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import fixtureText from './blender-pick.fixture.json?raw'

/** 진짜 다리 코드(integrations/blender_bridge.py)가 가짜 Blender에서 낸 답 — python test_blender.PickFixture가 이 파일과 같은지 지킨다 */
const FIXTURE = JSON.parse(fixtureText) as Record<string, unknown>
const Q: SelectionQuery = { kind: 'pixel', frame: { source: 'blender', frameId: 3, width: 960, height: 540, view: { x: 0, y: 0, w: 960, h: 540 }, receivedAt: 0 }, x: 480, y: 270 }
const ok = (data: unknown) => ({ status: 'applied', detail: '', data })

describe('PK-06 Blender 그림 클릭 → 그 장의 고르기 요청', () => {
  const data = { frameSize: '960x540', frameId: '7', frameAt: '1000', frameBridgeId: '9', frameDesktopSession: '2' }
  it('그림 영역 안이면 다리 장 번호·0..1 좌표로(빈 테두리 제외 — 레터박스)', () => {
    const r = blenderPickAt(data, 960, 740, 480, 370) // 위아래 100px 빈 테두리
    expect(r.request).toEqual({ frameId: 9, session: 2, u: 0.5, v: 0.5 })
    expect(r.query.kind === 'pixel' && r.query.frame.frameId).toBe(7) // 계약의 frameId는 앱이 센 번호 그대로
    expect(blenderPickAt(data, 960, 740, 0, 100).request).toEqual({ frameId: 9, session: 2, u: 0, v: 0 })
    expect(blenderPickAt({ ...data, frameView: '10,20,480,270' }, 960, 740, 250, 155).request).toMatchObject({ u: 0.5, v: 0.5 }) // external-picture가 쓴 실제 영역 우선
  })
  it('빈 테두리·그림 없음·다리 장 번호 없음은 묻지 않고 이유', () => {
    expect(blenderPickAt(data, 960, 740, 480, 50)).toMatchObject({ unknown: '그림 밖(빈 테두리)을 골랐어요' })
    expect(blenderPickAt({}, 960, 740, 1, 1).unknown).toMatch(/그림이 아직 없어요/)
    const { frameBridgeId: _b, ...noBridge } = data
    const r = blenderPickAt(noBridge, 960, 540, 480, 270)
    expect(r.request).toBeUndefined()
    expect(r.unknown).toMatch(/몇 번째 장인지 앱이 몰라/) // 앱이 센 번호로 대신 묻지 않음(데스크톱이 버린 장 때문에 다를 수 있음)
  })
  it('데스크톱 장 번호(seq·session)는 둘 다 양의 정수일 때만', () => {
    expect(frameMeta({ seq: 4, session: 1, width: 1 })).toEqual({ bridgeId: 4, session: 1 })
    for (const bad of [{}, { seq: 0, session: 1 }, { seq: 2.5, session: 1 }, { seq: 3 }, { seq: '3', session: 1 }, null]) expect(frameMeta(bad)).toBeUndefined()
  })
})

describe('PK-06 다리 답 → 선택 계약(진짜 다리가 낸 답 파일)', () => {
  it('가려진 두 메시: 앞 물체가 그 픽셀의 주인(실행 중 관찰·weight 1), 모디파이어·재질은 원인, 뒤 물체는 가려짐(추정)', () => {
    const r = blenderPickResult(Q, ok(FIXTURE.exact))
    expect(replyProblems(r.reply)).toEqual([])
    expect(r.reply.ambiguous).toBeUndefined()
    expect(r.items.map((i) => [i.kind, i.path, i.candidate.evidence])).toEqual([
      ['object', '/Front', 'RUNTIME_OBSERVED'], ['modifier', '/Front/Subdivision', 'RUNTIME_OBSERVED'], ['material', '/Front#material:Clay', 'RUNTIME_OBSERVED'], ['behind', '/Back', 'HYPOTHESIS']])
    const first = r.items[0]!.candidate
    expect(first).toMatchObject({ weight: 1, owner: { engineId: 'blender', objectPath: '/Front', access: 'ADAPTER_ADDRESSABLE', writePermission: true } })
    expect(first.why).toMatch(/맞은 물체 Front · 면 \d+\(모디파이어 뒤 모양의 면/)
    expect(r.items[2]!.candidate.why).toMatch(/어느 노드가 이 색을 만들었는지는 아직 몰라요/)
    expect(r.items[3]!.candidate.why).toMatch(/가려짐/)
    expect(r.hit).toMatchObject({ object: 'Front', location: [0, -3, 0], normal: [0, -1, 0], basis: 'same-frame' })
    expect(r.readOnly).toBe(true)
    expect(replyLines(r.reply)[0]).toMatch(/^Blender · 실행 중 관찰 · 맞은 물체 Front/)
  })
  it('그 장 뒤에 움직였고 모양이 바뀔 수 있는 물체는 추정 + 왜 하나로 못 정하는지', () => {
    const r = blenderPickResult(Q, ok(FIXTURE.movedWithModifier))
    expect(replyProblems(r.reply)).toEqual([])
    expect(r.items[0]!.candidate.evidence).toBe('HYPOTHESIS')
    expect(r.items[0]!.candidate.weight).toBeUndefined()
    expect(r.reply.ambiguous).toMatch(/장면 프레임이 바뀜 · 물체 1개 움직임 \(모양이 바뀔 수 있는 까닭: 모디파이어\)/)
  })
  it('Geometry Nodes 인스턴스: 계보(만든 물체·원본 물체·번호)와 입력값, 복제 하나는 못 고침', () => {
    const r = blenderPickResult(Q, ok(FIXTURE.instance))
    expect(replyProblems(r.reply)).toEqual([])
    expect(r.items.map((i) => i.kind)).toEqual(['instance', 'instance-host', 'instance-source', 'modifier', 'gn-input', 'gn-input', 'gn-object'])
    expect(r.items[0]!.candidate).toMatchObject({ owner: { objectPath: '/Scatter#instance:1.0.0.0.0.0.0.0', access: 'OBSERVABLE_ONLY', writePermission: false } })
    expect(r.items[0]!.candidate.why).toMatch(/원본 물체 Rock · 만든 물체 Scatter · 번호 1\.0/)
    expect(r.items.filter((i) => i.kind === 'gn-input').map((i) => i.candidate.why)).toEqual([
      expect.stringMatching(/^Geometry Nodes 입력 Count = 5 \(Scatter Rocks · GeometryNodes\)/), expect.stringMatching(/^Geometry Nodes 입력 Instance = Rock\(MESH\)/)])
    expect(r.items[0]!.candidate.why).toMatch(/경로는 앱이 곧 받을 새 구조 기준/) // 알림(불확실 아님)은 첫 줄에
  })
  it('이름 없는 모양의 인스턴스: 원래 물체를 지어내지 않음', () => {
    const r = blenderPickResult(Q, ok(FIXTURE.geometryInstance))
    expect(r.items[0]!.candidate.why).toMatch(/이름 없는 모양 — 인스턴스라 원래 물체를 정확히 모름 · 만든 물체 Scatter/)
    expect(r.items.some((i) => i.kind === 'instance-source')).toBe(false)
  })
  it('곡선·안 보낸 장은 모른다고(이유)', () => {
    expect(blenderPickResult(Q, ok(FIXTURE.curve)).reply).toMatchObject({ candidates: [], unknown: expect.stringMatching(/곡선 Path은\(는\) 아직 고를 수 없어요/) })
    expect(blenderPickResult(Q, ok(FIXTURE.notSent)).reply.unknown).toMatch(/아직 그 장\(6\)을 보내지 않았어요\(마지막 1장\)/)
    for (const name of Object.keys(FIXTURE)) expect(replyProblems(blenderPickResult(Q, ok(FIXTURE[name])).reply), name).toEqual([])
  })
  it('모름 코드마다 문장(모르는 코드도 그대로 알림)', () => {
    expect(unknownText({ code: 'too-old', oldest: 11, latest: 40, kept: 30 })).toMatch(/최근 30장\(11~40\)만 기억/)
    expect(unknownText({ code: 'file' })).toMatch(/다른 파일을 연 뒤/)
    expect(unknownText({ code: 'scene', then: 'Scene', now: 'Other' })).toMatch(/Scene → Other/)
    expect(unknownText({ code: 'mystery' })).toBe('Blender가 고르지 못했어요(mystery)')
  })
})

describe('PK-06 다리 답은 믿지 않는 입력', () => {
  it('연결 없음·답 없음·거절·옛 다리', () => {
    expect(blenderPickResult(Q, { status: 'not-connected' }).reply.unknown).toBe('Blender가 이어져 있지 않아요')
    expect(blenderPickResult(Q, { status: 'unknown', detail: 'Blender가 3초 안에 답하지 않았어요' }).reply.unknown).toMatch(/3초 안에/)
    expect(blenderPickResult(Q, { status: 'rejected', detail: 'pick refused: boom' }).reply.unknown).toMatch(/pick refused: boom/)
    expect(blenderPickResult(Q, { status: 'applied', detail: '' }).reply.unknown).toMatch(/옛 판/) // 고르기를 모르는 다리는 data 없이 답함
  })
  it('모르는 종류·등급·접근은 버리거나 가장 낮게, 긴 글은 자름, weight 범위 밖은 버림', () => {
    const r = blenderPickResult(Q, ok({ v: 1, readOnly: true, notes: [{ code: 'x' }, 'junk'], candidates: [
      { kind: 'object', name: 'A'.repeat(500), path: '/A', evidence: 'CERTAIN', access: 'GOD', write: true, weight: 7, facts: { face: 'nope' } },
      { kind: 'rm -rf', name: 'x' }, 'junk', { kind: 'behind', name: 'B', evidence: 'HYPOTHESIS', facts: null }] }))
    expect(r.items.map((i) => i.kind)).toEqual(['object', 'behind'])
    const a = r.items[0]!.candidate
    expect(a).toMatchObject({ evidence: 'UNAVAILABLE', owner: { access: 'OBSERVABLE_ONLY', writePermission: false } })
    expect(a.weight).toBeUndefined()
    expect(r.items[0]!.name).toHaveLength(128)
    expect(replyProblems(r.reply)).toEqual([])
    expect(blenderPickResult(Q, ok({ v: 1, candidates: [] })).reply.unknown).toMatch(/후보 없이/)
    expect(blenderPickResult(Q, ok({ v: 1, candidates: [{ kind: 'object', name: 'A' }] })).readOnly).toBe(false) // 읽기만이라고 안 하면 그렇게 보임
  })
  it('작품 그래프에 그 Blender 경로를 잇는 노드가 있으면 nodeId(앱 안에서 바로 고칠 곳)', () => {
    const p: Project = createSeedProject()
    const id = p.composition.nodeOrder[0]!
    p.composition.nodes[id] = { ...p.composition.nodes[id]!, external: { program: 'blender', path: '/Front', par: 'location_x', label: 'Front X' } }
    const r = blenderPickResult(Q, ok(FIXTURE.exact), p)
    expect(r.items[0]!.candidate.nodeId).toBe(id)
    expect(r.items[3]!.candidate.nodeId).toBeUndefined()
  })
})
