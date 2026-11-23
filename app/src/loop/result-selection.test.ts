/**
 * PK-05 결과 고르기 → 누가 만들었나·근거. 확인하는 뜻: W1에서 실제 입자·3D 표면을 고르면 앱 그림(WebGL)·앱 계산 노드와 근거가 나옴 ·
 * MOCK 입자는 가짜라고 · TD 합성 그림 위면 앱 쪽은 정확, TD 기여는 추정(ambiguous) · 빈 테두리·오래된 장은 모름 + 이유. 등급: unit.
 */
import { describe, expect, it } from 'vitest'
import { replyForPick, replyLines, throughFrameFrom } from './result-selection.ts'
import { replyProblems, type FrameManifest } from './selection-contract.ts'
import { firstArtworkProject } from './artwork.ts'
import { SIM_NODE_TEMPLATE_ID } from './particles.ts'
import { FORM_NODE_TEMPLATE_ID } from './form3d.ts'

const w1 = firstArtworkProject()
const frame: FrameManifest = { source: 'td', frameId: 3, width: 960, height: 540, view: { x: 0, y: 30, w: 800, h: 450 }, receivedAt: 1000 }

describe('PK-05 결과 고르기 → 선택 답', () => {
  it('W1 실제 입자·3D 표면 → 앱 계산 노드와 근거(코드 확인), 계약 검사 통과', () => {
    const r = replyForPick(w1, { particles: [], shapes: [], sim: [{ nodeId: SIM_NODE_TEMPLATE_ID, key: 'k', indices: [1, 2] }], form: [{ nodeId: FORM_NODE_TEMPLATE_ID, key: 'k', vertex: 0 }] })
    expect(r.candidates.map((c) => c.nodeId)).toEqual([SIM_NODE_TEMPLATE_ID, FORM_NODE_TEMPLATE_ID])
    expect(r.candidates.every((c) => c.owner.engineId.startsWith('app-') && c.evidence === 'SOURCE_VERIFIED')).toBe(true)
    expect(r.ambiguous).toMatch(/여러 물체/)
    expect(replyProblems(r)).toEqual([])
    expect(replyLines(r)[0]).toMatch(/입자 2개/)
  })
  it('없는 노드·고른 것 없음은 지어내지 않음', () => {
    const gone = replyForPick(w1, { particles: [], shapes: [], sim: [{ nodeId: 'node-deleted', key: 'k', indices: [0] }] })
    expect(gone.candidates[0]!.evidence).toBe('UNAVAILABLE')
    const none = replyForPick(w1, { particles: [], shapes: [] })
    expect(none.unknown).toBeTruthy(); expect(replyProblems(none)).toEqual([])
  })
  it('TD 합성 그림 위: 앱 쪽은 정확, TD 기여는 추정 · 빈 테두리 · 오래된 장', () => {
    const sel = { particles: [], shapes: [], form: [{ nodeId: FORM_NODE_TEMPLATE_ID, key: 'k', vertex: 0 }] }
    const r = replyForPick(w1, sel, { frame, x: 400, y: 200, now: 1200 })
    expect(r.candidates[0]!.evidence).toBe('SOURCE_VERIFIED')
    expect(r.candidates.at(-1)!.owner.engineId).toBe('td'); expect(r.candidates.at(-1)!.evidence).toBe('HYPOTHESIS')
    expect(r.ambiguous).toMatch(/섞인 합성/); expect(replyProblems(r)).toEqual([])
    expect(replyForPick(w1, sel, { frame, x: 400, y: 10, now: 1200 }).unknown).toMatch(/빈 테두리/)
    expect(replyForPick(w1, sel, { frame, x: 400, y: 200, now: 4000 }).unknown).toMatch(/3초 전 장/)
  })
  it('겹친 TD canvas의 data-*로 장 근거를 만든다(contain 맞춤 영역) — 장 번호·받은 시각이 없으면 오래됨 판정 안 함', () => {
    const t = throughFrameFrom('TouchDesigner', { frameSize: '1920x1080', frameId: '42', frameAt: '900' }, 800, 600, 400, 300, 1000)!
    expect(t.frame.view).toEqual({ x: 0, y: 75, w: 800, h: 450 }); expect(t.frame.frameId).toBe(42); expect(t.frame.receivedAt).toBe(900)
    expect(replyForPick(w1, { particles: [], shapes: [] }, { ...t, y: 20 }).unknown).toMatch(/빈 테두리/)
    const noTime = throughFrameFrom('TouchDesigner', { frameSize: '1920x1080' }, 800, 600, 400, 300, 99999)!
    expect(noTime.frame.receivedAt).toBe(99999)
    expect(throughFrameFrom('TouchDesigner', {}, 800, 600, 1, 1, 0)).toBeNull()
  })
  it('PK-05 시험 목록: 크기 바꿈·초광폭·세로 화면에서 같은 그림 자리는 같은 픽셀 · 같은 장 앞뒤는 장 번호로 구별', () => {
    const px = (W: number, H: number, u: number, v: number) => {
      const t = throughFrameFrom('TouchDesigner', { frameSize: '1920x1080', frameId: '7', frameAt: '0' }, W, H, 0, 0, 0)!
      const x = t.frame.view.x + u * t.frame.view.w, y = t.frame.view.y + v * t.frame.view.h
      return replyForPick(w1, { particles: [], shapes: [], form: [{ nodeId: FORM_NODE_TEMPLATE_ID, key: 'k', vertex: 0 }] }, { ...t, x, y }).query
    }
    for (const [W, H] of [[800, 600], [1600, 1200], [3440, 1440], [600, 1000]] as const) {
      const q = px(W, H, 0.25, 0.75)
      expect(q.kind).toBe('pixel')
      if (q.kind === 'pixel') { const f = q.frame, u = (q.x - f.view.x) / f.view.w, v = (q.y - f.view.y) / f.view.h; expect(Math.floor(u * f.width)).toBe(480); expect(Math.floor(v * f.height)).toBe(810) }
    }
    const a = throughFrameFrom('TouchDesigner', { frameSize: '1920x1080', frameId: '7', frameAt: '0' }, 800, 450, 1, 1, 0)!, b = throughFrameFrom('TouchDesigner', { frameSize: '1920x1080', frameId: '8', frameAt: '33' }, 800, 450, 1, 1, 40)!
    expect(a.frame.frameId).not.toBe(b.frame.frameId)
  })
})

