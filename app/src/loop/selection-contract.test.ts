// PK-05 결과 선택 계약 v0: 화면 → 그림 픽셀(빈 테두리는 null) · 답 검사(모르면 이유, 여럿이면 왜). 등급: unit.
import { describe, expect, it } from 'vitest'
import { framePixel, replyProblems, type FrameManifest, type SelectionReply } from './selection-contract.ts'

const f: FrameManifest = { source: 'td', frameId: 7, width: 960, height: 540, view: { x: 100, y: 50, w: 480, h: 270 }, receivedAt: 0 }
const owner = { engineId: 'td' as const, objectPath: '/cw_probe/out', access: 'OBSERVABLE_ONLY' as const, readPermission: true, writePermission: false }

describe('PK-05 선택 계약 v0', () => {
  it('화면 좌표를 그 장의 픽셀로 — 맞춤 영역 밖(빈 테두리)은 null', () => {
    expect(framePixel(f, 100, 50)).toEqual({ px: 0, py: 0 })
    expect(framePixel(f, 340, 185)).toEqual({ px: 480, py: 270 })
    expect(framePixel(f, 99, 60)).toBeNull(); expect(framePixel(f, 580, 60)).toBeNull()
  })
  it('답 검사: 후보 없으면 이유 필수 · 여럿이면 ambiguous 또는 weight · 소리 구간 정수 start<end', () => {
    const base = { query: { kind: 'pixel', frame: f, x: 0, y: 0 } } as const
    expect(replyProblems({ ...base, candidates: [] })).toHaveLength(1)
    expect(replyProblems({ ...base, candidates: [], unknown: '오래된 장' })).toEqual([])
    const two: SelectionReply = { ...base, candidates: [{ owner, evidence: 'RUNTIME_OBSERVED', why: 'a' }, { owner, evidence: 'HYPOTHESIS', why: 'b' }] }
    expect(replyProblems(two)).toHaveLength(1)
    expect(replyProblems({ ...two, ambiguous: '두 소스가 더해진 픽셀' })).toEqual([])
    const audio: SelectionReply = { query: { kind: 'audio-window', window: { clockId: 'app-audio:0', sampleRate: 48000, startSample: 100, endSample: 50 } }, candidates: [], unknown: 'x' }
    expect(replyProblems(audio).join()).toMatch(/start < end/)
  })
})
