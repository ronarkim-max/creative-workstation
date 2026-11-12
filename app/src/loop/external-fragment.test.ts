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
  it('TEAR-SEPARATE-01: 움직임 단계만 뜯으면 곡선 표본이 조각에 남고(저장 뒤에도), 표본이 다르면 지문이 다르고, 틀린 표본은 버린다', () => {
    const keys: [number, number][] = [[1, 0], [13, 2], [25, 4]]
    const motion = { ...op('motion', 'ANIM'), pars: [{ name: 'location_z', label: 'z', value: 0, mode: 'constant' as const, keys }] }
    const s: TdStructure = { v: 1, root: '/p/cube', ops: [{ ...op('cube', 'OBJ', [], ['motion']) }, motion] }
    const f = tearExternal(s, 'blender', '/p/motion', [], { id: 'm', now: 1 })
    expect(f.ops.map((o) => o.family)).toEqual(['ANIM']) // 물체는 함께 오지 않는다
    expect(f.ops[0]!.pars[0]!.keys).toEqual(keys)
    expect(cleanExternal(JSON.parse(JSON.stringify(f)))).toEqual(f)
    const other = tearExternal({ ...s, ops: [s.ops[0]!, { ...motion, pars: [{ ...motion.pars[0]!, keys: [[1, 0], [25, 9]] }] }] }, 'blender', '/p/motion', [], { id: 'm', now: 1 })
    expect(other.lineage!.hash).not.toBe(f.lineage!.hash)
    for (const bad of [[[1, 0]], [[5, 0], [1, 1]], [[1, 0], [2, Number.NaN]], 'x'])
      expect(cleanExternal(JSON.parse(JSON.stringify({ ...f, ops: [{ ...f.ops[0]!, pars: [{ ...f.ops[0]!.pars[0]!, keys: bad }] }] })))!.ops[0]!.pars[0]!.keys).toBeUndefined()
  })
  it('EXT-TEAR-ANY(R3): Max 상자·Live 장치 단계도 뜯어 보관(값·계보 그대로, 저장 왕복) — 꽂을 수 없다고 이유와 함께 말함', async () => {
    const { externalClosure, fragmentFidelity } = await import('./external-fragment.ts')
    const s: TdStructure = { v: 1, root: '/max', ops: [{ ...op('freq', 'BOX'), pars: [{ name: 'value', label: '값', value: 220, mode: 'constant' as const }] }, op('osc', 'BOX', ['freq'])] }
    const f = tearExternal(s, 'max', '/p/osc', ['/p/freq'], { id: 'mx', now: 1 })
    expect(f.source).toBe('max'); expect(f.tags).toEqual(['Max']); expect(f.ops.map((o) => o.name).sort()).toEqual(['freq', 'osc'])
    expect(cleanExternal(JSON.parse(JSON.stringify(f)))).toEqual(f)
    expect(externalClosure(f).runnable).toEqual({ ok: false, reasons: [expect.stringContaining('Max 조각은 아직 꽂지 못함')] })
    expect(fragmentFidelity(f).missing.join(' ')).toContain('Max에 꽂기는 아직 없음')
    const live = tearExternal({ v: 1, root: '/live', ops: [op('dev', 'DEVICE')] }, 'ableton', '/p/dev', [], { id: 'lv', now: 1 })
    expect(live.tags).toEqual(['Ableton Live'])
    expect(fragmentFidelity(live).missing.join(' ')).toContain('클립의 음표')
    expect(cleanExternal({ ...JSON.parse(JSON.stringify(f)), source: 'photoshop' })).toBeNull()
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

describe('Q-10 · CUT-01 외부 조각을 Closure로 (Interface · Bindings · Lineage · 유효성 3단계)', () => {
  const tdOp = (name: string, type: string, family: string, inputs: string[] = [], refs: string[] = [], pars: TdStructure['ops'][number]['pars'] = []) =>
    ({ path: `/p/${name}`, name, type, family, x: 0, y: 0, inputs: inputs.map((n) => `/p/${n}`), refs: refs.map((n) => `/p/${n}`), pars })
  const world = (): TdStructure => ({ v: 1, root: '/p', ops: [
    tdOp('src', 'moviefileinTOP', 'TOP', [], [], [{ name: 'file', label: 'File', value: 'C:/clips/a.mov', mode: 'constant' }]),
    tdOp('fb', 'feedbackTOP', 'TOP', ['src']),
    tdOp('turn', 'transformTOP', 'TOP', ['fb'], ['spin'], [{ name: 'rotate', label: 'Rotate', value: 0, mode: 'expression', expr: "op('spin')[0]" }]),
    tdOp('spin', 'speedCHOP', 'CHOP'),
    tdOp('send', 'oscoutCHOP', 'CHOP', ['spin']),
  ] })

  it('뜯을 때 계보(원본 뿌리·원래 경로·내용 지문)를 남기고, 저장해 다시 읽어도 그대로', () => {
    const f = tearExternal(world(), 'td', '/p/turn', ['/p/fb'], { id: 'c1', now: 1000 })
    expect(f.lineage).toMatchObject({ structureRoot: '/p', paths: ['/p/fb', '/p/turn'], tornAt: 1000 })
    expect(f.lineage!.hash).toMatch(/^[0-9a-f]{8}$/)
    expect(cleanExternal(JSON.parse(JSON.stringify(f)))).toEqual(f)
    const { lineage: _drop, ...old } = f
    expect(cleanExternal(old)!.lineage).toBeUndefined() // 옛 조각도 그대로 읽힘
    expect(cleanExternal({ ...f, lineage: { ...f.lineage, paths: ['relative'] } })!.lineage).toBeUndefined() // 손상된 계보만 버림
  })

  it('지문은 종류·값·식·연결에 반응하고 화면 위치에는 반응하지 않는다', async () => {
    const { contentHash } = await import('./external-fragment.ts')
    const a = world().ops
    expect(contentHash(a.map((o) => ({ ...o, x: o.x + 50 })))).toBe(contentHash(a))
    expect(contentHash([...a].reverse())).toBe(contentHash(a))
    expect(contentHash(a.map((o) => (o.name === 'turn' ? { ...o, pars: [{ ...o.pars[0]!, expr: "op('spin')[0]*2" }] } : o)))).not.toBe(contentHash(a))
  })

  it('Interface: 바깥 입력·식 참조·상태를 쌓는 단계(짐작 표시)·장치·식·파일을 요구로 드러낸다', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const all = tearExternal(world(), 'td', '/p/turn', ['/p/fb', '/p/src'], { id: 'c2', now: 1 })
    const c = externalClosure(all)
    const kinds = c.interface.map((n) => `${n.what}@${n.at.slice(3)}${n.guessed ? '?' : ''}`)
    expect(kinds).toEqual(['ref@turn', 'resource@src', 'state@fb?', 'effect@turn'])
    expect(c.interface.find((n) => n.what === 'resource')!.detail).toContain('C:/clips/a.mov')
    const dev = tearExternal(world(), 'td', '/p/send', ['/p/spin'], { id: 'c3', now: 1 })
    expect(externalClosure(dev).interface.map((n) => `${n.what}@${n.at.slice(3)}${n.guessed ? '?' : ''}`)).toEqual(['state@spin?', 'effect@send?'])
  })

  it('Bindings: 지금 구조에서 각 요구를 무엇으로 채우는지 — 바깥 자리가 없어졌으면 실행 가능하지 않다고 말함', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const f = tearExternal(world(), 'td', '/p/turn', [], { id: 'c4', now: 1 })
    const ok = externalClosure(f, world())
    expect(ok.bindings.map((b) => [b.need.what, b.filledBy, b.ok])).toEqual([['input', '지금 결과(우리 out_picture 앞)', true], ['ref', '원래 자리 /p/spin(지금 있음)', true]])
    expect(ok.runnable).toEqual({ ok: true, reasons: [] })
    const gone = { ...world(), ops: world().ops.filter((o) => o.name !== 'spin') }
    const bad = externalClosure(f, gone)
    expect(bad.runnable.ok).toBe(false)
    expect(bad.runnable.reasons.join('|')).toContain('/p/spin — 지금 없음')
    expect(externalClosure(f).runnable.ok).toBe('unverified') // 구조를 못 받았으면 모른다고
  })

  it('유효성 3단계: 편집은 늘 가능, CHOP으로 끝나면 결과 화면에 실행 못 함, 재현은 측정 전엔 늘 "확인 안 됨"', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const chop = tearExternal(world(), 'td', '/p/spin', [], { id: 'c5', now: 1 })
    const c = externalClosure(chop, world())
    expect(c.editable.ok).toBe(true)
    expect(c.runnable.ok).toBe(false)
    expect(c.runnable.reasons[0]).toContain('TOP')
    expect(c.reproducible.ok).toBe('unverified')
    expect(c.reproducible.reasons.join('|')).toContain('상태를 쌓는 종류')
    expect(c.reproducible.reasons.at(-1)).toContain('측정으로만')
  })

  it('Lineage: 원본이 그 뒤 바뀌었는지 지금 구조와 지문으로 비교(바뀜·그대로·일부 없음), 옛 조각은 계보 없음', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const f = tearExternal(world(), 'td', '/p/turn', ['/p/fb'], { id: 'c6', now: 1 })
    expect(externalClosure(f, world()).lineage.changedSince).toBe(false)
    const moved = { ...world(), ops: world().ops.map((o) => ({ ...o, x: 99 })) }
    expect(externalClosure(f, moved).lineage.changedSince).toBe(false)
    const edited = { ...world(), ops: world().ops.map((o) => (o.name === 'fb' ? { ...o, inputs: [] } : o)) }
    expect(externalClosure(f, edited).lineage.changedSince).toBe(true)
    expect(externalClosure(f, edited).lineage.note).toContain('원본이 그 뒤 바뀜')
    expect(externalClosure(f, { ...world(), ops: world().ops.filter((o) => o.name !== 'fb') }).lineage.changedSince).toBeNull()
    const { lineage: _l, ...old } = f
    expect(externalClosure(old as typeof f).lineage).toEqual({ known: false, changedSince: null, note: '계보 없음(2026-11-06 이전에 뜯은 조각)' })
  })

  it('Blender: 상태를 쌓는 모디파이어(CLOTH 등)를 짐작해 표시, 부모는 이어지지 않음', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const s: TdStructure = { v: 1, root: '/Scene', ops: [
      { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: ['/Empty'], refs: [], pars: [] },
      { path: '/Cube/Cloth', name: 'Cloth', type: 'CLOTH', family: 'MOD', x: 1, y: 0, inputs: ['/Cube'], refs: [], pars: [] },
      { path: '/Empty', name: 'Empty', type: 'EMPTY', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [] },
    ] }
    const f = tearExternal(s, 'blender', '/Cube/Cloth', ['/Cube'], { id: 'b1', now: 1 })
    const c = externalClosure(f, s)
    expect(c.interface.map((n) => `${n.what}${n.guessed ? '?' : ''}`)).toEqual(['input', 'state?'])
    expect(c.bindings[0]!.filledBy).toContain('이어지지 않음')
    expect(c.runnable.ok).toBe(true)
  })
})

describe('BIND-EDIT-01 사람이 고른 채우기', () => {
  const op = (name: string, family = 'TOP', inputs: string[] = []) => ({ path: `/p/${name}`, name, type: `x${family}`, family, x: 0, y: 0, inputs: inputs.map((n) => `/p/${n}`), refs: [], pars: [] })
  const now: TdStructure = { v: 1, root: '/p', ops: [op('a'), op('b'), op('mix', 'TOP', ['a', 'b']), op('other')] }
  it('열쇠는 단계 경로|입력 번호, 고른 것이 채우기·실행 가능에 그대로 반영된다', async () => {
    const { bindKey, externalClosure } = await import('./external-fragment.ts')
    const f = tearExternal(now, 'td', '/p/mix', [], { id: 'm', now: 1 })
    const c0 = externalClosure(f, now)
    expect(c0.interface.filter((n) => n.what === 'input').map(bindKey)).toEqual(['/p/mix|0', '/p/mix|1'])
    expect(c0.bindings.map((b) => b.filledBy)).toEqual(['지금 결과(우리 out_picture 앞)', '원래 자리 /p/b(지금 있음)'])
    const c1 = externalClosure(f, now, { '/p/mix|0': 'none', '/p/mix|1': '/p/other' })
    expect(c1.bindings.map((b) => [b.filledBy, b.ok])).toEqual([['비워 둠(사람이 고름)', true], ['/p/other(사람이 고름, 지금 있음)', true]])
    const c2 = externalClosure(f, now, { '/p/mix|1': '/p/gone' })
    expect(c2.runnable.ok).toBe(false)
    expect(c2.runnable.reasons.join('|')).toContain('/p/gone(사람이 고름) — 지금 없음')
    const c3 = externalClosure(f, now, { '/p/mix|1': '/cw_probe/out_picture' })
    expect(c3.runnable.reasons.join('|')).toContain('우리 출력 줄이라 고를 수 없음')
  })
  it('CHOP 단계의 바깥 입력은 "지금 결과"(그림)로 자동 채우지 않는다', async () => {
    const { externalClosure } = await import('./external-fragment.ts')
    const s: TdStructure = { v: 1, root: '/p', ops: [op('src', 'CHOP'), op('lag', 'CHOP', ['src']), op('out', 'TOP', ['lag'])] }
    const f = tearExternal(s, 'td', '/p/out', ['/p/lag'], { id: 'l', now: 1 })
    expect(externalClosure(f, s).bindings[0]!.filledBy).toBe('원래 자리 /p/src(지금 있음)')
  })
})

// PK-16 요청 (c) 반영(I2 2026-11-09): 외부 조각에 그 구조에서 찾은 원리(KnowledgeRecord)를 붙이는 선택 칸
describe('PK-16 외부 조각의 knowledge 칸(선택 · 옛 저장 그대로)', () => {
  it('저장 → 다시 읽기 왕복 · 손으로 붙인 실험 등급(실험 기록 없음)과 모양이 틀린 기록은 버림 · 옛 항목은 칸이 없음', async () => {
    const { default: toeText } = await import('./toe-source.fixture.json?raw')
    const { parseToeReply, toeCandidates } = await import('./toe-source.ts')
    const { recordOf } = await import('./blend-toe-knowledge.ts')
    const r = parseToeReply(JSON.parse(toeText)); if (!r.ok) throw new Error(r.unknown)
    const rec = recordOf(toeCandidates(r.analysis)[0]!, { app: 'touchdesigner', appVersion: null, adapter: r.analysis.adapter, file: r.analysis.folder, sha256: null }, 1000)
    const forged = { ...rec, principleId: 'forged', evidence: [...rec.evidence, { operation: 'read-structure', environment: 'x', grade: 'EXPERIMENT_SUPPORTED' }] }
    const mem = new Map<string, string>()
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    const old = tearExternal(snap(), 'td', '/p/turn', [], { id: 'old', now: 1 })
    expect(old).not.toHaveProperty('knowledge')
    let s = addExternal(emptyLibrary(), old) as LibraryState
    s = addExternal(s, { ...tearExternal(snap(), 'td', '/p/look', [], { id: 'k', now: 2 }), knowledge: [rec] }) as LibraryState
    expect(writeLibrary(st, s).ok).toBe(true)
    const raw = JSON.parse(mem.get(LIBRARY_KEY)!)
    const k = raw.externals.find((e: { id: string }) => e.id === 'k')
    k.knowledge.push(forged, { claim: 'no id' }, 7)
    mem.set(LIBRARY_KEY, JSON.stringify(raw))
    const back = readLibrary(st)
    expect(back.externals.find((e) => e.id === 'old')).not.toHaveProperty('knowledge')
    const got = back.externals.find((e) => e.id === 'k')!
    expect(got.knowledge!.map((x) => x.principleId)).toEqual([rec.principleId])
    expect(got.knowledge![0]).toEqual(rec)
    expect(cleanExternal({ ...got, knowledge: Array(40).fill(rec) })!.knowledge).toHaveLength(16)
  })
})
