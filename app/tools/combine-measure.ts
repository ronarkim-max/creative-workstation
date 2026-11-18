/**
 * COMBINE-20261118 측정 — 노션 8절 "복잡한 프로젝트에서 사람이 원하는 원리를 정확히 분리" · 10절 "다른 프로그램 구조를 결합해 실행 가능한 새 도구" 근거.
 *   node tools/combine-measure-entry.ts --gn <make_complex_gn.py의 answers.json> --dir <.blend 폴더> --blender <bpy python> [--out <measurements.json>]
 * Blender 값은 전부 **진짜 bpy**가 계산한 것(사이드카 evaluate가 읽은 격자 높이). Max 값은 우리 Max 뜻 모형(실제 Max 실행 아님).
 * --blender가 없으면 Blender 쪽은 '안 돌림'으로 적는다(통과로 적지 않음).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sidecar } from './extract-measure.ts'
import { evalSlice, isolateGnFrame, isolateGnResult, isolateMaxOutput, isolateMaxSubpatch, type GnSliceSpec } from '../src/loop/principle-isolate.ts'
import { MAX_COMPLEX } from '../src/loop/principle-complex.fixture.ts'
import { intakeMaxpat } from '../src/loop/maxpat-capability.ts'
import { modelChain } from '../src/loop/maxpat-rule.ts'
import { mapOfMaxpat } from '../src/loop/principle-map.ts'
import { combineOps, combinePieces, pieceFromExpr, pieceFromGn, pieceFromMax, runCombined, type CombinePiece, type CombinedTool } from '../src/loop/cross-combine.ts'
import { controlAt } from '../src/loop/control-graph.ts'
import { exprNode } from '../src/loop/templates.ts'
import { runExpr } from '../src/model/expr.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from '../src/loop/particles.ts'
import { FM_NODE } from '../src/loop/fm.ts'
import { dryRun, exampleBindings, registerSkill, roleCandidates, skillFromOps, testSkill, type Skill } from '../src/loop/skill.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { executeTransaction, type Op } from '../src/model/commands.ts'
import { serializeProject } from '../src/model/session.ts'
import type { BlendScene, GnGroup } from '../src/loop/blend-sidecar.ts'
import type { Project } from '../src/model/types.ts'

const BUILD = fileURLToPath(new URL('../../integrations/blender-embed/gn_from_spec.py', import.meta.url))
const TOL = 2e-5
export interface GnAnswers { blender: string; projects: { file: string; group: string; object: string; inputs: string[]; nodeCount: number; mathNodes: number; deadNodes: string[]; results: { k: number; lift: string; end: string; frame: string; nodes: string[]; inputs: string[]; time: boolean; ruleOnly: boolean }[] }[] }

/** 진짜 Blender: 파일 하나를 열어 입력 묶음마다 값을 넣고 평가 → 격자 k(x = 10k)의 높이 */
function blenderHeights(py: string, blend: string, object: string, group: string, sets: Record<string, number>[], grids: number[]): { scene?: BlendScene; heights: (number | null)[][] } {
  const gen = { work: 'combine', seq: 1 }, ref = { object, modifier: 'GeometryNodes', group }
  const reqs: object[] = [{ id: 1, gen, type: 'open', path: blend }, { id: 2, gen, type: 'read' }]
  sets.forEach((s, i) => { reqs.push({ id: 10 + i * 2, gen, type: 'edit', edits: Object.entries(s).map(([input, value]) => ({ op: 'set-interface', ref, input, value })) }); reqs.push({ id: 11 + i * 2, gen, type: 'evaluate', objects: [object] }) })
  const rep = sidecar(py, reqs)
  const heights = sets.map((_, i) => {
    const pos = (rep[11 + i * 2]?.meshes?.[0]?.positions ?? []) as number[]
    return grids.map((k) => { const zs: number[] = []; for (let v = 0; v + 2 < pos.length; v += 3) if (Math.abs(pos[v]! - 10 * k) <= 0.6) zs.push(pos[v + 2]!); return zs.length === 4 && zs.every((z) => z === zs[0]) ? zs[0]! : null })
  })
  return { scene: rep[2]?.scene as BlendScene | undefined, heights }
}
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1, Math.abs(a))
const sameSet = (a: readonly string[], b: readonly string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

// ───────── 8절: Blender 분리 ─────────
export function measureGnIsolate(ans: GnAnswers, dir: string, py: string | undefined) {
  const work = mkdtempSync(join(tmpdir(), 'cw-isolate-'))
  return ans.projects.map((pr) => {
    const sets = [0, 1, 2, 3, 4].map((i) => Object.fromEntries(pr.inputs.map((q, j) => [q, Math.round(Math.sin(i * 1.7 + j * 0.9) * 2000) / 1000])))
    if (!py) return { file: pr.file, blender: '안 돌림(--blender 없음)' }
    const orig = blenderHeights(py, join(dir, pr.file), pr.object, pr.group, sets, pr.results.map((r) => r.k))
    const g = orig.scene?.groups.find((q) => q.name === pr.group) as GnGroup | undefined
    if (!g) return { file: pr.file, error: '사이드카가 그룹을 읽지 못함' }
    const results = pr.results.map((r, ri) => {
      const byResult = isolateGnResult(g, r.lift, 2), byFrame = isolateGnFrame(g, r.frame)
      if ('error' in byResult) return { k: r.k, error: byResult.error }
      const spec = byResult.spec, specPath = join(work, `${pr.file}-${r.k}.json`), blend = join(work, `${pr.file}-${r.k}.blend`)
      writeFileSync(specPath, JSON.stringify(spec)); execFileSync(py, [BUILD, specPath, blend], { stdio: 'pipe', timeout: 600_000 })
      const iso = blenderHeights(py, blend, 'Export', 'CW_Export', sets.map((s) => Object.fromEntries(spec.inputs.map((q) => [q, s[q]!]))), [0])
      const points = sets.map((s, i) => { const a = orig.heights[i]![ri]!, b = iso.heights[i]![0]!, ours = evalSlice(spec, s, 1 / 24, 1); return { inputs: s, original: a, isolated: b, absDiff: a === null || b === null ? null : Math.abs(a - b), ours, oursDiff: a === null ? null : Math.abs(a - ours) } })
      // 값에 실제로 영향을 주나(참고): 남긴 수학 노드를 하나씩 끊으면(그 값을 쓰는 자리에 0) 값이 달라지는가 — 우리 식 계산(evalSlice)·입력 12묶음. 연결로는 모두 닿지만 clamp·min·max가 막혀 이 입력들에서 안 바뀌는 노드도 있음(빼도 된다는 뜻 아님)
      const more = [...sets, ...[5, 6, 7, 8, 9, 10, 11].map((i) => Object.fromEntries(pr.inputs.map((q, j) => [q, Math.round(Math.cos(i * 2.3 + j * 1.1) * 3000) / 1000])))]
      const base = more.map((s) => evalSlice(spec, s, 1 / 24, 1))
      const cutOne = (id: string): GnSliceSpec => ({ ...spec, nodes: spec.nodes.map((n) => ({ ...n, args: n.args.map((a) => (typeof a === 'object' && 'ref' in a && a.ref === id ? 0 : a)) })), out: typeof spec.out === 'object' && 'ref' in spec.out && spec.out.ref === id ? 0 : spec.out })
      const needed = spec.nodes.filter((n) => more.some((s, i) => Math.abs(evalSlice(cutOne(n.id), s, 1 / 24, 1) - base[i]!) > 1e-6)).length
      return {
        k: r.k, lift: r.lift, frame: r.frame, answerNodes: r.nodes.length, gotNodes: byResult.nodes.length, sameNodes: sameSet(byResult.nodes, r.nodes),
        missing: r.nodes.filter((n) => !byResult.nodes.includes(n)), extra: byResult.nodes.filter((n) => !r.nodes.includes(n)),
        sameInputs: sameSet(byResult.inputs, r.inputs), sameTime: byResult.time === r.time, byFrameSame: !('error' in byFrame) && sameSet(byFrame.nodes, r.nodes), byFrameError: 'error' in byFrame ? byFrame.error : null,
        blenderBuilt: iso.scene?.file.blenderVersion ?? null, points, maxAbsDiff: Math.max(...points.map((p) => p.absDiff ?? Infinity)), allOk: points.every((p) => p.absDiff !== null && p.absDiff <= TOL * Math.max(1, Math.abs(p.original!))), changesValue: `${needed}/${spec.nodes.length}`, oursMaxDiff: Math.max(...points.map((p) => p.oursDiff ?? Infinity)), says: byResult.says, frameSays: 'error' in byFrame ? null : byFrame.says,
      }
    })
    // 방해 노드가 어느 잘라 낸 것에도 들어가지 않았나
    const kept = new Set(results.flatMap((r) => ('gotNodes' in r ? (isolateGnResult(g, (r as { lift: string }).lift, 2) as { nodes: string[] }).nodes : [])))
    return { file: pr.file, groupNodes: g.nodes.length, mathNodes: pr.mathNodes, blenderVersion: orig.scene?.file.blenderVersion, deadNodes: pr.deadNodes.length, deadKept: pr.deadNodes.filter((d) => kept.has(d)), results }
  })
}

// ───────── 8절: Max 분리 ─────────
export function measureMaxIsolate() {
  const xs = [-3, -1.25, -0.4, 0, 0.6, 1.5, 2.75, 4]
  return MAX_COMPLEX().map((c) => {
    const r = intakeMaxpat(c.text, `${c.name}.maxpat`); if (!r.ok) return { name: c.name, error: r.error }
    const one = (iso: ReturnType<typeof isolateMaxOutput>, want: string[], picked?: string) => {
      if ('error' in iso) return { error: iso.error }
      const ri = intakeMaxpat(iso.text, 'isolated.maxpat'); if (!ri.ok) return { error: ri.error }
      const pts = xs.map((x) => { const a = modelChain(r.analysis, iso.target!, x), b = modelChain(ri.analysis, iso.target!, x); return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) : Infinity })
      // 꼭 필요한가: 남긴 상자(입력·출력 상자 빼고)를 하나씩 빼면 계산이 깨지거나 값이 달라져야 함
      const removable = iso.boxes.filter((p) => p !== picked) // 고른 출력 상자 자체는 계산에 들지 않음
      let needed = 0, tried = 0
      for (const p of removable) {
        const doc = JSON.parse(iso.text) as { patcher: Record<string, unknown> }, ids = p.split('/').filter(Boolean)
        let pat = doc.patcher as { boxes: { box: Record<string, unknown> }[]; lines: { patchline: { source: [string]; destination: [string] } }[] }
        for (const id of ids.slice(0, -1)) pat = pat.boxes.find((w) => w.box.id === id)!.box.patcher as typeof pat
        const last = ids.at(-1)!
        pat.boxes = pat.boxes.filter((w) => w.box.id !== last); pat.lines = pat.lines.filter((l) => l.patchline.source[0] !== last && l.patchline.destination[0] !== last)
        const rr = intakeMaxpat(JSON.stringify(doc), 'minus.maxpat'); tried++
        if (!rr.ok) { needed++; continue }
        const broke = xs.some((x) => { const a = modelChain(r.analysis, iso.target!, x), b = modelChain(rr.analysis, iso.target!, x); return typeof b !== 'number' || typeof a !== 'number' || Math.abs(a - b) > 1e-9 })
        if (broke) needed++
      }
      const indep = mapOfMaxpat(ri.analysis).independence.verdict
      return { boxes: iso.boxes.length, of: iso.kept.of, same: sameSet(iso.boxes, want), structural: iso.structural.length, maxAbsDiff: Math.max(...pts), standalone: indep, eachNeeded: `${needed}/${tried}` }
    }
    const outs = c.outputs.map((o) => ({ k: o.k, answer: o.boxes.length, subpatch: o.subpatch, viaBus: o.viaBus, shared: o.shared, byOutput: one(isolateMaxOutput(r.analysis, c.text, o.output), o.boxes, o.output), bySubpatch: o.subpatch ? one(isolateMaxSubpatch(r.analysis, c.text, o.subpatch), o.subBoxes!) : null }))
    const kept = new Set(c.outputs.flatMap((o) => { const iso = isolateMaxOutput(r.analysis, c.text, o.output); return 'error' in iso ? [] : iso.boxes }))
    return { name: c.name, boxes: c.boxCount, outputs: outs, deadBoxes: c.dead.length, deadKept: c.dead.filter((d) => kept.has(d)) }
  })
}

// ───────── 10절: 다른 프로그램 조각 결합 ─────────
const probeProject = (tool: CombinedTool, x: number): Project => {
  const seed = firstArtworkProject(), probe = exprNode('node-probe', String(x)), sink = exprNode('node-sink', 'x')
  let p: Project = { ...seed, id: 'combine-probe', composition: { nodes: { [probe.id]: probe, [sink.id]: sink }, nodeOrder: [probe.id, sink.id], edges: {}, edgeOrder: [] }, layout: { nodes: { [probe.id]: { x: 0, y: 0 }, [sink.id]: { x: 900, y: 0 } } } } as Project
  const r = executeTransaction({ document: p, revision: 0 }, { id: 'c', label: '결합 도구', origin: 'user', ops: combineOps(tool, { nodeId: probe.id, portId: 'out' }, { nodeId: sink.id, portId: 'in' }) })
  if (!r.ok) throw new Error(r.error.message)
  p = r.state.document
  return p
}
export function measureCombine(ans: GnAnswers | null, dir: string, py: string | undefined) {
  const maxCase = MAX_COMPLEX()[0]!, ma = intakeMaxpat(maxCase.text, `${maxCase.name}.maxpat`)
  if (!ma.ok) throw new Error(ma.error)
  const mo = maxCase.outputs.find((o) => !o.subpatch && !o.viaBus)!, mIso = isolateMaxOutput(ma.analysis, maxCase.text, mo.output)
  if ('error' in mIso) throw new Error(mIso.error)
  const gp = ans?.projects[0], gres = gp?.results.find((r) => r.ruleOnly)
  const xs = [-2, -1.1, -0.3, 0, 0.45, 1.2, 2.5]
  if (!py || !gp || !gres) return { blender: '안 돌림(--blender·--gn 없음)' }
  const scene = blenderHeights(py, join(dir, gp.file), gp.object, gp.group, [{}], [gres.k]).scene!
  const g = scene.groups.find((q) => q.name === gp.group)!
  const max = pieceFromMax(ma.analysis, mIso.target!, `${maxCase.name} 출력 ${mo.k}`, { in: 'mm', out: 'mm' })
  const gn = pieceFromGn(g, gres.end, `${gp.file} 원리 ${gres.k}`, { in: 'cm', out: 'rad' })
  const rn = pieceFromExpr('sin(x / 30) * 2 + x * 0.01', '르네트 굽힘', { in: 'deg', out: 'ratio' })
  for (const q of [max, gn, rn]) if ('error' in q) throw new Error(q.error)
  const P = { max: max as CombinePiece, gn: gn as CombinePiece, rn: rn as CombinePiece }
  /** 기준: 조각마다 원래 프로그램 쪽 계산 — Max는 뜻 모형(옮긴 식 아님) · Blender는 진짜 bpy가 원래 복잡한 파일에서 · 르네트는 식 */
  const reference = (order: ('max' | 'gn' | 'rn')[], tool: CombinedTool) => {
    let vals = xs.map((x) => x as number)
    order.forEach((k, i) => {
      if (i > 0) { const j = tool.joins[i - 1]!; if (j.factor) vals = vals.map((v) => v * j.factor!) }
      if (k === 'max') vals = vals.map((v) => { const r = modelChain(ma.analysis, mIso.target!, v); if (typeof r !== 'number') throw new Error(r.error); return r })
      else if (k === 'rn') vals = vals.map((v) => runExpr(P.rn.source, v, 0).value)
      else { const h = blenderHeights(py, join(dir, gp.file), gp.object, gp.group, vals.map((v) => ({ x: v })), [gres.k]).heights; vals = h.map((row) => row[0] ?? NaN) }
    })
    return vals
  }
  const run = (name: string, order: ('max' | 'gn' | 'rn')[]) => {
    const tool = combinePieces(name, order.map((k) => P[k]), `node-cb-${order.join('')}`)
    if ('error' in tool) return { name, error: tool.error }
    const ref = reference(order, tool)
    const points = xs.map((x, i) => { const inside = controlAt(probeProject(tool, x), 'node-sink', 'in', 0, undefined, new Map()), quick = runCombined(tool, x); return { x, reference: ref[i]!, inside, quick, relDiff: rel(ref[i]!, inside) } })
    return { name, order: order.map((k) => P[k].origin), nodes: tool.nodes.map((n) => ({ id: n.id, label: n.label, source: n.code!.source })), joins: tool.joins, points, maxRelDiff: Math.max(...points.map((p) => p.relDiff)), allOk: points.every((p) => Number.isFinite(p.reference) && p.relDiff <= 1e-4), says: tool.says }
  }
  const a = run('Max → Blender → 르네트', ['max', 'gn', 'rn'])
  // 차례를 바꿔 다시 조합(같은 조각, 단위만 그 자리에 맞게 사람이 정함)
  const savedUnits = { max: P.max.units, gn: P.gn.units, rn: P.rn.units }
  P.rn = { ...P.rn, units: { in: 'ratio', out: 'mm' } }; P.gn = { ...P.gn, units: { in: 'cm', out: 'deg' } }; P.max = { ...P.max, units: { in: 'rad', out: 'ratio' } }
  const b = run('르네트 → Blender → Max', ['rn', 'gn', 'max'])
  P.max = { ...P.max, units: savedUnits.max }; P.gn = { ...P.gn, units: savedUnits.gn }; P.rn = { ...P.rn, units: savedUnits.rn }
  const refused = combinePieces('차원 다름', [{ ...P.max, units: { out: 'Hz' } }, { ...P.gn, units: { in: 's' } }])
  const refused2 = combinePieces('차원 다름 2', [P.rn, P.gn])
  return { pieces: Object.values(P).map((q) => ({ origin: q.origin, name: q.name, from: q.from, source: q.source, grade: q.grade, units: q.units })), combos: [a, b], refusedMismatch: ['error' in refused ? refused.error : '거절 안 됨(문제)', 'error' in refused2 ? refused2.error : '거절 안 됨(문제)'], tool: measureTool(combinePieces('Max → Blender → 르네트', [P.max, P.gn, P.rn], 'node-made') as CombinedTool) }
}

/** 도구로 저장(기존 도구 경로) → 다른 작품의 다른 노드에 다시 씀 → 조각 하나 고쳐 다시 조합 → 실행 취소 */
export function measureTool(tool: CombinedTool) {
  const p = firstArtworkProject()
  const ops: Op[] = [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } } as Op, ...combineOps(tool, { nodeId: SIM, portId: 'coherence' }, { nodeId: FM_NODE, portId: 'mod' })]
  const tx = { id: 't-combine', label: tool.name, origin: 'user' as const, ops }
  const draft = skillFromOps(tx.label, [tx], p, 'tool'), tested = testSkill(draft, exampleBindings(draft)), reg = registerSkill(tested, 'user')
  if ('error' in reg) return { error: reg.error }
  const other = JSON.parse(JSON.stringify(simExampleProject()).replaceAll(SIM, 'node-other-swarm').replaceAll(FM_NODE, 'node-other-voice')) as Project
  const cand = roleCandidates(reg as Skill, other), store = createDocumentStore(other)
  const r = dryRun(reg as Skill, store.getCommittedState(), { $1: 'node-other-swarm', $2: 'node-other-voice' })
  if (!r.ok) return { error: r.message }
  store.dispatch({ id: 'use', label: '도구', origin: 'user', ops: r.ops })
  const doc = store.getSnapshot().document, made = doc.composition.nodeOrder.filter((id) => id.startsWith('node-made-'))
  const sources = made.map((id) => doc.composition.nodes[id]!.code?.source), want = tool.nodes.map((n) => n.code!.source)
  // 다시 조합: 르네트 조각(마지막 식 노드) 하나를 사람이 고침 → 값이 고친 식대로
  const tail = made.at(-1)!, before = controlAt(doc, tail, 'in', 0, undefined, new Map())
  store.dispatch({ id: 'edit', label: '조각 고치기', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: tail, source: 'x * 3' } } as Op] })
  const edited = store.getSnapshot().document, tailIn = controlAt(edited, tail, 'in', 0, undefined, new Map())
  store.undo(); const undoneSame = serializeProject(store.getSnapshot().document) === serializeProject(doc)
  store.undo(); const backToOther = serializeProject(store.getSnapshot().document) === serializeProject(other)
  return { state: (reg as Skill).state, roles: (reg as Skill).roles.map((q) => q.role), candidates: Object.fromEntries(Object.entries(cand).map(([k, v]) => [k, v.map((x) => x.id)])), madeNodes: made.length, sourcesSame: JSON.stringify(sources) === JSON.stringify(want), headInSame: before === tailIn, editedSource: edited.composition.nodes[tail]!.code?.source, undoEdit: undoneSame, undoTool: backToOther }
}

export function main(argv = process.argv.slice(2)) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const gnPath = arg('--gn'), dir = arg('--dir') ?? '.', py = arg('--blender'), out = arg('--out')
  const ans = gnPath ? JSON.parse(readFileSync(gnPath, 'utf8')) as GnAnswers : null
  const result = {
    made: 'app/tools/combine-measure.ts',
    note: '프로젝트는 모두 이 측정을 위해 새로 지은 것(사용자 작품 아님). 정답은 짓는 쪽이 지을 때 적은 것(앱 잘라내기 코드와 따로) — 독립된 사람의 검증 아님. Max 값은 우리 Max 뜻 모형(실제 Max 실행 아님). TouchDesigner는 범위 밖.',
    isolate: { blender: ans ? measureGnIsolate(ans, dir, py) : '안 돌림(--gn 없음)', max: measureMaxIsolate() },
    combine: measureCombine(ans, dir, py),
  }
  const text = JSON.stringify(result, null, 1)
  if (out) writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n')
  return result
}
