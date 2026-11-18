/**
 * EXTRACT-20261118 측정 — 노션 체크리스트 8·10절(원리 추출 · 해체와 재조합)의 근거를 **실제 코드로** 잰다.
 *   node tools/extract-measure.ts [--gn <make_gn_projects.py가 낸 json>] [--blender <bpy가 깔린 python>] [--out <measurements.json>]
 * 역할 정답률 · 의존 검출 · 나누고 다시 붙이기(실제 결과 바퀴) · 내보내기 왕복(진짜 Blender 계산값 · Max 뜻 모형).
 * --blender가 없으면 Blender 왕복은 '안 돌림'으로 적는다(통과로 적지 않음).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXPORT_CASES, maxCases, renatCases, type CaseAnswers } from '../src/loop/principle-cases.fixture.ts'
import { mapOfGn, mapOfMaxpat, mapOfProject, type PrincipleMap } from '../src/loop/principle-map.ts'
import { joinSplit, runPiece, splitProject } from '../src/loop/principle-split.ts'
import { exportOffers, exprToGnSpec, exprToMaxpat, gnMathTree, specTree, EXPORT_EXPR } from '../src/loop/principle-export.ts'
import { intakeMaxpat } from '../src/loop/maxpat-capability.ts'
import { modelChain } from '../src/loop/maxpat-rule.ts'
import { runOutputs } from '../src/loop/ai-observe.ts'
import { runExpr } from '../src/model/expr.ts'
import type { BlendScene } from '../src/loop/blend-sidecar.ts'

export interface Score { name: string; roles: { n: number; right: number; wrong: { id: string; want: string; got: string }[] }; limit: { want: string[]; got: string[]; ok: boolean }; loops: { want: number; got: number }; verdict: { want: string; got: string }; missing: { want: string[]; found: string[]; missed: string[] } }
export function score(name: string, m: PrincipleMap, a: CaseAnswers & { skipRoles?: string[] }): Score {
  const wrong: Score['roles']['wrong'] = []; let n = 0, right = 0
  for (const [id, want] of Object.entries(a.roles)) { n++; const got = m.nodes.find((x) => x.id === id)?.roles[0] ?? '(없음)'; if (got === want) right++; else wrong.push({ id, want, got }) }
  const got = m.nodes.filter((x) => x.limit).map((x) => x.id).sort(), want = [...a.limit].sort()
  const out = m.independence.needs.filter((x) => x.status === 'missing' || x.status === 'runtime').map((x) => x.name)
  const found = a.missing.filter((w) => out.some((o) => o.includes(w))), missed = a.missing.filter((w) => !found.includes(w))
  return { name, roles: { n, right, wrong }, limit: { want, got, ok: JSON.stringify(want) === JSON.stringify(got) }, loops: { want: a.loops, got: m.loops.length }, verdict: { want: a.verdict, got: m.independence.verdict }, missing: { want: a.missing, found, missed } }
}

export function measureRenat() { return renatCases().map((c) => score(c.name, mapOfProject(c.project, new Set()), c.answers)) }
export function measureMax() {
  return maxCases().map((c) => { const r = intakeMaxpat(c.text, `${c.name}.maxpat`, c.bundle); if (!r.ok) throw new Error(`${c.name}: ${r.error}`); return score(c.name, mapOfMaxpat(r.analysis), c.answers) })
}
export interface GnFile { blender: string; projects: { name: string; answers: Omit<CaseAnswers, 'loops'> & { loop?: boolean; skipRoles?: string[] }; scene: BlendScene }[] }
export function measureGn(f: GnFile) {
  return f.projects.map((p) => score(p.name, mapOfGn(p.scene.groups[0]!, p.scene), { ...p.answers, loops: p.answers.loop ? 1 : 0 }))
}

/** 나누고 다시 붙이기: 구조가 글자까지 같고 · 실제 결과 바퀴 출력이 같고 · 조각마다 따로 돎 */
export function measureSplit(seconds = 3) {
  return renatCases().filter((c) => c.runnable).map((c) => {
    const s = splitProject(c.project), j = joinSplit(c.project, s)
    const same = JSON.stringify(j.project.composition) === JSON.stringify(c.project.composition)
    const a = runOutputs(c.project, seconds).outputs, b = runOutputs(j.project, seconds).outputs
    let maxAbs = 0, samples = 0
    for (const x of a) { const y = b.find((q) => q.id === x.id && q.what === x.what); if (!y || y.values.length !== x.values.length) { maxAbs = Infinity; continue } x.values.forEach((v, i) => { samples++; maxAbs = Math.max(maxAbs, Math.abs(v - y.values[i]!)) }) }
    // 붙이지 않고 조각만 따로: 조각마다 작업대 함수로 실제로 돎(문제 글이 없어야 함)
    const alone = s.pieces.map((p) => { const r = runPiece(p, 1); return { name: p.name, kind: p.kind, nodes: p.cut.nodes.length, sockets: p.cut.closure.sockets.length, outlets: p.cut.closure.outlets.length, series: r.outputs.length, problems: r.problems } })
    // 대조: 잘린 연결을 하나 빼면 구조가 달라져야 함(견주기가 무엇이든 '같다'고 하지 않는지)
    const broken = s.cuts.length ? JSON.stringify(joinSplit(c.project, { ...s, cuts: s.cuts.slice(1) }).project.composition) === JSON.stringify(c.project.composition) : null
    return { name: c.name, pieces: s.pieces.map((p) => p.kind), cuts: s.cuts.length, problems: j.problems, sameStructure: same, series: a.length, samples, maxAbsDiff: maxAbs, alone, controlStillSame: broken }
  })
}

const FLOAT_TOL = 2e-5
export function sidecar(py: string, reqs: object[]): Record<number, any> {
  const SIDECAR = fileURLToPath(new URL('../../integrations/blender_sidecar.py', import.meta.url))
  const r = spawnSync(py, [SIDECAR, '--stdio'], { input: reqs.map((q) => JSON.stringify(q)).join('\n') + '\n', encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 600_000 })
  const out: Record<number, any> = {}
  for (const l of r.stdout.split('\n')) if (l.startsWith('CWJ ')) { const j = JSON.parse(l.slice(4)); if (typeof j.id === 'number') out[j.id] = j }
  return out
}
/** 식 → GN spec → (진짜 bpy가 새 .blend를 지음) → 사이드카로 다시 읽고 평가 → 같은 구조 · 같은 값 */
export function measureExportBlender(py: string) {
  const dir = mkdtempSync(join(tmpdir(), 'cw-export-')), BUILD = fileURLToPath(new URL('../../integrations/blender-embed/gn_from_spec.py', import.meta.url))
  return EXPORT_CASES.map((c) => {
    const spec = exprToGnSpec(c.source); if ('error' in spec) return { name: c.name, source: c.source, error: spec.error }
    const specPath = join(dir, `${c.name}.json`), blend = join(dir, `${c.name}.blend`); writeFileSync(specPath, JSON.stringify(spec))
    execFileSync(py, [BUILD, specPath, blend], { stdio: 'pipe', timeout: 600_000 })
    const gen = { work: 'export', seq: 1 }, ref = { object: 'Export', modifier: 'GeometryNodes', group: 'CW_Export' }
    const reqs: object[] = [{ id: 1, gen, type: 'open', path: blend }, { id: 2, gen, type: 'read' }]
    c.xs.forEach((x, i) => { reqs.push({ id: 10 + i * 2, gen, type: 'edit', edits: [{ op: 'set-interface', ref, input: 'x', value: x }] }); reqs.push({ id: 11 + i * 2, gen, type: 'evaluate', objects: ['Export'] }) })
    const rep = sidecar(py, reqs), scene = rep[2]?.scene as BlendScene | undefined
    const g = scene?.groups.find((q) => q.name === 'CW_Export'), lift = g?.nodes.find((n) => n.name === 'Lift')
    const back = g && lift ? gnMathTree(g, lift, 2) : null
    const points = c.xs.map((x, i) => {
      const ev = rep[11 + i * 2], pos = ev?.meshes?.[0]?.positions as number[] | undefined
      const zs = pos ? pos.filter((_, k) => k % 3 === 2) : [], blender = zs.length ? zs[0]! : NaN, flat = zs.every((z) => z === zs[0])
      const ours = runExpr(c.source, x, 0).value
      return { x, ours, blender, flat, absDiff: Math.abs(ours - blender), ok: flat && Math.abs(ours - blender) <= FLOAT_TOL * Math.max(1, Math.abs(ours)) }
    })
    return { name: c.name, source: c.source, mathNodes: spec.nodes.length, sameStructure: back !== null && back === specTree(spec), tree: back, blenderVersion: scene?.file.blenderVersion, points, maxAbsDiff: Math.max(...points.map((p) => p.absDiff)), allOk: points.every((p) => p.ok) }
  })
}
/** 식 → 새 .maxpat 글 → 다시 읽어 우리 Max 뜻 모형으로 계산(실제 Max 아님) */
export function measureExportMax() {
  return EXPORT_CASES.map((c) => {
    const m = exprToMaxpat(c.source, c.name); if ('error' in m) return { name: c.name, source: c.source, error: m.error }
    const r = intakeMaxpat(m.text, `${c.name}.maxpat`); if (!r.ok) return { name: c.name, source: c.source, error: r.error }
    const points = c.xs.map((x) => { const v = modelChain(r.analysis, `/${EXPORT_EXPR}`, x), ours = runExpr(c.source, x, 0).value; return typeof v === 'number' ? { x, ours, model: v, absDiff: Math.abs(ours - v) } : { x, ours, model: NaN, absDiff: Infinity, error: v.error } })
    return { name: c.name, source: c.source, maxExpr: m.expr, points, maxAbsDiff: Math.max(...points.map((p) => p.absDiff)), grade: 'RECONSTRUCTED(우리 Max 뜻 모형 — 실제 Max 실행 아님)' }
  })
}

const tally = (s: Score[]) => ({ projects: s.length, nodes: s.reduce((a, x) => a + x.roles.n, 0), right: s.reduce((a, x) => a + x.roles.right, 0), wrong: s.flatMap((x) => x.roles.wrong.map((w) => ({ project: x.name, ...w }))),
  limitOk: s.filter((x) => x.limit.ok).length, loopsOk: s.filter((x) => x.loops.want === x.loops.got).length, verdictOk: s.filter((x) => x.verdict.want === x.verdict.got).length,
  missingWanted: s.reduce((a, x) => a + x.missing.want.length, 0), missingFound: s.reduce((a, x) => a + x.missing.found.length, 0), missed: s.flatMap((x) => x.missing.missed.map((m) => `${x.name}: ${m}`)) })

export function main(argv = process.argv.slice(2)) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const gnPath = arg('--gn'), py = arg('--blender'), out = arg('--out')
  const renat = measureRenat(), max = measureMax(), gn = gnPath ? measureGn(JSON.parse(readFileSync(gnPath, 'utf8')) as GnFile) : null
  const result = {
    made: 'app/tools/extract-measure.ts', note: '정답은 개발 에이전트가 역할 정의에 따라 미리 적은 것(독립된 사람의 검증 아님). 프로젝트는 모두 이 측정을 위해 새로 만든 것 — 사용자 프로젝트·임의의 실제 작품으로 잰 것이 아님.',
    roles: { renat: { ...tally(renat), detail: renat }, maxpat: { ...tally(max), detail: max }, gn: gn ? { ...tally(gn), detail: gn } : '안 돌림(--gn 없음)' },
    split: measureSplit(),
    export: { offers: EXPORT_CASES.map((c) => ({ source: c.source, offers: exportOffers(c.source) })), refused: ['sin(t) * x', 'prev * 0.9 + x', 'delay(x, 0.1)', 'x > 0 ? x : 0'].map((s) => ({ source: s, offers: exportOffers(s).filter((o) => !o.ok).map((o) => `${o.target}: ${o.says}`) })),
      blender: py ? measureExportBlender(py) : '안 돌림(--blender 없음)', max: measureExportMax() },
  }
  const text = JSON.stringify(result, null, 1)
  if (out) writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n')
  return result
}
