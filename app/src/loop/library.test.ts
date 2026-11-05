import { describe, expect, it } from 'vitest'
import { readLibraryChecked } from './library.ts'

describe('Q-05 깨진 라이브러리 기록', () => {
  it('읽을 수 없거나 일부 항목을 버리면 알리고 원래 기록을 돌려준다(덮어쓰기 전에 보관할 수 있게)', () => {
    const mem = (v: string | null) => ({ getItem: () => v })
    expect(readLibraryChecked(mem(null)).problem).toBeNull()
    expect(readLibraryChecked(mem('{bad')).problem).toMatchObject({ broken: true, raw: '{bad' })
    expect(readLibraryChecked(mem(JSON.stringify({ version: 2 }))).problem).toMatchObject({ broken: true })
    const r = readLibraryChecked(mem(JSON.stringify({ version: 1, items: [{ id: 'x' }, { nope: 1 }], externals: [] })))
    expect(r.problem).toMatchObject({ broken: false, dropped: 2 })
    expect(r.state.items).toEqual([])
    expect(readLibraryChecked(mem(JSON.stringify({ version: 1, items: [], externals: [] }))).problem).toBeNull()
  })
})
