// LIB-STORE-Q 옮기기·합치기·망가짐 보호. 등급 unit(가짜 저장소).
import { describe, expect, it } from 'vitest'
import { loadFromBackend, mergeLibraries, pickBackend, type LibraryBackend } from './library-backend.ts'
import { emptyLibrary, type LibraryItem, type LibraryState } from '../loop/library.ts'

const item = (id: string): LibraryItem => ({ id, kind: 'capture', name: id, nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 1, media: [], traits: { duration: 1, meanWind: 0, maxWind: 0, hesitations: 0, meanSpeed: 0 } as unknown as LibraryItem['traits'], preview: [1], record: { t: [0, 1], wind: [0, 0], speed: [0, 0], gaps: [], truncated: false, projectJson: '{}', revision: 0 } })
const lib = (...ids: string[]): LibraryState => ({ ...emptyLibrary(), items: ids.map(item) })
const fake = (json: string | null, error?: string) => {
  const writes: string[] = []
  const b: LibraryBackend = { kind: 'file', read: async () => ({ json, where: 'D:/Docs/Creative-Workstation/Library', ...(error ? { error } : {}) }), write: async (j) => { writes.push(j); return { ok: true } } }
  return { b, writes }
}

describe('LIB-STORE-Q', () => {
  it('새 저장소가 비어 있으면 예전 기록을 복사해 씀(예전 키는 이 함수가 건드리지 않음)', async () => {
    const { b, writes } = fake(null)
    const o = await loadFromBackend(b, lib('a', 'b'))
    expect(o).toMatchObject({ kind: 'migrated', where: 'D:/Docs/Creative-Workstation/Library' })
    expect(JSON.parse(writes[0]!).items.map((i: LibraryItem) => i.id)).toEqual(['a', 'b'])
  })
  it('이미 있으면 그것이 기준 + 읽기 전에 이번 실행에서 더한 것만 합침(같은 ID는 저장소 것)', async () => {
    const { b, writes } = fake(JSON.stringify(lib('x', 'a')))
    const o = await loadFromBackend(b, lib('new', 'a'))
    expect(o.kind === 'loaded' && o.state.items.map((i) => i.id)).toEqual(['new', 'x', 'a'])
    expect(writes).toEqual([])
    expect(mergeLibraries(lib('a'), lib('a')).items.length).toBe(1)
  })
  it('도구(skills)·끌기 조작기(controls)도 합침 — 저장소 것 + 이번 실행에서 더한 것(같은 ID는 저장소 것) · 다시 켜도 안 사라짐(PK-17 요청 0)', () => {
    const sk = (id: string, name = id) => ({ id, name }) as unknown as NonNullable<LibraryState['skills']>[number]
    const ct = (id: string) => ({ id, name: id, nodeKind: 'x', nodeId: 'n', x: null, y: null, gain: 1 }) as unknown as NonNullable<LibraryState['controls']>[number]
    const stored = { ...lib('a'), skills: [sk('s1', '저장소'), sk('s2')], controls: [ct('c1')] }
    const current = { ...lib('a'), skills: [sk('s1', '이번'), sk('s3')] }
    const m = mergeLibraries(stored, current)
    expect(m.skills!.map((s) => s.id)).toEqual(['s3', 's1', 's2'])
    expect(m.skills!.find((s) => s.id === 's1')!.name).toBe('저장소')
    expect(m.controls!.map((c) => c.id)).toEqual(['c1'])
    expect(mergeLibraries(lib('a'), lib('a'))).not.toHaveProperty('skills')
  })
  it('원리 기록(principles, 요청 PK-17 (3))도 합침 — principleId로, 같은 것은 저장소 것 · 빈 칸이면 안 만듦', () => {
    const pr = (principleId: string, claim = principleId) => ({ principleId, claim }) as unknown as NonNullable<LibraryState['principles']>[number]
    const m = mergeLibraries({ ...lib('a'), principles: [pr('p1', '저장소'), pr('p2')] }, { ...lib('a'), principles: [pr('p1', '이번'), pr('p3')] })
    expect(m.principles!.map((k) => k.principleId)).toEqual(['p3', 'p1', 'p2'])
    expect(m.principles!.find((k) => k.principleId === 'p1')!.claim).toBe('저장소')
    expect(m.principles!.every((k) => !('id' in k))).toBe(true)
    expect(mergeLibraries(lib('a'), lib('a'))).not.toHaveProperty('principles')
  })
  it('읽기 오류·망가진 형식·모양이 다른 항목이 있으면 쓰지 않음(덮어서 잃지 않게)', async () => {
    const e = fake(null, 'EACCES'); expect(await loadFromBackend(e.b, lib('a'))).toMatchObject({ kind: 'error' }); expect(e.writes).toEqual([])
    const broken = fake('{nope'); expect((await loadFromBackend(broken.b, lib('a'))).kind).toBe('error'); expect(broken.writes).toEqual([])
    const odd = fake(JSON.stringify({ version: 1, items: [item('ok'), { id: 'bad' }], externals: [] }))
    const o = await loadFromBackend(odd.b, lib())
    expect(o).toMatchObject({ kind: 'loaded', blockWrites: true })
    expect(o.kind === 'loaded' && o.note).toContain('파일에 쓰지 않아요')
  })
  it('고르기: 데스크톱 다리가 있으면 파일 · 없고 IndexedDB 있으면 그것 · 둘 다 없으면 null(예전 localStorage)', () => {
    const bridge = { libraryRead: async () => ({ json: null }), libraryWrite: async () => ({ ok: true }) }
    expect(pickBackend({ creativeConnections: bridge } as unknown as Window)?.kind).toBe('file')
    expect(pickBackend({ indexedDB: {} } as unknown as Window)?.kind).toBe('indexeddb')
    expect(pickBackend({} as Window)).toBeNull()
  })
})
