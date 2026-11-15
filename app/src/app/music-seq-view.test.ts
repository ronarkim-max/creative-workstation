import { describe, expect, it } from 'vitest'
import { cellLabel, condGlyph, stepAt } from './music-seq-view.ts'
import type { MusicTrack, Step } from '../model/music.ts'

const tr = (p: Partial<MusicTrack>): MusicTrack => ({ id: 't', name: '킥', color: 0, length: 16, div: '1/16', offset: 0, pitch: 36, velocity: 100, gate: 0.5, mode: 'poly', mute: false, solo: false, steps: [], chain: [], ...p } as unknown as MusicTrack)

describe('MUSIC-SEQ-DESIGN 보기 계산', () => {
  it('트랙별 재생 스텝: 길이로 돌고(폴리미터) 회차는 1부터', () => {
    expect(stepAt(tr({ length: 7 }), 960 * 9)).toEqual({ step: 2, cycle: 2 })
    expect(stepAt(tr({ length: 16 }), 960 * 9)).toEqual({ step: 9, cycle: 1 })
    expect(stepAt(tr({ length: 4, div: '1/8' }), 1920 * 5 + 10)).toEqual({ step: 1, cycle: 2 })
  })
  it('트랙 오프셋만큼 늦게 시작(그 앞은 재생 칸 없음) — 소리 계획(music-plan의 오프셋)과 같은 기준', () => {
    expect(stepAt(tr({ offset: 0.5 }), 400)).toEqual({ step: -1, cycle: 0 })
    expect(stepAt(tr({ offset: 0.5 }), 480 + 960)).toEqual({ step: 1, cycle: 1 })
  })
  it('셀 이름은 예전 앞부분("<트랙> <n>번 스텝: <상태>")을 지키고 뒤에 조건 종류·선택', () => {
    const s = { id: 's', state: 'on', cond: { kind: 'nth', at: 2, of: 4 }, prob: 0.5 } as Step
    expect(cellLabel(tr({}), s, 2, true)).toBe('킥 3번 스텝: 켬 · 확률 50% · 조건 2:4 · 선택됨')
    expect(cellLabel(tr({}), { id: 'x', state: 'off' } as Step, 0, false)).toBe('킥 1번 스텝: 끔')
    expect([condGlyph({ kind: 'first' }), condGlyph({ kind: 'fill' }), condGlyph({ kind: 'notfill' }), condGlyph(undefined)]).toEqual(['1st', 'F', '!F', ''])
  })
})
