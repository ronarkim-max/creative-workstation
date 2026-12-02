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
export interface FakeBlendOptions { evalDelayMs?: number; staleOnce?: boolean; withMissing?: boolean; /** BLEND-QUALITY-01: 그린 장치 종류(기본 SOFTWARE) */ gpu?: string; /** VIEW3D-04: 둘째 물체 Rock(상자, x=3) — 여러 물체 함께 고치기 시험 */ two?: boolean; /** MAT-NODES-01: Tree가 재질 'Bark'(셰이더 노드 3개)를 씀 — 모양만(진짜는 integrations/tests/test_blender_mat_nodes.py) */ withMaterial?: boolean; /** MAT-NODES-02: 재질 Bark에 Ramp(색 램프)·Curve(RGB Curves)·Blend(Mix — clamp_factor) 노드를 더함(이어지지 않음 · 모양만 — 진짜는 integrations/tests/test_blender_mat_nodes2.py) */ matExtras?: boolean; /** GIZMO-CAM-01: 장면 카메라 하나(Cam.Front — y=-6에서 원점을 봄) */ camera?: boolean; /** PERF-LINK-01: 지금 사이드카처럼 read·evaluate의 known(지문)을 받음 — 없으면 옛 사이드카처럼 늘 전부 */ fingerprints?: boolean; /** PC-SMALLBOX-01: 바닥 CW_CaveFloor + 수정 CW_Crystal_0..n-1(상자) — 물체가 많은 장면(PC 첫 짓기처럼) */ crystals?: number; /** RT-VIEW-01 · RT3: 시간에 따라 바뀌는 장면(모양만 — 진짜는 e2e/blend-rt-time-real) — Rock은 키프레임 이동(x = 3 + 0.02·(프레임−1)) · Tree 꼭대기 = +0.01·(프레임−1)(지오메트리) · 빛 Key 세기 = 10·프레임 · tracks 요청 · evaluate frame(그 프레임으로 평가하고 되돌림) */ anim?: boolean; /** 지오메트리 프레임 평가(evaluate frame)에 걸리는 시간 */ geoDelayMs?: number; /** tracks를 모르는 옛 사이드카 */ noTracks?: boolean; /** RT-PLAYGEO-01: tracks 256프레임에 걸리는 시간(요청 프레임 수에 비례) */ tracksDelayMs?: number; /** RT-PLAYGEO-01: 요청을 한 번에 하나씩(진짜 관리자처럼) */ serial?: boolean; /** RT-VIEW-01 RT2: evaluate 답에 장면 빛(재질·빛·세계 — 모양만, 진짜는 integrations/tests/test_blender_rt.py) */ rtScene?: boolean; /** VIEW3D-05: Branch에 반복 존(Repeat Input → Twist → Repeat Output) + 그룹 노드 Leaf Group(안쪽 그룹 Leaf: Scale 수 노드) — 결과 메시와는 안 이어짐(모양만 — 진짜는 test_blender_gn_zones.py) */ zones?: boolean }

export function installFakeBlend(opts: FakeBlendOptions = {}) {
  // GIZMO-CAM-01: 카메라 행렬(월드 ← 카메라, 행 우선) — y=-6 · z=0에서 +y를 봄(카메라 -Z = 월드 +y) · 프레임 = 화면 전체
  const CAM = { name: 'Cam.Front', active: true, type: 'PERSP', matrix: [1, 0, 0, 0, 0, 0, -1, -6, 0, 1, 0, 0.6, 0, 0, 0, 1], frame: [[0.5, 0.3, -1], [0.5, -0.3, -1], [-0.5, -0.3, -1], [-0.5, 0.3, -1]] }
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
    if (opts.zones) nodes.push(
      { name: 'Repeat Input', type: 'GeometryNodeRepeatInput', label: '', location: [-400, -500], inputs: [s('Iterations', 0, 'in', 'INT', 3), s('Geometry', 1, 'in', 'GEOMETRY')], outputs: [s('Iteration', 0, 'out', 'INT'), s('Geometry', 1, 'out', 'GEOMETRY')], zone: { kind: 'repeat', output: 'Repeat Output' } } as Node,
      { name: 'Twist', type: 'GeometryNodeTransform', label: '', location: [-150, -500], inputs: [s('Geometry', 0, 'in', 'GEOMETRY'), s('Rotation Z', 1, 'in', 'VALUE', 0.1)], outputs: [s('Geometry', 0, 'out', 'GEOMETRY')] },
      { name: 'Repeat Output', type: 'GeometryNodeRepeatOutput', label: '', location: [100, -500], inputs: [s('Geometry', 0, 'in', 'GEOMETRY')], outputs: [s('Geometry', 0, 'out', 'GEOMETRY')] },
      { name: 'Leaf Group', type: 'GeometryNodeGroup', label: '', location: [-400, -800], inputs: [s('Geometry', 0, 'in', 'GEOMETRY')], outputs: [s('Geometry', 0, 'out', 'GEOMETRY')], group: 'Leaf' } as Node)
    const leaf = { nodes: [{ name: 'Scale', type: 'ShaderNodeMath', label: '', location: [0, 0] as [number, number], inputs: [s('Value', 0, 'in', 'VALUE', 0.5), s('Value', 1, 'in', 'VALUE', 2)], outputs: [s('Value', 0, 'out', 'VALUE')] }] as Node[] }
    const links: { from: Ref; to: Ref }[] = [
      { from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Set Position', socket: 'Geometry', dir: 'in', index: 0 } },
      { from: { node: 'Set Position', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } },
      ...(opts.zones ? [{ from: { node: 'Repeat Input', socket: 'Geometry', dir: 'out' as const, index: 1 }, to: { node: 'Twist', socket: 'Geometry', dir: 'in' as const, index: 0 } },
        { from: { node: 'Twist', socket: 'Geometry', dir: 'out' as const, index: 0 }, to: { node: 'Repeat Output', socket: 'Geometry', dir: 'in' as const, index: 0 } }] : []),
    ]
    // BLEND-ALL-01: 구조 편집(모양만 — 진짜는 integrations/tests/test_blender_struct_edit.py): 수정자 목록 · 꺼진 노드 · 숨김 · 앱이 더한 물체
    const mods = [{ name: 'GeometryNodes', type: 'NODES', group: 'Branch', on: true, render: true }] as { name: string; type: string; group?: string; on: boolean; render: boolean }[]
    // MAT-NODES-01: 재질 'Bark'의 셰이더 노드 트리(모양만): Tint(RGB) · BSDF(Base Color·Roughness) → Out
    const mat = { nodes: [
      { name: 'Tint', type: 'ShaderNodeRGB', label: '', location: [-300, 100], inputs: [], outputs: [{ name: 'Color', index: 0, dir: 'out', type: 'RGBA', value: [0.9, 0.1, 0.1, 1], linked: false, editable: true }] },
      { name: 'BSDF', type: 'ShaderNodeBsdfPrincipled', label: '', location: [0, 0], inputs: [{ name: 'Base Color', index: 0, dir: 'in', type: 'RGBA', value: [0.55, 0.38, 0.2, 1], linked: false, editable: true }, { name: 'Roughness', index: 1, dir: 'in', type: 'VALUE', value: 0.6, linked: false, editable: true }, { name: 'Hidden', index: 2, dir: 'in', type: 'VALUE', value: 0, linked: false, editable: true, off: true }], outputs: [s('BSDF', 0, 'out', 'SHADER')] },
      { name: 'Out', type: 'ShaderNodeOutputMaterial', label: '', location: [300, 0], inputs: [s('Surface', 0, 'in', 'SHADER')], outputs: [] },
      ...(opts.matExtras ? [
        { name: 'Ramp', type: 'ShaderNodeValToRGB', label: '', location: [-600, -250], inputs: [{ name: 'Fac', index: 0, dir: 'in', type: 'VALUE', value: 0.5, linked: false, editable: true }], outputs: [s('Color', 0, 'out', 'RGBA'), s('Alpha', 1, 'out', 'VALUE')],
          ramp: { interp: 'LINEAR', mode: 'RGB', hue: 'NEAR', points: [{ pos: 0, color: [0, 0, 0, 1] }, { pos: 1, color: [1, 1, 1, 1] }] } },
        { name: 'Curve', type: 'ShaderNodeRGBCurve', label: '', location: [-300, -300], inputs: [{ name: 'Fac', index: 0, dir: 'in', type: 'VALUE', value: 1, linked: false, editable: true }], outputs: [s('Color', 0, 'out', 'RGBA')],
          curves: { curves: [0, 1, 2, 3].map(() => [{ x: 0, y: 0, h: 'AUTO' }, { x: 1, y: 1, h: 'AUTO' }]), clip: [0, 0, 1, 1] } },
        { name: 'Blend', type: 'ShaderNodeMix', label: '', location: [-300, -600], inputs: [{ name: 'Factor', index: 0, dir: 'in', type: 'VALUE', value: 0.5, linked: false, editable: true }], outputs: [s('Result', 0, 'out', 'RGBA')],
          settings: { blend_type: { value: 'MIX', choices: ['MIX', 'MULTIPLY'] } }, props: { clamp_factor: { kind: 'BOOLEAN', value: true }, clamp_result: { kind: 'BOOLEAN', value: false } } },
      ] : []),
    ] as (Node & { inputs: (Sock & { off?: boolean })[]; ramp?: unknown; curves?: { curves: unknown[] }; props?: Record<string, { kind: string; value: unknown }>; settings?: unknown })[], links: [{ from: { node: 'BSDF', socket: 'BSDF', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Surface', dir: 'in', index: 0 } }] as { from: Ref; to: Ref }[] }
    return { mat, leaf, nodes, links, iface: { Spread: 0.5 } as Record<string, number>, loc: [0, 0, 0] as number[], rot: [0, 0, 0] as number[], scl: [1, 1, 1] as number[], mods, mute: [] as string[], hidden: false, curves: {} as Record<string, unknown[]>, added: [] as { name: string; kind: string }[], rock: { loc: [3, 0, 0] as number[], rot: [0, 0, 0] as number[], scl: [1, 1, 1] as number[] } }
  }
  let st = pristine(), opened = false, staleLeft = !!opts.staleOnce
  const sha = 'b'.repeat(64)
  const same = (a: Ref, b: Ref) => a.node === b.node && a.dir === b.dir && a.index === b.index
  const relink = () => { for (const n of st.nodes) for (const x of [...n.inputs, ...n.outputs]) x.linked = st.links.some((l) => same(x.dir === 'in' ? l.to : l.from, { node: n.name, socket: x.name, dir: x.dir, index: x.index })) }
  relink()
  const matLinked = () => { for (const n of st.mat.nodes) for (const x of [...n.inputs, ...n.outputs]) { x.linked = st.mat.links.some((l) => same(x.dir === 'in' ? l.to : l.from, { node: n.name, socket: x.name, dir: x.dir, index: x.index })); if (x.dir === 'in') x.editable = !x.linked && x.type !== 'SHADER' } }
  matLinked()
  const val = (node: string, i: number) => Number(st.nodes.find((n) => n.name === node)!.inputs[i]!.value)
  const scene = () => ({ file: { name: 'tree.blend', sha256: sha, blenderVersion: '4.2.3' },
    objects: [{ name: 'Tree', type: 'MESH', modifiers: structuredClone(st.mods), location: [0, 0, 0], parent: null, hidden: st.hidden, hiddenRender: false, materials: opts.withMaterial ? ['Bark'] : [] }, { name: 'Camera', type: 'CAMERA', modifiers: [], location: [0, -6, 2], parent: null, hidden: false, hiddenRender: false, materials: [] },
      ...st.added.map((a) => ({ name: a.name, type: 'MESH', modifiers: [], location: [0, 0, 0], parent: null, hidden: false, hiddenRender: false, materials: [], added: a.kind }))],
    materials: opts.withMaterial ? ['Bark'] : [], nodeGroups: opts.zones ? ['Branch', 'Leaf'] : ['Branch'], ...(opts.withMaterial ? { matTrees: [{ name: 'Bark', material: 'Bark', users: ['Tree'], nodes: structuredClone(st.mat.nodes), links: structuredClone(st.mat.links), interface: [] }], matGroups: [] } : {}),
    groups: [{ name: 'Branch', nodes: structuredClone(st.nodes).map((n) => ({ ...n, ...(st.mute.includes(n.name) ? { mute: true } : {}) })), links: structuredClone(st.links), interface: [{ name: 'Geometry', index: 0, type: 'GEOMETRY', dir: 'in' }, { name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: st.iface.Spread, min: 0, max: 2 }, { name: 'Geometry', index: 0, type: 'GEOMETRY', dir: 'out' }] }, ...(opts.zones ? [{ name: 'Leaf', nodes: structuredClone(st.leaf.nodes), links: [], interface: [] }] : [])],
    missing: opts.withMissing ? ['textures/bark.png'] : [], unsupported: [] })
  let cur = 1 // RT3: 장면의 지금 프레임(frame 요청)
  const lift = (f: number) => (opts.anim ? 0.01 * (f - 1) : 0), slide = (f: number) => (opts.anim ? 0.02 * (f - 1) : 0)
  const mesh = (F = cur) => {
    const out = st.links.some((l) => l.to.node === 'Group Output'), grid = st.links.some((l) => l.from.node === 'Grid' && l.to.node === 'Set Position')
    if (!out || st.hidden || !st.mods.some((m) => m.type === 'NODES' && m.on)) return { object: 'Tree', positions: [], indices: [] }
    if (!grid) return { object: 'Tree', positions: [0, 0, 0, 0.1, 0, 0, 0, 0, 0.1], indices: [0, 1, 2] }
    const h = val('Grid', 0) / 2, top = (st.mute.includes('Set Position') ? 0.01 : val('Set Position', 1) + (st.iface.Spread ?? 0)) + lift(F)
    // VIEW3D-01: 물체 변환(위치 · z 회전 · 크기)이 메시에 실제로 반영됨(모양만 — 진짜는 integrations/tests/test_blender_view3d.py)
    const cz = Math.cos(st.rot[2]!), sz = Math.sin(st.rot[2]!)
    const at = (x: number, y: number, z: number) => { const a = x * st.scl[0]!, b = y * st.scl[1]!, c = z * st.scl[2]!; return [a * cz - b * sz + st.loc[0]!, a * sz + b * cz + st.loc[1]!, c + st.loc[2]!] }
    return { object: 'Tree', positions: [at(-h, -h, 0), at(h, -h, 0), at(h, h, 0), at(-h, h, 0), at(0, 0, top)].flat(), indices: [0, 2, 1, 0, 3, 2, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4], smooth: false,
      material: { name: 'Bark', color: opts.withMaterial ? (st.mat.nodes[1]!.inputs[0]!.value as number[]).slice(0, 3) : [0.55, 0.38, 0.2], metallic: 0, roughness: 0.6, alpha: 1 },
      xform: { location: [...st.loc], rotation: [...st.rot], scale: [...st.scl], mode: 'XYZ', matrix: [cz * st.scl[0]!, -sz * st.scl[1]!, 0, st.loc[0]!, sz * st.scl[0]!, cz * st.scl[1]!, 0, st.loc[1]!, 0, 0, st.scl[2]!, st.loc[2]!, 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] } }
  }
  /** VIEW3D-04: 둘째 물체(반 변 0.5 상자) — 위치 · z 회전 · 크기가 메시에 반영 */
  const rock = (F = cur) => {
    const r = { ...st.rock, loc: [st.rock.loc[0]! + slide(F), st.rock.loc[1]!, st.rock.loc[2]!] }, cz = Math.cos(r.rot[2]!), sz = Math.sin(r.rot[2]!)
    const at = (x: number, y: number, z: number) => { const a = x * r.scl[0]!, b = y * r.scl[1]!, c = z * r.scl[2]!; return [a * cz - b * sz + r.loc[0]!, a * sz + b * cz + r.loc[1]!, c + r.loc[2]!] }
    const P: number[][] = []; for (const z of [0, 1]) for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) P.push(at(x!, y!, z))
    return { object: 'Rock', positions: P.flat(), indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7], smooth: false,
      material: { name: 'Stone', color: [0.5, 0.5, 0.55], metallic: 0, roughness: 0.8, alpha: 1 },
      xform: { location: [...r.loc], rotation: [...r.rot], scale: [...r.scl], mode: 'XYZ', matrix: [cz * r.scl[0]!, -sz * r.scl[1]!, 0, r.loc[0]!, sz * r.scl[0]!, cz * r.scl[1]!, 0, r.loc[1]!, 0, 0, r.scl[2]!, r.loc[2]!, 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] } }
  }
  const apply = (e: { op: string; node?: string; socket?: number; value?: V; input?: string; from?: Ref; to?: Ref; out?: boolean; ref?: { material?: string; group?: string } }): string | null => {
    if (opts.zones && e.ref?.group === 'Leaf') { // VIEW3D-05: 안쪽 그룹 값(모양만)
      const n = st.leaf.nodes.find((q) => q.name === e.node), sk = n?.inputs.find((q) => q.index === e.socket)
      if (e.op === 'set-input' && sk) { sk.value = e.value as V; return null }
      return 'fake: Leaf set-input only'
    }
    if (e.ref?.material !== undefined) { // MAT-NODES-01: 재질 트리의 값·잇기·끊기(모양만)
      if (!opts.withMaterial || e.ref.material !== 'Bark') return 'no material'
      const m = st.mat
      if (e.op === 'set-input') { const n = m.nodes.find((q) => q.name === e.node), sk = (e.out ? n?.outputs : n?.inputs)?.find((q) => q.index === e.socket); if (!sk) return 'no socket'; sk.value = e.value as V; return null }
      if (e.op === 'unlink') { const i = m.links.findIndex((l) => same(l.from, e.from!) && same(l.to, e.to!)); if (i < 0) return 'no link'; m.links.splice(i, 1); matLinked(); return null }
      if (e.op === 'link') { if (m.links.some((l) => same(l.to, e.to!))) return 'input occupied'; m.links.push({ from: e.from!, to: e.to! }); matLinked(); return null }
      // MAT-NODES-02: 램프·곡선·숫자/참거짓 설정 통째(모양만)
      const x = e as unknown as { node: string; prop: string; value: unknown; ramp: unknown; curves: unknown[] }, n = m.nodes.find((q) => q.name === x.node)
      if (e.op === 'ramp-set') { if (!n?.ramp) return 'not a ramp'; n.ramp = structuredClone(x.ramp); return null }
      if (e.op === 'curve-set') { if (!n?.curves || n.curves.curves.length !== x.curves.length) return 'not a curve'; n.curves.curves = structuredClone(x.curves); return null }
      if (e.op === 'node-prop') { const p = n?.props?.[x.prop]; if (!p || typeof p.value !== typeof x.value) return 'no such setting'; p.value = x.value; return null }
      return 'fake: unsupported material edit'
    }
    if (e.op === 'set-input') { const n = st.nodes.find((q) => q.name === e.node), s = n?.inputs.find((q) => q.index === e.socket); if (!s) return 'no socket'; s.value = e.value as V; return null }
    if (e.op === 'set-interface') { st.iface[e.input!] = Number(e.value); return null }
    if (e.op === 'unlink') { const i = st.links.findIndex((l) => same(l.from, e.from!) && same(l.to, e.to!)); if (i < 0) return 'no link'; st.links.splice(i, 1); relink(); return null }
    if (e.op === 'link') { if (st.links.some((l) => same(l.to, e.to!))) return 'input occupied'; st.links.push({ from: e.from!, to: e.to! }); relink(); return null }
    if (e.op === 'set-transform') { const x = e as unknown as { object: string; what: string; value: number[] }; if (x.object === 'Rock' && opts.two) { if (x.what === 'location') st.rock.loc = [...x.value]; else if (x.what === 'rotation') st.rock.rot = [...x.value]; else st.rock.scl = [...x.value]; return null }
      if (x.object !== 'Tree') return 'fake: Tree only'; if (x.what === 'location') st.loc = [...x.value]; else if (x.what === 'rotation') st.rot = [...x.value]; else st.scl = [...x.value]; return null }
    const x = e as unknown as Record<string, unknown>
    if (e.op === 'node-mute') { if (!st.nodes.some((n) => n.name === x.node)) return 'no node'; st.mute = st.mute.filter((m) => m !== x.node); if (x.mute) st.mute.push(String(x.node)); return null }
    if (e.op === 'node-add') { if (st.nodes.some((n) => n.name === x.name)) return 'name taken'; st.nodes.push({ name: String(x.name), type: String(x.type), label: '', location: (x.location as [number, number]) ?? [0, -300], inputs: [], outputs: [] }); return null }
    if (e.op === 'node-remove') { const i = st.nodes.findIndex((n) => n.name === x.node); if (i < 0 || st.nodes[i]!.type.startsWith('NodeGroup')) return 'cannot remove'; st.nodes.splice(i, 1); st.links = st.links.filter((l) => l.from.node !== x.node && l.to.node !== x.node); relink(); return null }
    if (e.op === 'mod-add') { if (st.mods.some((m) => m.name === x.name)) return 'name taken'; st.mods.push({ name: String(x.name), type: String(x.type), ...(x.group ? { group: String(x.group) } : {}), on: x.viewport !== false, render: x.render !== false }); if (typeof x.index === 'number') { const m = st.mods.pop()!; st.mods.splice(x.index, 0, m) } return null }
    if (e.op === 'mod-remove') { const i = st.mods.findIndex((m) => m.name === x.modifier); if (i < 0) return 'no modifier'; st.mods.splice(i, 1); return null }
    if (e.op === 'mod-on') { const m = st.mods.find((q) => q.name === x.modifier); if (!m) return 'no modifier'; m.on = !!x.viewport; m.render = !!x.render; return null }
    if (e.op === 'mod-move') { const i = st.mods.findIndex((m) => m.name === x.modifier); if (i < 0) return 'no modifier'; const [m] = st.mods.splice(i, 1); st.mods.splice(Number(x.index), 0, m!); return null }
    if (e.op === 'set-hidden') { if (x.object !== 'Tree') return 'fake: Tree only'; st.hidden = !!x.viewport; return null }
    if (e.op === 'obj-add') { if (x.name === 'Tree' || st.added.some((a) => a.name === x.name)) return 'name taken'; st.added.push({ name: String(x.name), kind: String(x.kind) }); return null }
    if (e.op === 'obj-remove') { const i = st.added.findIndex((a) => a.name === x.object); if (i < 0) return 'only added objects'; st.added.splice(i, 1); return null }
    if (e.op === 'fcurve-set') { const k = `${JSON.stringify(x.owner)}|${x.path}|${x.index}`; if (x.keys === null) delete st.curves[k]; else st.curves[k] = structuredClone(x.keys as unknown[]); return null } // VIEW3D-05(모양만 — 진짜는 test_blender_keyframe_insert.py)
    return 'bad op'
  }
  /** BLEND-ALL-01 invert(모양만): 지금 가짜 장면에서 되돌리기 */
  const inverseOf = (e: Record<string, unknown>): Record<string, unknown> | string => {
    if ((e.ref as { material?: string } | undefined)?.material !== undefined && ['ramp-set', 'curve-set', 'node-prop'].includes(String(e.op))) { // MAT-NODES-02(모양만)
      const n = st.mat.nodes.find((q) => q.name === e.node)
      if (e.op === 'ramp-set') return n?.ramp ? { op: 'ramp-set', ref: e.ref, node: e.node, ramp: structuredClone(n.ramp) } : 'not a ramp'
      if (e.op === 'curve-set') return n?.curves ? { op: 'curve-set', ref: e.ref, node: e.node, curves: structuredClone(n.curves.curves) } : 'not a curve'
      const p = n?.props?.[String(e.prop)]; return p ? { op: 'node-prop', ref: e.ref, node: e.node, prop: e.prop, value: p.value } : 'no such setting'
    }
    switch (e.op) {
      case 'node-mute': return { op: 'node-mute', ref: e.ref, node: e.node, mute: st.mute.includes(String(e.node)) }
      case 'node-add': return st.nodes.some((n) => n.name === e.name) ? 'name taken' : { op: 'node-remove', ref: e.ref, node: e.name }
      case 'node-remove': { const n = st.nodes.find((q) => q.name === e.node); if (!n || n.type.startsWith('NodeGroup')) return 'cannot remove'; return { op: 'node-add', ref: e.ref, type: n.type, name: n.name, location: n.location, links: st.links.filter((l) => l.from.node === n.name || l.to.node === n.name) } }
      case 'mod-add': return st.mods.some((m) => m.name === e.name) ? 'name taken' : { op: 'mod-remove', object: e.object, modifier: e.name }
      case 'mod-remove': { const i = st.mods.findIndex((m) => m.name === e.modifier); if (i < 0) return 'no modifier'; const m = st.mods[i]!; return { op: 'mod-add', object: e.object, type: m.type, name: m.name, index: i, ...(m.group ? { group: m.group } : {}), viewport: m.on, render: m.render } }
      case 'mod-on': { const m = st.mods.find((q) => q.name === e.modifier); return m ? { op: 'mod-on', object: e.object, modifier: m.name, viewport: m.on, render: m.render } : 'no modifier' }
      case 'mod-move': { const i = st.mods.findIndex((m) => m.name === e.modifier); return i < 0 ? 'no modifier' : { op: 'mod-move', object: e.object, modifier: e.modifier, index: i } }
      case 'set-hidden': return { op: 'set-hidden', object: e.object, viewport: st.hidden, render: false }
      case 'fcurve-set': { const k = `${JSON.stringify(e.owner)}|${e.path}|${e.index}`; return { op: 'fcurve-set', owner: e.owner, path: e.path, index: e.index, keys: st.curves[k] ? structuredClone(st.curves[k]) : null } }
      case 'obj-add': return { op: 'obj-remove', object: e.name }
      case 'obj-remove': { const a = st.added.find((q) => q.name === e.object); return a ? { op: 'obj-add', kind: a.kind, name: a.name, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } : 'only added objects' }
      default: return 'fake: unsupported'
    }
  }
  // MOMENT-01: 가짜 장면 상태(모양만 — 진짜는 integrations/tests/test_blender_state.py와 MOMENT-20261118/measure.mjs). path가 있으면 "사람이 Blender에서 고친" 판:
  // Grid 크기 3 · Tree 위치 z 1 · LeafGrow 끔(EXT-EDIT-IN-01 구조 고침 — 되돌리기는 invert partial) · 새 노드 Noise(못 옮김) — 연 장면은 그대로
  const stateOf = (x: typeof st) => ({ frame: 1, notIncluded: ['animation'],
    objects: [{ name: 'Camera', type: 'CAMERA', parent: null, location: [0, -6, 2], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], modifiers: [] },
      { name: 'Tree', type: 'MESH', parent: null, location: [...x.loc], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], modifiers: [{ name: 'GeometryNodes', type: 'NODES', on: true, group: 'Branch', inputs: { ...x.iface } }] }],
    groups: [{ name: 'Branch', interface: [{ name: 'Geometry', dir: 'in', type: 'NodeSocketGeometry' }, { name: 'Spread', dir: 'in', type: 'NodeSocketFloat' }, { name: 'Geometry', dir: 'out', type: 'NodeSocketGeometry' }],
      nodes: x.nodes.map((n) => ({ name: n.name, type: n.type, mute: x.mute.includes(n.name), inputs: n.inputs.filter((q) => q.type !== 'GEOMETRY' && q.value !== undefined).map((q) => ({ index: q.index, name: q.name, value: q.value, linked: q.linked })) })),
      links: x.links.map((l) => ({ from: l.from, to: l.to, muted: false })) }] })
  const hash = (v: unknown) => { let h = 2166136261; for (const c of JSON.stringify(v)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 } return h.toString(16).padStart(8, '0').repeat(8) }
  const log: unknown[] = []
  const g = globalThis as unknown as { creativeConnections?: Record<string, unknown>; __fakeBlend?: unknown }
  const heard = new Set<(s: { state: string; reopened?: string }) => void>()
  /** restart(): 진짜 관리자처럼 — 멈췄다 다시 켜 사본만 다시 엶(편집은 사라짐) → 'restarted'를 밂 */
  // AI-BLEND-KEEP-01: 사본 파일(이름 → 그 때의 장면) · MCP가 메모리 장면만 고침(dirty) · 떠 두기(save snapshot) = 새 이름의 사본 — 진짜는 integrations/tests/test_blender_keep.py
  const files = new Map<string, ReturnType<typeof pristine>>(); let dirty = false, lastOpen = '', kept = 0, fileSha = sha
  const openFile = (path: string) => { const f = files.get(path); st = f ? structuredClone(f) : pristine(); relink(); matLinked(); dirty = false; lastOpen = path; fileSha = f ? (/^([0-9a-f]{64})\.blend$/.exec(path)?.[1] ?? sha) : sha }
  /** restart(): 진짜 관리자처럼 — 멈췄다 다시 켜 마지막으로 연 사본만 다시 엶(편집·MCP 고침은 사라짐) → 'restarted'를 밂 */
  g.__fakeBlend = { log, state: () => st, files, restart: () => { openFile(lastOpen); for (const f of heard) f({ state: 'restarted', reopened: 'tree.blend' }) },
    /** AI가 Blender MCP execute_code로 물체 하나를 더한 것처럼(메모리 장면만) */
    mcpAdd: (name: string) => { st.added.push({ name, kind: 'cube' }); dirty = true } }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  g.creativeConnections = {
    ...(g.creativeConnections ?? {}),
    blendStatus: async () => ({ state: 'ready', version: '4.2.3', opened: opened ? 'tree-bbbbbbbb.blend' : null }),
    onBlendState: (f: (s: { state: string; reopened?: string }) => void) => { heard.add(f); return () => { heard.delete(f) } },
    blendImport: async (arg?: unknown) => ((((globalThis as unknown as { __blendImports?: unknown[] }).__blendImports ??= []).push(arg ?? null)), { status: 'ok', copy: 'blend/tree-bbbbbbbb.blend', source: { name: 'tree.blend', sha256: sha }, blenderVersion: '4.2.3' }),
    blendRenderImage: async () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    blendRequest: async (req: { id: number; gen: { work: string; seq: number }; type: string; edits?: unknown[]; out?: string }) => {
      log.push(structuredClone(req))
      const base = { id: req.id, gen: req.gen }
      if (req.type === 'open') { openFile(String((req as unknown as { path: string }).path)); opened = true; return { ...base, ok: true, type: 'done' } }
      if (req.type === 'close') { opened = false; return { ...base, ok: true, type: 'done', note: 'closed' } } // AI-FIRST-SCENE-01
      if (!opened) return { ...base, ok: false, error: 'nothing open', code: 'bad-request' }
      // PERF-LINK-01(모양만 — 진짜는 integrations/tests/test_blender_perf_link.py): 지문 = 답 JSON의 간단한 해시
      const fpOf = (x: unknown) => { const t = JSON.stringify(x); let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h.toString(16) }
      if (req.type === 'read') {
        const sc = { ...scene(), file: { ...scene().file, sha256: fileSha } }
        if (!opts.fingerprints) return { ...base, ok: true, type: 'scene', scene: sc }
        const h = fpOf(sc), k = (req as unknown as { known?: string }).known
        return k === h ? { ...base, ok: true, type: 'scene', same: true, hash: h } : { ...base, ok: true, type: 'scene', scene: sc, hash: h }
      }
      if (req.type === 'mcp') return { ...base, ok: true, type: 'mcp', entries: [], hash: hash(st), dirty }
      if (req.type === 'save' && (req as unknown as { snapshot?: boolean }).snapshot) { const k = (++kept).toString(16).padStart(64, 'c'), copy = `${k}.blend`; files.set(copy, structuredClone(st)); dirty = false; return { ...base, ok: true, type: 'kept', copy, sha256: k } }
      if (req.type === 'edit') { for (const e of req.edits ?? []) { const bad = apply(e as never); if (bad) return { ...base, ok: false, error: bad, code: 'bad-request' } } return { ...base, ok: true, type: 'done' } }
      if (req.type === 'evaluate') {
        const at = (req as unknown as { frame?: number }).frame, F = opts.anim && typeof at === 'number' ? at : cur
        if (typeof at === 'number' && opts.geoDelayMs) await wait(opts.geoDelayMs)
        else if (opts.evalDelayMs) await wait(opts.evalDelayMs)
        if (staleLeft) { staleLeft = false; return { ...base, gen: { ...req.gen, seq: req.gen.seq - 1 }, ok: true, type: 'evaluated', meshes: [mesh()], measures: [], ms: 1 } }
        const m = mesh(F), zs = m.positions.filter((_, i) => i % 3 === 2)
        const known = opts.fingerprints || (opts.anim && typeof at === 'number') ? (req as unknown as { known?: Record<string, string> }).known : undefined
        const only = (req as unknown as { objects?: string[] }).objects
        const all: Record<string, unknown>[] = (opts.two ? [m, rock(F)] : [m]).filter((x) => !only || only.includes(String(x.object)))
        if (opts.crystals) { const r = rock(); for (const [i, o] of ['CW_CaveFloor', ...Array.from({ length: opts.crystals }, (_, k) => `CW_Crystal_${k}`)].entries()) all.push({ ...r, object: o, positions: r.positions.map((v, j) => (j % 3 === 0 ? v - 6 + i * 1.4 : j % 3 === 1 ? v + 2 : v)) }) }
        const meshes = known ? all.map((x) => { const fp = fpOf(x), o = String(x.object); return known[o] === fp ? { object: o, fp, same: true } : { ...x, fp } }) : all
        const RT = opts.rtScene ? { materials: [{ name: 'Bark', baseColor: [0.55, 0.38, 0.2, 1], metallic: 0, roughness: 0.6, ior: 1.45, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1 }],
          lights: [{ name: 'Key', type: 'SPOT', color: [1, 0.9, 0.8], energy: 800, radius: 0.1, spotSize: 1.2, spotBlend: 0.3, matrix: [1, 0, 0, 2, 0, 0.6, -0.8, -3, 0, 0.8, 0.6, 4, 0, 0, 0, 1] }, { name: 'Fill', type: 'AREA', color: [0.5, 0.7, 1], energy: 200, radius: 0, size: [2, 2], matrix: [1, 0, 0, -3, 0, 1, 0, 2, 0, 0, 1, 3, 0, 0, 0, 1] }],
          world: { color: [0.02, 0.025, 0.035], strength: 1, fog: { density: 0.02, color: [0.8, 0.85, 0.9], anisotropy: 0.5, source: 'world' } } } : {}
        return { ...base, ok: true, type: 'evaluated', ...(opts.camera ? { cameras: [CAM] } : {}), ...RT, meshes, ...(known ? { sent: meshes.filter((x) => !(x as { same?: boolean }).same).length } : {}), measures: [{ name: 'vertex-count', object: 'Tree', value: m.positions.length / 3 }, { name: 'bbox-height', object: 'Tree', value: zs.length ? Math.max(...zs) - Math.min(...zs) : 0 }], ms: opts.evalDelayMs ?? 3, ...(opts.anim && typeof at === 'number' ? { frame: at } : {}) }
      }
      if (req.type === 'frame') { const sec = (req as unknown as { seconds: number }).seconds; cur = Math.min(250, 1 + Math.round(sec * 24)); return { ...base, ok: true, type: 'framed', frame: cur, fps: 24, start: 1, end: 250 } } // WORLD-TIME-01
      if (req.type === 'tracks') { // RT-VIEW-01 · RT3(모양만 — 계약 RT_VIEW_CONTRACT_20261122): 프레임마다 구운 값
        if (opts.noTracks || !opts.anim) return { ...base, ok: false, error: '모르는 요청: tracks', code: 'bad-request' }
        const [a0, b0] = (req as unknown as { frames: [number, number] }).frames, a = Math.max(1, a0), b = Math.min(250, b0), fr = Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)
        if (opts.tracksDelayMs) await wait(opts.tracksDelayMs * fr.length / 256) // 진짜처럼 프레임 수에 비례(사이드카가 프레임마다 frame_set)
        const rows = (f: number) => { const x = rock(f).xform.matrix; return x }
        const tracks = [{ target: 'Tree', path: 'geometry', frames: [a, b] },
          ...(opts.two ? [{ target: 'Rock', path: 'matrix', frames: [a, b], values: fr.flatMap(rows) }, { target: 'Stone', path: 'material:Stone:roughness', frames: [a, b], values: fr.map((f) => 0.8 - 0.001 * f) }] : []),
          { target: 'Key', path: 'energy', frames: [a, b], values: fr.map((f) => 10 * f) }]
        return { ...base, ok: true, type: 'tracks', fps: 24, tracks }
      }
      if (req.type === 'invert') {
        const cap = (req as { partial?: boolean }).partial ? 256 : 16; if (!req.edits?.length || req.edits.length > cap) return { ...base, ok: false, error: `edits(1~${cap}) 없음`, code: 'bad-request' } // 진짜 사이드카 invert 상한 그대로(blender_sidecar.py)
        if ((req as { partial?: boolean }).partial) { const rs = (req.edits ?? []).map((e) => inverseOf(e as Record<string, unknown>)); return { ...base, ok: true, type: 'inverted', inverses: rs.map((r) => (typeof r === 'string' ? null : r)), errors: rs.map((r) => (typeof r === 'string' ? r : null)) } } // EXT-EDIT-IN-01(모양만 — 차례 적용은 진짜 사이드카만)
        const out = []; for (const e of req.edits ?? []) { const r = inverseOf(e as Record<string, unknown>); if (typeof r === 'string') return { ...base, ok: false, error: r, code: 'unsupported' }; out.push(r) } return { ...base, ok: true, type: 'inverted', inverses: out } }
      if (req.type === 'render') { // BLEND-QUALITY-01: 실제로 그린 엔진 · 시점 · 그린 장치(가짜 = 소프트웨어 그리기)
        const e = (req as unknown as { engine?: string }).engine, engine = e === 'WORKBENCH' ? 'BLENDER_WORKBENCH' : e === 'EEVEE' ? 'BLENDER_EEVEE' : 'CYCLES'
        const q = req as unknown as { view?: unknown; studio?: boolean }
        return { ...base, ok: true, type: 'rendered', out: req.out!, ms: 42, engine, view: q.view ? 'free' : 'Camera', ...(q.studio && engine === 'BLENDER_EEVEE' ? { studio: true } : {}), ...(engine !== 'CYCLES' ? { gpu: { backend: 'OPENGL', device: opts.gpu ?? 'SOFTWARE', renderer: 'fake' } } : {}) }
      }
      if (req.type === 'state') {
        const path = (req as unknown as { path?: string }).path
        if (!path) { const x = stateOf(st); return { ...base, ok: true, type: 'state', state: x, hash: hash(x) } }
        const e = structuredClone(st); e.nodes.find((n) => n.name === 'Grid')!.inputs[0]!.value = 3; e.loc = [0, 0, 1]
        const muted = e.nodes.find((n) => n.type === 'ShaderNodeMath')?.name; if (muted && !e.mute.includes(muted)) e.mute.push(muted)
        e.nodes.push({ name: 'Noise', type: 'ShaderNodeTexNoise', label: '', location: [0, 0], inputs: [], outputs: [] })
        const x = stateOf(e); return { ...base, ok: true, type: 'state', state: x, hash: hash(x) }
      }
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
  // RT-PLAYGEO-01: 진짜 관리자(desktop/blender-sidecar.cjs)처럼 한 번에 한 요청 — 앞 요청이 끝나야 다음(tracks가 잡으면 지오메트리 평가가 줄을 섬)
  if (opts.serial) {
    const cc = g.creativeConnections as { blendRequest: (r: never) => Promise<unknown> }, inner = cc.blendRequest
    let line: Promise<unknown> = Promise.resolve()
    cc.blendRequest = (r: never) => { const p = line.then(() => inner(r)); line = p.catch(() => undefined); return p }
  }
}
