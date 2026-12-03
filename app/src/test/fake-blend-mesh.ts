/**
 * D8-B·C 시험용 가짜 메시 편집(진짜 Blender가 아님 — 진짜 bmesh는 integrations/tests/test_blender_mesh_edit.py). installFakeBlend 뒤에 깔아
 * 그 가짜 사이드카의 blendRequest를 감쌈: `mesh` 요청과 edit 안의 mesh-verts·mesh-op·mesh-restore만 여기서 받고 나머지는 그대로 넘김.
 * Tree의 기본 메시 = 반 변 0.5 상자(점 8 · 변 12 · 면 6) · 물체 위치를 따름. 위상 연산은 점·변 수만 Blender처럼 바뀜(모양만).
 * 함수 하나가 바깥 것을 쓰지 않음(Playwright addInitScript로 브라우저에 보냄).
 */
export interface FakeBlendMeshOptions { /** Tree 메시가 셰이프 키를 가짐 — 편집 모드가 이유와 거절하는지 */ meshShapeKeys?: boolean; /** 위상 연산 미리 시험이 속성을 잃는다고 답함 */ meshLosesAttr?: boolean }
export function installFakeBlendMesh(opts: FakeBlendMeshOptions = {}) {
  type Cage = { co: number[]; edges: number[]; faces: number[]; sizes: number[] }
  type Req = { id: number; gen: unknown; type: string; edits?: Record<string, unknown>[]; object?: string; try?: Record<string, unknown> }
  const box = (): Cage => ({ co: [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v) => v * 0.5), edges: [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7], faces: [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7], sizes: [4, 4, 4, 4, 4, 4] })
  let cage = box()
  const ckpts = new Map<string, Cage>()
  const topoOf = (c: Cage) => { const t = JSON.stringify([c.co.length, c.edges, c.faces, c.sizes]); let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h.toString(16).padStart(8, '0').repeat(5) }
  const SHAPE = '셰이프 키 2개가 있어요 — 기본 모양만 고치면 키와 어긋나서, 셰이프 키가 있는 메시는 Blender 창에서 고쳐요'
  /** 밀어내기 = 고른 점 복사 + 잇는 변 · 합치기 = 고른 점 → 가운데 한 점 · 나누기 = 고른 변 가운데 점 */
  const meshOp = (c: Cage, x0: Record<string, unknown>): string | null => {
    let x = x0
    if (x.kind === 'merge-first' || x.kind === 'merge-last' || x.kind === 'merge-distance') x = { ...x, kind: 'merge' } // 가짜: 가운데로 합치기와 같은 모양
    const pick = new Set(x.verts as number[]), n = c.co.length / 3
    const es: number[] = []; for (let k = 0; k < c.edges.length; k += 2) if (pick.has(c.edges[k]!) && pick.has(c.edges[k + 1]!)) es.push(k)
    if (x.kind === 'extrude') {
      const off = (x.offset as number[] | undefined) ?? [0, 0, 0], map = new Map<number, number>()
      ;[...pick].sort((a, b) => a - b).forEach((i, k) => { map.set(i, n + k); c.co.push(c.co[3 * i]! + off[0]!, c.co[3 * i + 1]! + off[1]!, c.co[3 * i + 2]! + off[2]!); c.edges.push(i, n + k) })
      for (const k of es) c.edges.push(map.get(c.edges[k]!)!, map.get(c.edges[k + 1]!)!)
      return null
    }
    if (x.kind === 'merge') {
      if (pick.size < 2) return '합치기: 점을 둘 이상 골라요'
      const keep = Math.min(...pick), m = [0, 1, 2].map((j) => [...pick].reduce((t, i) => t + c.co[3 * i + j]!, 0) / pick.size)
      const remap: number[] = []; let at = 0; for (let i = 0; i < n; i++) remap.push(pick.has(i) && i !== keep ? -1 : at++)
      const R = (i: number) => remap[pick.has(i) ? keep : i]!
      const co: number[] = []; for (let i = 0; i < n; i++) if (remap[i]! >= 0) co.push(...(i === keep ? m : [c.co[3 * i]!, c.co[3 * i + 1]!, c.co[3 * i + 2]!]))
      const edges: number[] = []; for (let k = 0; k < c.edges.length; k += 2) { const a = R(c.edges[k]!), b = R(c.edges[k + 1]!); if (a !== b) edges.push(a, b) }
      const faces: number[] = [], sizes: number[] = []; let s0 = 0
      for (const z of c.sizes) { const f = [...new Set(c.faces.slice(s0, s0 + z).map(R))]; s0 += z; if (f.length >= 3) { faces.push(...f); sizes.push(f.length) } }
      Object.assign(c, { co, edges, faces, sizes }); return null
    }
    if (x.kind === 'inset') { // 가짜: 고른 면마다 그 면의 점 복사(+ 잇는 변)
      const fs: number[][] = []; let s0 = 0; for (const z of c.sizes) { const f = c.faces.slice(s0, s0 + z); s0 += z; if (f.every((i) => pick.has(i))) fs.push(f) }
      if (!fs.length) return '안쪽 면 넣기: 고른 면이 없어요'
      for (const f of fs) for (const i of f) { const v = c.co.length / 3; c.co.push(c.co[3 * i]!, c.co[3 * i + 1]!, c.co[3 * i + 2]!); c.edges.push(i, v) }
      return null
    }
    if (x.kind === 'bevel') { // D8-BEVEL 가짜: 점 깎기 = 고른 점마다 이웃 쪽 새 점 · 변 깎기 = 고른 변마다 분할 수만큼 새 점(모양만 — 진짜는 bmesh.ops.bevel)
      const seg = Number((x.params as { segments?: number } | undefined)?.segments) || 1
      if (x.mode === 'vert') { for (const i of pick) { const v = c.co.length / 3; c.co.push(c.co[3 * i]!, c.co[3 * i + 1]!, c.co[3 * i + 2]!); c.edges.push(i, v) } return null }
      if (!es.length) return '모서리 깎기: 고른 변이 없어요'
      for (const k of es) for (let s = 0; s < seg; s++) { const a = c.edges[k]!, v = c.co.length / 3; c.co.push(c.co[3 * a]!, c.co[3 * a + 1]!, c.co[3 * a + 2]! + 0.01 * (s + 1)); c.edges.push(a, v) }
      return null
    }
    if (!es.length) return '나누기: 고른 변이 없어요'
    for (const k of es) { const a = c.edges[k]!, b = c.edges[k + 1]!, v = c.co.length / 3; c.co.push(...[0, 1, 2].map((j) => (c.co[3 * a + j]! + c.co[3 * b + j]!) / 2)); c.edges[k + 1] = v; c.edges.push(v, b) }
    return null
  }
  const apply = (x: Record<string, unknown>): string | null => {
    if (x.object !== 'Tree') return 'fake: Tree only'
    if (opts.meshShapeKeys) return SHAPE
    if (x.op === 'mesh-restore') { const k = ckpts.get(String(x.ckpt)); if (!k) return '되돌릴 메시 체크포인트가 없어요'; cage = k; ckpts.delete(String(x.ckpt)); return null }
    if (x.topo !== topoOf(cage)) return '점 번호를 고른 뒤 위상이 바뀌었어요'
    if (x.op === 'mesh-verts') { const vs = x.verts as number[], co = x.co as number[]; vs.forEach((i, k) => { for (let j = 0; j < 3; j++) cage.co[3 * i + j] = co[3 * k + j]! }); return null }
    const keep = structuredClone(cage), bad = meshOp(cage, x); if (bad) { cage = keep; return bad }
    ckpts.set(String(x.ckpt), keep); return null
  }
  const g = globalThis as unknown as { creativeConnections: { blendRequest: (r: Req) => Promise<Record<string, unknown>> }; __fakeBlend: { log: unknown[]; state: () => { loc: number[]; rot: number[]; scl: number[] } } }
  const inner = g.creativeConnections.blendRequest
  g.creativeConnections.blendRequest = async (req: Req) => {
    const base = { id: req.id, gen: req.gen }
    if (req.type === 'open') { cage = box(); ckpts.clear() }
    if (req.type === 'mesh') {
      g.__fakeBlend.log.push(structuredClone(req))
      if (req.object !== 'Tree') return { ...base, ok: true, type: 'mesh', object: req.object, unsupported: ['메시 물체가 아니에요(가짜: Tree만)'] }
      if (req.try) {
        if (opts.meshLosesAttr) return { ...base, ok: true, type: 'mesh', object: 'Tree', try: { ok: false, why: '이 연산은 속성 heat(POINT·FLOAT)을(를) 잃어요 — 근사하거나 지우지 않고 거절해요(Blender 창에서 고쳐요)' } }
        const c = structuredClone(cage), bad = meshOp(c, req.try)
        return { ...base, ok: true, type: 'mesh', object: 'Tree', try: bad ? { ok: false, why: bad } : { ok: true, counts: [c.co.length / 3, c.edges.length / 2, c.sizes.length], ...((req as { geometry?: boolean }).geometry ? { co: c.co, edges: c.edges } : {}) } }
      }
      const st = g.__fakeBlend.state(), cz = Math.cos(st.rot[2]!), sz = Math.sin(st.rot[2]!)
      const matrix = [cz * st.scl[0]!, -sz * st.scl[1]!, 0, st.loc[0]!, sz * st.scl[0]!, cz * st.scl[1]!, 0, st.loc[1]!, 0, 0, st.scl[2]!, st.loc[2]!, 0, 0, 0, 1]
      return { ...base, ok: true, type: 'mesh', object: 'Tree', unsupported: opts.meshShapeKeys ? [SHAPE] : [], mesh: 'TreeMesh', users: 1, topo: topoOf(cage), counts: [cage.co.length / 3, cage.edges.length / 2, cage.sizes.length], attributes: [['position', 'POINT', 'FLOAT_VECTOR']], groups: [], materials: ['Bark'], matrix, ...structuredClone(cage) }
    }
    if (req.type === 'edit' && req.edits?.some((e) => String(e.op).startsWith('mesh-'))) {
      const mine = req.edits.filter((e) => String(e.op).startsWith('mesh-')), rest = req.edits.filter((e) => !String(e.op).startsWith('mesh-'))
      if (rest.length) { const r = await inner({ ...req, edits: rest }); if (!r.ok) return r } else g.__fakeBlend.log.push(structuredClone(req))
      for (const e of mine) { const bad = apply(e); if (bad) return { ...base, ok: false, error: bad, code: 'unsupported' } }
      return { ...base, ok: true, type: 'done' }
    }
    return inner(req)
  }
}
