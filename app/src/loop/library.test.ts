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

describe('Q-05/Q-29 라이브러리 내보내기·가져오기', () => {
  it('내보낸 파일을 다른 라이브러리에 더하고(덮지 않음), 같은 ID는 건너뛰고, 깨진 항목·상한·남의 파일을 알린다', async () => {
    const { exportLibrary, importLibrary, emptyLibrary, LIBRARY_FILE_KIND } = await import('./library.ts')
    const { tearExternal } = await import('./external-fragment.ts')
    const s = { ops: [{ path: '/a', name: 'a', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }
    const ext = tearExternal(s as never, 'td', '/a', [], { id: 'e1', now: 1 })
    const mine = { ...emptyLibrary(), externals: [ext] }
    const file = exportLibrary(mine)
    const r = importLibrary(emptyLibrary(), file)
    expect(r).toMatchObject({ added: 1, duplicates: 0, dropped: 0, over: 0 })
    if ('error' in r) return
    expect(r.state.externals[0]).toEqual(ext)
    expect(importLibrary(mine, file)).toMatchObject({ added: 0, duplicates: 1 })
    const broken = JSON.parse(file); broken.externals.push({ id: 'x' })
    expect(importLibrary(emptyLibrary(), JSON.stringify(broken))).toMatchObject({ added: 1, dropped: 1 })
    expect(importLibrary(emptyLibrary(), JSON.stringify({ version: 1, items: [], externals: [] }))).toEqual({ error: expect.stringContaining('종류 표시') })
    expect(importLibrary(emptyLibrary(), '{bad')).toEqual({ error: expect.stringContaining('JSON') })
    expect(JSON.parse(file).kind).toBe(LIBRARY_FILE_KIND)
  })
})
