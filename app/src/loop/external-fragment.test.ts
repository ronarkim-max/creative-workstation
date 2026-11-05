import { describe, expect, it } from 'vitest'
import { cleanExternal, tearExternal } from './external-fragment.ts'
import { addExternal, emptyLibrary, readLibrary, removeItem, renameItem, writeLibrary, LIBRARY_KEY, type LibraryState } from './library.ts'
import type { TdStructure } from './td-structure.ts'

const op = (name: string, family: string, inputs: string[] = [], refs: string[] = []) =>
  ({ path: `/p/${name}`, name, type: `x${family}`, family, x: 0, y: 0, inputs: inputs.map((n) => `/p/${n}`), refs: refs.map((n) => `/p/${n}`), pars: [{ name: 'k', label: 'K', value: 1, mode: 'constant' as const }] })
const snap = (): TdStructure => ({ v: 1, root: '/p/out', ops: [op('out', 'TOP', ['turn']), op('turn', 'TOP', ['look'], ['spin']), op('look', 'TOP', [], ['amount']), op('spin', 'CHOP', ['motion']), op('amount', 'CHOP'), op('motion', 'CHOP'), op('other', 'TOP')] })

describe('외부 조각 뜯기 (A2)', () => {
  it('고른 단계만: 바깥과 이어지던 자리(입력·참조)를 소켓으로 남긴다', () => {
    const f = tearExternal(snap(), 'td', '/p/turn', [], { id: 'x', now: 1 })
    expect(f.ops.map((o) => o.name)).toEqual(['turn'])
    expect(f.sockets).toEqual([{ kind: 'input', from: '/p/look', to: '/p/turn' }, { kind: 'ref', from: '/p/spin', to: '/p/turn' }])
    expect(f.name).toBe('turn (xTOP)')
    expect(f.tags).toEqual(['TouchDesigner'])
  })
  it('함께 넣은 위쪽 단계는 안쪽 연결이 되고, 고른 단계를 만들지 않는 것은 넣지 않는다', () => {
    const f = tearExternal(snap(), 'td', '/p/turn', ['/p/look', '/p/spin', '/p/other'], { id: 'x', now: 1 })
    expect(f.ops.map((o) => o.name).sort()).toEqual(['look', 'spin', 'turn'])
    expect(f.sockets).toEqual([{ kind: 'ref', from: '/p/amount', to: '/p/look' }, { kind: 'input', from: '/p/motion', to: '/p/spin' }])
  })
  it('원본 스냅숏을 바꾸지 않는다(복사본)', () => {
    const s = snap(); const f = tearExternal(s, 'td', '/p/turn', [], { id: 'x', now: 1 })
    f.ops[0]!.pars[0]!.value = 99
    expect(s.ops[1]!.pars[0]!.value).toBe(1)
  })
  it('없는 단계는 거절, 그림은 JPEG data URL만', () => {
    expect(() => tearExternal(snap(), 'td', '/p/nope', [], { id: 'x', now: 1 })).toThrow()
    expect(tearExternal(snap(), 'td', '/p/out', [], { id: 'x', now: 1, thumb: 'javascript:alert(1)' }).thumb).toBeUndefined()
    expect(tearExternal(snap(), 'td', '/p/out', [], { id: 'x', now: 1, thumb: 'data:image/jpeg;base64,AAAA' }).thumb).toBe('data:image/jpeg;base64,AAAA')
  })
  it('라이브러리: 잡은 것과 같은 저장소에 함께, 옛 저장본(외부 조각 없음)도 읽고, 손상된 조각은 버린다', () => {
    const mem = new Map<string, string>()
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    mem.set(LIBRARY_KEY, JSON.stringify({ version: 1, items: [] }))
    expect(readLibrary(st)).toEqual({ version: 1, items: [], externals: [] })
    let s = addExternal(emptyLibrary(), tearExternal(snap(), 'td', '/p/turn', ['/p/look'], { id: 'e1', now: 5 })) as LibraryState
    s = renameItem(s, 'e1', '돌아가는 무늬')
    expect(writeLibrary(st, s).ok).toBe(true)
    const raw = JSON.parse(mem.get(LIBRARY_KEY)!)
    raw.externals.push({ ...raw.externals[0], id: 'bad', rootPath: 'relative' }, { ...raw.externals[0], id: 'bad2', ops: [{ path: '/p/x' }] })
    mem.set(LIBRARY_KEY, JSON.stringify(raw))
    const back = readLibrary(st)
    expect(back.externals.map((e) => [e.id, e.name])).toEqual([['e1', '돌아가는 무늬']])
    expect(removeItem(back, 'e1').externals).toEqual([])
    expect(cleanExternal(back.externals[0])).toEqual(back.externals[0])
  })
})

describe('Q-10 조각에 담긴 것·안 담긴 것', () => {
  it('관찰한 것과 담지 않은 것·밖에 기대는 곳을 숨기지 않는다', async () => {
    const { fragmentFidelity, SNAPSHOT_PAR_CAP } = await import('./external-fragment.ts')
    const par = (i: number, expr?: string) => ({ name: `p${i}`, label: `p${i}`, value: 1, mode: expr ? 'expression' as const : 'constant' as const, ...(expr ? { expr } : {}) })
    const op = (path: string, family: string, inputs: string[] = [], refs: string[] = [], pars = [par(0)]) => ({ path, name: path.slice(1), type: 't', family, x: 0, y: 0, inputs, refs, pars })
    const td = { id: 'a', kind: 'external' as const, source: 'td' as const, name: 'n', nameEdited: false, folder: '', tags: [], createdAt: 0, rootPath: '/b',
      ops: [op('/a', 'TOP'), op('/b', 'DAT', ['/a', '/x'], ['/y'], [par(1, "op('y')[0]")])], sockets: [{ kind: 'input' as const, from: '/x', to: '/b' }, { kind: 'ref' as const, from: '/y', to: '/b' }] }
    const f = fragmentFidelity(td)
    expect(f.captured).toEqual(['단계 2개(종류·이름·자리)', '바꾼 값 2개', '식 1개(꽂으면 실행됨)', '안쪽 연결 1개'])
    expect(f.missing.join('|')).toContain('실행 중 상태')
    expect(f.missing.join('|')).toContain('DAT 안의 글')
    expect(f.outside).toHaveLength(2)
    const many = { ...td, ops: [op('/a', 'TOP', [], [], Array.from({ length: SNAPSHOT_PAR_CAP }, (_, i) => par(i)))], sockets: [] }
    expect(fragmentFidelity(many).missing.join('|')).toContain(`앞 ${SNAPSHOT_PAR_CAP}개만`)
    expect(fragmentFidelity(many).outside).toEqual([])
    const bl = fragmentFidelity({ ...td, source: 'blender', sockets: [{ kind: 'input', from: '/x', to: '/b' }] })
    expect(bl.missing[0]).toContain('메시 모양 자체')
    expect(bl.outside[0]).toContain('부모 물체 1개')
  })
})
