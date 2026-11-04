import { describe, expect, it } from 'vitest'
import { cleanMix, defaultMix, layerStyles, mainPicture, readMix } from './picture-mix.ts'

const both = { td: true, blender: true }
describe('여러 외부 화면 합성', () => {
  it('하나만 오면 섞지 않고 그 하나를 보통으로 보인다', () => {
    const s = layerStyles({ ...defaultMix(), mode: 'layer' }, { td: false, blender: true })
    expect(s.td.visible).toBe(false)
    expect(s.blender).toMatchObject({ visible: true, blend: 'normal', opacity: 1, clearEdges: false })
  })
  it('앞에 하나: 고른 것만, 고른 것이 안 오면 오는 것', () => {
    const s = layerStyles({ ...defaultMix(), front: 'blender' }, both)
    expect([s.td.visible, s.blender.visible]).toEqual([false, true])
    expect(mainPicture({ ...defaultMix(), front: 'blender' }, { td: true, blender: false })).toBe('td')
  })
  it('겹치기: 아래는 보통·불투명, 위는 고른 섞는 방식·투명도·빈 테두리 투명, 위가 기준 화면', () => {
    const mix = { ...defaultMix(), mode: 'layer' as const, top: 'td' as const, blend: 'difference' as const, opacity: 0.4 }
    const s = layerStyles(mix, both)
    expect(s.blender).toMatchObject({ visible: true, z: 1, blend: 'normal', opacity: 1 })
    expect(s.td).toMatchObject({ visible: true, z: 2, blend: 'difference', opacity: 0.4, clearEdges: true })
    expect(mainPicture(mix, both)).toBe('td')
  })
  it('저장본이 손상·조작돼도 기본값으로(투명도는 0~1로)', () => {
    expect(cleanMix({ mode: 'x', blend: 'evil', opacity: 7, top: 'max' })).toEqual({ ...defaultMix(), opacity: 1 })
    expect(cleanMix({ mode: 'layer', opacity: -2 }).opacity).toBe(0)
    expect(readMix({ getItem: () => '{broken' })).toEqual(defaultMix())
    expect(readMix({ getItem: () => { throw new Error('blocked') } })).toEqual(defaultMix())
  })
})
