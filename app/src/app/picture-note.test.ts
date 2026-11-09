// PK-02 / DEF-02: 짓기 뒤 그림 상태를 '연결됨' 하나로 뭉개지 않고 사람에게 정확히 말하는지
import { describe, expect, it } from 'vitest'
import { buildPictureText, containView, pictureNoteText, pictureStages, type LinkFacts } from './external-picture.tsx'

describe('PK-02 짓기 뒤 그림 상태 문장', () => {
  it('짓는 중 · 다시 시작 중 · 안 오는 이유를 각각 말하고, 다 됐으면 조용하다', () => {
    expect(pictureNoteText('Blender', 'picture:building')).toMatch(/짓는 중/)
    expect(pictureNoteText('Blender', 'picture:recovering')).toMatch(/다시 시작/)
    expect(pictureNoteText('Blender', 'picture:no-frames:Blender 창이 가려지거나 최소화')).toBe('Blender 그림이 안 와요 · Blender 창이 가려지거나 최소화')
    expect(pictureNoteText('Blender', 'picture:ready')).toBeNull()
  })
  it('짓기 결과 한 줄: 앞뒤 장 번호 · 복구됨 · 이유', () => {
    expect(buildPictureText({ state: 'ready', framesBefore: 40, framesAfter: 41 })).toContain('40→41')
    expect(buildPictureText({ state: 'recovered', framesBefore: 40, framesAfter: 44 })).toMatch(/다시 시작했고 돌아왔어요/)
    expect(buildPictureText({ state: 'no-frames', framesBefore: 40, framesAfter: 40, reason: '그리기 실패: X' })).toContain('그리기 실패: X')
    expect(buildPictureText(undefined)).toBe('')
  })
})

describe('PK-02 §16.1-4 네 상태를 따로(한 "연결됨"으로 뭉개지 않음)', () => {
  const base: LinkFacts = { connected: true, received: 0, sinceLastMs: null, showing: false, fps: 0, bad: 0, behind: false }
  const of = (f: Partial<LinkFacts>) => Object.fromEntries(pictureStages('Blender', { ...base, ...f }).map((s) => [s.key, s.state]))
  it('연결만 됐고 장이 없으면: 실행 예 · 연결 예 · 새 장 아니오 · 표시 아니오', () => {
    expect(of({})).toEqual({ program: 'yes', bridge: 'yes', frames: 'no', shown: 'no' })
    expect(pictureStages('Blender', base).find((s) => s.key === 'frames')!.detail).toMatch(/한 장도 안 옴/)
  })
  it('연결이 없으면 실행 여부는 "모름"(꺼짐과 다리 멈춤을 앱이 구별 못 함) — "아니오"라고 지어내지 않음', () => {
    expect(of({ connected: false })).toEqual({ program: 'unknown', bridge: 'no', frames: 'unknown', shown: 'no' })
  })
  it('장이 오다가 멈춤(최소화 등) · 오는데 못 풂 · 다 됨을 구별', () => {
    expect(of({ received: 40, sinceLastMs: 4000 })).toEqual({ program: 'yes', bridge: 'yes', frames: 'no', shown: 'no' })
    expect(pictureStages('Blender', { ...base, received: 40, sinceLastMs: 4000 })[2]!.detail).toMatch(/40장 도착한 뒤 4\.0초째/)
    expect(pictureStages('Blender', { ...base, received: 5, sinceLastMs: 100, bad: 5 })[3]!.detail).toMatch(/풀지 못함/)
    expect(of({ received: 9, sinceLastMs: 50, showing: true, fps: 14 })).toEqual({ program: 'yes', bridge: 'yes', frames: 'yes', shown: 'yes' })
  })
})

describe('PK-05 FrameManifest.view: canvas 안 실제 그림 영역(빈 테두리 제외, CSS px)', () => {
  it('넓은 canvas에 4:3 그림 → 좌우 빈 테두리 · 기기 px를 dpr로 나눔', () => {
    const v = containView(1600, 600, 960, 720, 2)
    expect(v.device).toEqual({ x: 400, y: 0, w: 800, h: 600 })
    expect(v.css).toEqual({ x: 200, y: 0, w: 400, h: 300 })
  })
  it('높은 canvas → 위아래 빈 테두리, 같은 비율이면 테두리 없음', () => {
    expect(containView(400, 800, 960, 540).css).toEqual({ x: 0, y: 287.5, w: 400, h: 225 })
    expect(containView(960, 540, 960, 540).css).toEqual({ x: 0, y: 0, w: 960, h: 540 })
  })
})
