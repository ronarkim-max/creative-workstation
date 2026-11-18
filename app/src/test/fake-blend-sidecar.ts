/**
 * BLEND-EMBED-01(#112) 시험용 가짜 사이드카 — 진짜 Blender가 아님(등급을 섞지 않음). 단위 시험과 e2e(addInitScript)가 같이 씀:
 * 함수 하나가 바깥 것을 쓰지 않아야 Playwright가 브라우저로 보낼 수 있다.
 * 장면: 물체 Tree · 수정자 GeometryNodes · 그룹 Branch
 *   Group Input(Spread) ─┐
 *   Grid(Size, Vertices) → Set Position(Geometry, Offset Z) → Group Output
 *   Math(Value, Value) — 연결 안 됨(값만)
 * 메시: Set Position이 Grid에 이어져 있으면 바닥 사각형 크기 = Grid.Size, 꼭대기 높이 = Offset Z + Spread(사각뿔).
 *       Grid가 끊기면 작은 점 삼각형 하나만(결과가 눈에 띄게 달라짐).
 */
export interface FakeBlendOptions { evalDelayMs?: number; staleOnce?: boolean; withMissing?: boolean }

export function installFakeBlend(opts: FakeBlendOptions = {}) {
  type V = number | number[] | boolean | null
  type Sock = { name: string; index: number; dir: 'in' | 'out'; type: string; value?: V; linked: boolean; editable: boolean }
  type Node = { name: string; type: string; label: string; location: [number, number]; inputs: Sock[]; outputs: Sock[] }
  type Ref = { node: string; socket: string; dir: 'in' | 'out'; index: number }
  const pristine = () => {
    const s = (name: string, index: number, dir: 'in' | 'out', type: string, value?: V): Sock => ({ name, index, dir, type, ...(value !== undefined ? { value } : {}), linked: false, editable: dir === 'in' && type !== 'GEOMETRY' })
    const nodes: Node[] = [
      { name: 'Group Input', type: 'NodeGroupInput', label: '', location: [-600, 0], inputs: [], outputs: [s('Geometry', 0, 'out', 'GEOMETRY'), s('Spread', 1, 'out', 'VALUE')] },
      { name: 'Grid', type: 'GeometryNodeMeshGrid', label: '', location: [-400, 200], inputs: [s('Size', 0, 'in', 'VALUE', 2), s('Vertices', 1, 'in', 'INT', 3)], outputs: [s('Mesh', 0, 'out', 'GEOMETRY')] },
      { name: 'Math', type: 'ShaderNodeMath', label: '', location: [-400, -200], inputs: [s('Value', 0, 'in', 'VALUE', 0.5), s('Value', 1, 'in', 'VALUE', 0.2)], outputs: [s('Value', 0, 'out', 'VALUE')] },
      { name: 'Set Position', type: 'GeometryNodeSetPosition', label: '', location: [-150, 100], inputs: [s('Geometry', 0, 'in', 'GEOMETRY'), s('Offset Z', 1, 'in', 'VALUE', 0.3)], outputs: [s('Geometry', 0, 'out', 'GEOMETRY')] },
      { name: 'Group Output', type: 'NodeGroupOutput', label: '', location: [100, 100], inputs: [s('Geometry', 0, 'in', 'GEOMETRY')], outputs: [] },
    ]
    const links: { from: Ref; to: Ref }[] = [
      { from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Set Position', socket: 'Geometry', dir: 'in', index: 0 } },
      { from: { node: 'Set Position', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } },
    ]
    return { nodes, links, iface: { Spread: 0.5 } as Record<string, number> }
  }
  let st = pristine(), opened = false, staleLeft = !!opts.staleOnce
  const sha = 'b'.repeat(64)
  const same = (a: Ref, b: Ref) => a.node === b.node && a.dir === b.dir && a.index === b.index
  const relink = () => { for (const n of st.nodes) for (const x of [...n.inputs, ...n.outputs]) x.linked = st.links.some((l) => same(x.dir === 'in' ? l.to : l.from, { node: n.name, socket: x.name, dir: x.dir, index: x.index })) }
  relink()
  const val = (node: string, i: number) => Number(st.nodes.find((n) => n.name === node)!.inputs[i]!.value)
  const scene = () => ({ file: { name: 'tree.blend', sha256: sha, blenderVersion: '4.2.3' },
    objects: [{ name: 'Tree', type: 'MESH', modifiers: [{ name: 'GeometryNodes', type: 'NODES', group: 'Branch' }], location: [0, 0, 0] }, { name: 'Camera', type: 'CAMERA', modifiers: [], location: [0, -6, 2] }],
    groups: [{ name: 'Branch', nodes: structuredClone(st.nodes), links: structuredClone(st.links), interface: [{ name: 'Geometry', index: 0, type: 'GEOMETRY', dir: 'in' }, { name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: st.iface.Spread, min: 0, max: 2 }, { name: 'Geometry', index: 0, type: 'GEOMETRY', dir: 'out' }] }],
    missing: opts.withMissing ? ['textures/bark.png'] : [], unsupported: [] })
  const mesh = () => {
    const out = st.links.some((l) => l.to.node === 'Group Output'), grid = st.links.some((l) => l.from.node === 'Grid' && l.to.node === 'Set Position')
    if (!out) return { object: 'Tree', positions: [], indices: [] }
    if (!grid) return { object: 'Tree', positions: [0, 0, 0, 0.1, 0, 0, 0, 0, 0.1], indices: [0, 1, 2] }
    const h = val('Grid', 0) / 2, top = val('Set Position', 1) + (st.iface.Spread ?? 0)
    return { object: 'Tree', positions: [-h, -h, 0, h, -h, 0, h, h, 0, -h, h, 0, 0, 0, top], indices: [0, 2, 1, 0, 3, 2, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4] }
  }
  const apply = (e: { op: string; node?: string; socket?: number; value?: V; input?: string; from?: Ref; to?: Ref }): string | null => {
    if (e.op === 'set-input') { const n = st.nodes.find((q) => q.name === e.node), s = n?.inputs.find((q) => q.index === e.socket); if (!s) return 'no socket'; s.value = e.value as V; return null }
    if (e.op === 'set-interface') { st.iface[e.input!] = Number(e.value); return null }
    if (e.op === 'unlink') { const i = st.links.findIndex((l) => same(l.from, e.from!) && same(l.to, e.to!)); if (i < 0) return 'no link'; st.links.splice(i, 1); relink(); return null }
    if (e.op === 'link') { if (st.links.some((l) => same(l.to, e.to!))) return 'input occupied'; st.links.push({ from: e.from!, to: e.to! }); relink(); return null }
    return 'bad op'
  }
  const log: unknown[] = []
  const g = globalThis as unknown as { creativeConnections?: Record<string, unknown>; __fakeBlend?: unknown }
  const heard = new Set<(s: { state: string; reopened?: string }) => void>()
  /** restart(): 진짜 관리자처럼 — 멈췄다 다시 켜 사본만 다시 엶(편집은 사라짐) → 'restarted'를 밂 */
  g.__fakeBlend = { log, state: () => st, restart: () => { st = pristine(); relink(); for (const f of heard) f({ state: 'restarted', reopened: 'tree.blend' }) } }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  g.creativeConnections = {
    ...(g.creativeConnections ?? {}),
    blendStatus: async () => ({ state: 'ready', version: '4.2.3' }),
    onBlendState: (f: (s: { state: string; reopened?: string }) => void) => { heard.add(f); return () => { heard.delete(f) } },
    blendImport: async () => ({ status: 'ok', copy: 'blend/tree-bbbbbbbb.blend', source: { name: 'tree.blend', sha256: sha }, blenderVersion: '4.2.3' }),
    blendRenderImage: async () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    blendRequest: async (req: { id: number; gen: { work: string; seq: number }; type: string; edits?: unknown[]; out?: string }) => {
      log.push(structuredClone(req))
      const base = { id: req.id, gen: req.gen }
      if (req.type === 'open') { st = pristine(); relink(); opened = true; return { ...base, ok: true, type: 'done' } }
      if (!opened) return { ...base, ok: false, error: 'nothing open', code: 'bad-request' }
      if (req.type === 'read') return { ...base, ok: true, type: 'scene', scene: scene() }
      if (req.type === 'edit') { for (const e of req.edits ?? []) { const bad = apply(e as never); if (bad) return { ...base, ok: false, error: bad, code: 'bad-request' } } return { ...base, ok: true, type: 'done' } }
      if (req.type === 'evaluate') {
        if (opts.evalDelayMs) await wait(opts.evalDelayMs)
        if (staleLeft) { staleLeft = false; return { ...base, gen: { ...req.gen, seq: req.gen.seq - 1 }, ok: true, type: 'evaluated', meshes: [mesh()], measures: [], ms: 1 } }
        const m = mesh(), zs = m.positions.filter((_, i) => i % 3 === 2)
        return { ...base, ok: true, type: 'evaluated', meshes: [m], measures: [{ name: 'vertex-count', object: 'Tree', value: m.positions.length / 3 }, { name: 'bbox-height', object: 'Tree', value: zs.length ? Math.max(...zs) - Math.min(...zs) : 0 }], ms: opts.evalDelayMs ?? 3 }
      }
      if (req.type === 'render') return { ...base, ok: true, type: 'rendered', out: req.out!, ms: 42 }
      // TRACE-01: 가짜 답(모양만 — 진짜 구조·꺼 보기는 integrations/tests/test_blender_trace.py와 e2e blend-embed-real). 장면 상태는 건드리지 않음
      if (req.type === 'trace') {
        const t = req as unknown as { what: string; object?: string; only?: string[] }
        if (t.what === 'object') return { ...base, ok: true, type: 'traced', what: 'object', trace: { object: t.object, type: 'MESH', visible: true, cameras: [], rows: [{ kind: 'modifier', name: 'GeometryNodes', grade: 'structure', why: '모디파이어 1번째', index: 0, modType: 'NODES', group: 'Branch' }] } }
        if (t.what === 'ablate') return { ...base, ok: true, type: 'traced', what: 'ablate', ablation: { ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, base: { measures: [], hash: 'fake' }, restored: true,
          results: (t.only ?? ['node:Grid']).map((id) => ({ id, kind: 'node-mute', label: id.slice(5), onPath: true, changed: true, effects: [{ object: 'Tree', gone: true }], measures: [] })) } }
        return { ...base, ok: false, error: 'trace.what', code: 'bad-request' }
      }
      return { ...base, ok: true, type: 'done' }
    },
  }
}
