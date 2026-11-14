/** CW-904 보기별 화면 기억(이 컴퓨터) — 등급 unit(jsdom localStorage). 믿지 않는 입력으로 읽는지 · 작품·보기가 섞이지 않는지 · 상한. */
import { beforeEach, describe, expect, it } from 'vitest'
import { VIEWPORT_KEY, loadViewports, saveViewports } from './viewport-memory.ts'

beforeEach(() => localStorage.clear())
describe('CW-904 viewport-memory', () => {
  it('작품마다·보기마다 따로 남고 다시 읽으면 그대로 · 다른 작품에는 없음', () => {
    saveViewports('A', new Map([['structure', { x: 10, y: -20, zoom: 0.8 }], ['split', { x: 300, y: 5, zoom: 1.5 }]]))
    saveViewports('B', new Map([['structure', { x: 1, y: 2, zoom: 1 }]]))
    expect([...loadViewports('A')]).toEqual([['structure', { x: 10, y: -20, zoom: 0.8 }], ['split', { x: 300, y: 5, zoom: 1.5 }]])
    expect(loadViewports('B').get('split')).toBeUndefined(); expect(loadViewports('C').size).toBe(0)
  })
  it('깨진·조작된 저장값은 버린다(숫자 아님·범위 밖·모양 다름) — 던지지 않음', () => {
    for (const bad of ['{', '[]', '{"v":2,"works":[]}', JSON.stringify({ v: 1, works: [['A', [['structure', { x: 'a', y: 0, zoom: 1 }], ['split', { x: 0, y: 0, zoom: 99 }], ['ok', { x: 1, y: 2, zoom: 1, extra: 'x' }]]], 'junk', [5, []]] })]) {
      localStorage.setItem(VIEWPORT_KEY, bad)
      expect(() => loadViewports('A')).not.toThrow()
    }
    expect([...loadViewports('A')]).toEqual([['ok', { x: 1, y: 2, zoom: 1 }]]) // 마지막 값에서 맞는 것만, 모르는 칸은 버림
  })
  it('작품 24개까지만(오래된 것부터 버림) · 방금 쓴 작품이 남는다', () => {
    for (let i = 0; i < 30; i++) saveViewports(`w${i}`, new Map([['structure', { x: i, y: 0, zoom: 1 }]]))
    expect(loadViewports('w29').get('structure')!.x).toBe(29); expect(loadViewports('w0').size).toBe(0); expect(loadViewports('w6').size).toBe(1)
    expect((JSON.parse(localStorage.getItem(VIEWPORT_KEY)!) as { works: unknown[] }).works).toHaveLength(24)
  })
})
