import { describe, expect, it } from 'vitest'
import blendText from './blend-source.fixture.json?raw'
import toeText from './toe-source.fixture.json?raw'
import { blendBoundary, blendCandidates, blendStructure, channelTrajectory, driverObservations, meshObservations, parseBlendReply, pythonToExpr, type BlendAnalysis } from './blend-source.ts'
import { filterFidelity, parseToeReply, toeBoundary, toeCandidates, toeStructure, type ToeAnalysis } from './toe-source.ts'
import { applyPrinciple, checkIntake, cleanIntakes, cleanKnowledge, findIntake, intakeSha, principleNode, compareObserved, EPL_SOURCE_EXPERIMENTS, planSourceExperiment, reconstructionAblation, recordOf, type SourceMeta } from './blend-toe-knowledge.ts'
import { externalClosure, tearExternal } from './external-fragment.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction, type Transaction } from '../model/commands.ts'
import { controlAt } from './control-graph.ts'
import { runExpr } from '../model/expr.ts'
import { exprNode } from './templates.ts'
import { dryRun, exampleBindings, registerSkill, skillFromOps, testSkill } from './skill.ts'

// 진짜 다리 코드(integrations/blender_bridge.py · td_pick.py)가 가짜 Blender·TD에서 낸 답(python 시험이 같은 파일을 지킴)
const BLEND = JSON.parse(blendText) as Record<string, unknown>
const blend = (k: string): BlendAnalysis => { const r = parseBlendReply(BLEND[k]); if (!r.ok) throw new Error(r.unknown); return r.analysis }
const toe = (): ToeAnalysis => { const r = parseToeReply(JSON.parse(toeText)); if (!r.ok) throw new Error(r.unknown); return r.analysis }
const SHA = 'a'.repeat(64)
const blendMeta = (a: BlendAnalysis): SourceMeta => ({ app: 'blender', appVersion: a.app.version, adapter: a.adapter, file: a.file.path, sha256: SHA })

describe('PK-16 .blend 분석 → 원리(진짜 다리 답)', () => {
  it('드라이버 파이썬 식을 같은 뜻으로 옮기고, Blender가 계산한 값과 세 프레임에서 맞음', () => {
    const a = blend('frame1')
    const leaf = blendCandidates(a).find((c) => c.kind === 'driver')!
    expect(leaf.translation).toBe('exact')
    expect(leaf.claim).toContain('Leaf')
    const obs = driverObservations(['frame1', 'frame30', 'frame60'].map(blend), 'Leaf', 'scale', 0)
    expect(obs.map((o) => o.frame)).toEqual([1, 30, 60])
    const fit = compareObserved(leaf.expr!, obs)
    expect(fit.grade).toBe('exact') // 가짜 Blender는 파이썬으로 계산, 우리는 옮긴 식으로 — 따로 계산한 두 값
    expect(fit.n).toBe(3)
  })

  it('Geometry Nodes 값 사슬(Scene Time × Speed → min → Trim End)을 성장 법칙 식으로', () => {
    const a = blend('frame30')
    const gn = blendCandidates(a).filter((c) => c.kind === 'gn-chain')
    expect(gn).toHaveLength(1)
    const g = gn[0]!
    expect(g.where).toMatchObject({ tree: 'Growth', node: 'Trim Curve', socket: 'End' })
    expect(g.translation).toBe('exact')
    const at = (frame: number) => runExpr(g.expr!, 0, (frame - 1) / 24).value
    expect(at(1)).toBeCloseTo(0.02, 9)
    expect(at(30)).toBeCloseTo(0.6, 9)
    expect(at(60)).toBe(1) // min(…, 1): 다 자람
    expect(g.notes.join(' ')).toContain('Socket_2 = 0.02')
    // 애드온 노드가 그 뒤 모양을 더 바꾼다 — 원리 밖이라고 대안에(원인 단정 없음)
    expect(g.alternatives.join(' ')).toContain('Sverchok Twist')
  })

  it('같이 움직이는 키프레임 물체(Bird)는 원인 후보가 아님(거짓 양성 0) — 궤적으로만', () => {
    const a = blend('frame30')
    const all = blendCandidates(a)
    expect(all.some((c) => c.where.path === '/Bird' || c.claim.includes('Bird'))).toBe(false)
    expect(all.flatMap((c) => c.alternatives).join(' ')).not.toContain('Bird')
    expect(all.every((c) => c.grade === 'SOURCE_VERIFIED')).toBe(true) // 구조 근거일 뿐, 실험 등급 없음
    const traj = channelTrajectory(a, 'Bird', 'location', 2)!
    expect(traj.grade).toBe('RUNTIME_OBSERVED')
    expect(traj.samples.at(-1)!.value).toBeCloseTo(1, 6)
    // 평가된 메시는 프레임마다 커짐 — 관찰일 뿐 식의 확인이 아님
    expect(meshObservations(['frame1', 'frame30', 'frame60'].map(blend), 'Vine').map((m) => m.verts)).toEqual([10, 306, 514])
  })

  it('경계: 파이썬 드라이버(효과)·없는 라이브러리/그림·링크 물체·애드온 노드', () => {
    const b = blendBoundary(blend('frame1'))
    expect(b.effects.join(' ')).toContain('파이썬 식 드라이버 1개')
    expect(b.resources).toEqual(expect.arrayContaining(['링크 라이브러리 rocks.blend — 파일을 못 찾음', '그림 bark.png — 파일을 못 찾음', '그림 leaf.png — 있음']))
    expect(b.unavailable.join(' ')).toContain('Rock — 다른 파일(rocks.blend)에서 링크됨')
    expect(b.unavailable.join(' ')).toContain('애드온 노드')
  })

  it('파이썬 뜻이 다른 것은 옮기지 않거나 같은 뜻으로(%·//·**·round)', () => {
    const ctx = { clock: { start: 1, fps: 24 }, vars: { v: 'x' } }
    const ev = (src: string, x: number) => { const r = pythonToExpr(src, ctx); if ('error' in r) throw new Error(r.error); return runExpr(r.expr, x, 0).value }
    expect(ev('v % 3', -1)).toBe(2) // 파이썬: -1 % 3 == 2
    expect(ev('v // 2', -3)).toBe(-2)
    expect(ev('-v ** 2', 3)).toBe(-9)
    expect(ev('2 ** -1', 0)).toBe(0.5)
    expect(ev('math.sin(math.pi / 2) * v', 4)).toBeCloseTo(4)
    expect(pythonToExpr('round(v)', ctx)).toHaveProperty('error')
    expect(pythonToExpr('noise.random()', ctx)).toHaveProperty('error')
    expect(pythonToExpr('__import__("os")', ctx)).toHaveProperty('error')
  })

  it('다리 답은 믿지 않는 입력: 모양이 틀리면 거절, 모름은 이유 코드', () => {
    expect(parseBlendReply({ v: 1, kind: 'blend', readOnly: false })).toEqual({ ok: false, unknown: 'bad-shape' })
    expect(parseBlendReply({ v: 1, kind: 'blend', readOnly: true, unknown: { code: 'too-big' } })).toEqual({ ok: false, unknown: 'too-big' })
    const bad = structuredClone(BLEND.frame1) as { trees: { nodes: unknown[] }[] }
    bad.trees[0]!.nodes.push({ name: 5 })
    const r = parseBlendReply(bad)
    expect(r.ok && r.analysis.trees[0]!.nodes.length).toBe((BLEND.frame1 as { trees: { nodes: unknown[] }[] }).trees[0]!.nodes.length)
  })
})

describe('PK-16 .toe 분석 → 원리(진짜 TD 쪽 코드 답)', () => {
  it('Feedback 고리(add · Level 0.92)를 앞 값 prev를 쓰는 식으로 — 화소 값 관계 그대로', () => {
    const fb = toeCandidates(toe()).find((c) => c.kind === 'feedback')!
    expect(fb.translation).toBe('exact')
    expect(fb.expr).toBe('clamp((x + (prev * 0.92)), 0, 1)')
    expect(fb.where.ops).toEqual(expect.arrayContaining(['/project1/comp1', '/project1/level1', '/project1/fb1']))
    expect(fb.inputs.find((i) => i.name === 'x')!.meaning).toContain('/project1/noise1')
  })

  it('Filter CHOP(halfbox 0.25초)은 근사로 — TD가 계산한 출력 표본과 실제 오차를 잼', () => {
    const a = toe()
    const f = toeCandidates(a).find((c) => c.kind === 'filter')!
    expect(f.translation).toBe('approximate')
    const fit = filterFidelity(a, f)!
    expect(fit.n).toBe(120)
    expect(fit.grade).not.toBe('exact') // 창 평균 ≠ 한 극 — "같다"고 하지 않음
    expect(fit.rel).toBeLessThan(0.25)
  })

  it('경계: 상태(되먹임·거르기)·식·스크립트 DAT·없는 파일·보호 COMP', () => {
    const b = toeBoundary(toe())
    expect(b.state.join(' ')).toContain('fb1(feedbackTOP)')
    expect(b.state.join(' ')).toContain('filter1(filterCHOP)')
    expect(b.effects.join(' ')).toContain('notes(textDAT) — TD 안에서 파이썬이 돎')
    expect(b.resources).toEqual(expect.arrayContaining(['movie1.file = media/clip.mov — 파일을 못 찾음', 'still1.file = media/still.png — 있음']))
    expect(b.unavailable).toContain('/project1/secret — 보호된(개인) COMP: 안을 보지 않음')
  })
})

describe('PK-16 능력으로: 두 원본의 서로 다른 원리 → 새 작품 B · Skill로 C · 외부 조각', () => {
  const gnRec = () => { const a = blend('frame30'); return recordOf(blendCandidates(a).find((c) => c.kind === 'gn-chain')!, blendMeta(a), 1000) }
  const fbRec = () => { const a = toe(); return recordOf(toeCandidates(a).find((c) => c.kind === 'feedback')!, { app: 'touchdesigner', appVersion: null, adapter: a.adapter, file: a.folder, sha256: null }, 1000) }

  it('작품 B에 Blender 성장 법칙과 TD 되먹임 흔적을 식 노드로 — 원래 그래프 실행 길로 계산됨', () => {
    let state = { document: createSeedProject(), revision: 0 }
    const before = Object.keys(state.document.composition.nodes).length
    const probe = executeTransaction(state, { id: 'p', label: 'probe', origin: 'user', ops: [{ type: 'node.add', args: { node: exprNode('node-probe', 'x'), position: { x: 0, y: 0 } } }] })
    if (!probe.ok) throw new Error(probe.error.message)
    state = probe.state
    for (const [rec, id] of [[gnRec(), 'node-growth'], [fbRec(), 'node-trail']] as const) {
      const tx = applyPrinciple(rec, { nodeId: id, ...(id === 'node-growth' ? { connectTo: { nodeId: 'node-probe', portId: 'in' } } : {}) }) as Transaction
      const r = executeTransaction(state, tx)
      if (!r.ok) throw new Error(r.error.message)
      state = r.state
    }
    const nodes = state.document.composition.nodes
    expect(Object.keys(nodes).length).toBe(before + 3)
    expect(nodes['node-growth']!.tags).toEqual(expect.arrayContaining(['from-blender', 'principle']))
    expect(nodes['node-trail']!.effects).toContain('stateful')
    // B의 그래프 계산(control-graph)이 옮긴 성장 법칙을 실제로 계산: t초 → Blender frame 1 + 24t의 Trim 끝
    expect(controlAt(state.document, 'node-probe', 'in', 29 / 24)).toBeCloseTo(0.6, 9)
    expect(controlAt(state.document, 'node-probe', 'in', 100)).toBe(1)
    // 되먹임 흔적: 한 번 들어온 값이 0.92배씩 사라짐(다른 매체 — 조절 값 — 에서)
    const src = nodes['node-trail']!.code!.source
    let prev = 0
    const seq = [1, 0, 0, 0].map((x) => (prev = runExpr(src, x, 0, prev).value))
    expect(seq.map((v) => Number(v.toFixed(4)))).toEqual([1, 0.92, 0.8464, 0.7787])
  })

  it('들여오기 명령을 Skill 도구로 저장 → 시험 → 사람이 등록 → 다른 작품 C에 새 노드로', () => {
    const fixture = createSeedProject()
    const tx = applyPrinciple(gnRec(), { nodeId: 'node-growth' }) as Transaction
    const s = registerSkill(testSkill(skillFromOps('Blender 성장 법칙 들여오기', [tx], fixture, 'tool'), {}), 'user')
    if ('error' in s) throw new Error(s.error)
    expect(registerSkill(testSkill(skillFromOps('AI 초안', [tx], fixture, 'tool', 'ai'), exampleBindings(s)), 'ai')).toHaveProperty('error')
    const c = { document: createSeedProject(), revision: 0 }
    const run = dryRun(s, c, {}, 'c1')
    expect(run.ok).toBe(true)
    if (run.ok) expect(Object.values(run.state.document.composition.nodes).some((n) => n.tags?.includes('principle') && n.id.startsWith('node-growth-'))).toBe(true)
  })

  it('원본 구조는 기존 외부 조각(Closure)으로 — 되먹임은 "상태"로 밝힘', () => {
    const t = tearExternal(toeStructure(toe()), 'td', '/project1/comp1', ['/project1/level1', '/project1/fb1', '/project1/noise1'], { id: 'x1', now: 1 })
    expect(t.ops.map((o) => o.path).sort()).toEqual(['/project1/comp1', '/project1/fb1', '/project1/level1', '/project1/noise1'])
    const cl = externalClosure(t)
    expect(cl.interface.some((n) => n.what === 'state' && n.at === '/project1/fb1')).toBe(true)
    const b = tearExternal(blendStructure(blend('frame1')), 'blender', '/Vine/GeometryNodes', ['/Vine'], { id: 'x2', now: 1 })
    expect(b.ops.find((o) => o.family === 'MOD')!.pars.find((p) => p.name === 'Socket_2')!.value).toBe(0.02)
  })

  it('기록: 근거 등급·대안·권리 — 실험 등급은 실험 없이 못 붙임(손으로 고쳐도)', () => {
    const r = fbRec()
    expect(r.evidence.map((e) => e.grade)).toEqual(['SOURCE_VERIFIED', 'RECONSTRUCTED'])
    expect(cleanKnowledge(JSON.parse(JSON.stringify(r)))).toEqual(r)
    const forged = { ...r, evidence: [...r.evidence, { operation: 'read-structure', environment: 'x', grade: 'EXPERIMENT_SUPPORTED' }] }
    expect(cleanKnowledge(forged)).toBeNull()
    const a = toe(), f = toeCandidates(a).find((c) => c.kind === 'filter')!
    const measured = recordOf(f, { app: 'touchdesigner', appVersion: null, adapter: a.adapter, file: a.folder, sha256: null }, 1, filterFidelity(a, f))
    expect(measured.evidence.at(-1)).toMatchObject({ operation: 'compare-observed', grade: 'RUNTIME_OBSERVED' })
    // 우리 식 안의 개입은 원본 인과가 아님 — 등급 그대로
    expect(reconstructionAblation(gnRec().mathOrAlgorithm!.source, 'time', [0, 0.5, 1]).grade).toBe('RECONSTRUCTED')
  })

  it('원본 보호: 열린 파일이 사본인지 · 원본이 그대로인지 — 쓰기는 늘 꺼짐, 사본 실험도 계획만', () => {
    const intake = { originalPath: 'D:/art/garden.blend', originalSha256: SHA, copyPath: 'C:/cw-analysis/garden_copy.blend', copySha256: SHA, copiedAt: 1 }
    const open = blend('frame1').file.path
    expect(checkIntake(intake, open, SHA)).toMatchObject({ status: 'copy-verified', writesAllowed: false })
    expect(checkIntake(intake, 'D:\\art\\garden.blend').status).toBe('original-open')
    expect(checkIntake(intake, open, 'b'.repeat(64)).status).toBe('original-changed')
    expect(checkIntake(null, open).status).toBe('unknown-origin')
    expect(EPL_SOURCE_EXPERIMENTS).toBe(false)
    const plan = planSourceExperiment('blender', intake.copyPath, { path: '/Vine/GeometryNodes', par: 'Socket_2', before: 0.02, after: 0 }, 'e1', 5)
    expect(plan).toMatchObject({ enabled: false, tx: { phase: 'prepared', target: { kind: 'copy' } } })
  })

  it('PK-16 (b) 사본 지문: 디스크 지문까지 맞을 때만 원본 지문을 붙임 — 경로만·저장 안 한 변경·사본 저장됨·원본 바뀜·복사 중 바뀜은 null', () => {
    const intake = { id: 'i1', app: 'blender' as const, originalPath: 'D:/art/garden.blend', originalSha256: SHA, copyPath: 'D:/art/garden.cw-analysis-20261109-142005.blend', copySha256: SHA, copiedAt: 1 }
    const open = 'D:\\art\\garden.cw-analysis-20261109-142005.blend'
    const ok = checkIntake(intake, open, SHA, SHA)
    expect(ok).toMatchObject({ status: 'copy-verified', fingerprint: true, writesAllowed: false })
    expect(intakeSha(intake, ok)).toBe(SHA)
    const pathOnly = checkIntake(intake, open, SHA)
    expect(pathOnly).toMatchObject({ status: 'copy-verified', fingerprint: false })
    expect(intakeSha(intake, pathOnly)).toBeNull() // 경로만 맞은 것은 지문 확인이 아님
    expect(intakeSha(intake, checkIntake(intake, open, SHA, SHA, { unsaved: true }))).toBeNull()
    expect(checkIntake(intake, open, SHA, SHA, { unsaved: true }).status).toBe('copy-unsaved-edits')
    expect(checkIntake(intake, open, SHA, 'c'.repeat(64)).status).toBe('copy-changed')
    expect(checkIntake(intake, open, 'b'.repeat(64), SHA).status).toBe('original-changed')
    expect(checkIntake({ ...intake, originalUnchanged: false }, open, SHA, SHA).status).toBe('original-changed')
    expect(intakeSha(intake, checkIntake(intake, 'D:/art/garden.blend', SHA, SHA))).toBeNull() // 원본이 열려 있음
    expect(intakeSha(null, checkIntake(null, open))).toBeNull()
  })

  it('PK-16 (b) 기록 찾기·확인: 열린 사본(없으면 원본)의 최근 기록 · 다른 프로그램 기록은 안 봄 · 모양이 틀린 기록은 버림', () => {
    const r = (id: string, app: 'blender' | 'touchdesigner', copyPath: string, copiedAt: number) => ({ id, app, originalPath: 'D:/art/garden.blend', originalSha256: SHA, copyPath, copySha256: SHA, copiedAt })
    const xs = [r('old', 'blender', 'D:/art/a.blend', 1), r('new', 'blender', 'D:/art/b.blend', 2), r('td', 'touchdesigner', 'D:/art/a.blend', 3)]
    expect(findIntake(xs, 'd:\\art\\A.blend', 'blender')?.id).toBe('old')
    expect(findIntake(xs, 'D:/art/garden.blend', 'blender')?.id).toBe('new') // 원본이 열림 → 최근 기록(→ original-open으로 알림)
    expect(findIntake(xs, 'D:/art/a.blend', 'touchdesigner')?.id).toBe('td')
    expect(findIntake(xs, 'D:/art/other.blend', 'blender')).toBeNull()
    expect(findIntake(xs, null, 'blender')).toBeNull()
    expect(cleanIntakes([...xs, { ...xs[0], originalSha256: 'nope' }, { ...xs[0], app: 'maya' }, null, 'x', { ...xs[0], copyPath: '' }])).toHaveLength(3)
    expect(cleanIntakes({ intakes: xs })).toEqual([])
  })

  it('PK-15 요청 6절: Max에서 온 원리 기록도 같은 검사기·같은 식 노드("Max 원리:") · 출처 프로그램을 모르는 기록은 버림', () => {
    const base = gnRec()
    const maxRec = { ...base, principleId: 'max-1', claim: '* 0.5 → mtof', origin: { app: 'max' as const, file: 'A.maxpat', kind: 'maxpat-chain' as const, where: { patcher: 'p voice', boxes: ['obj-3', 'obj-7'] } } }
    const clean = cleanKnowledge(JSON.parse(JSON.stringify(maxRec)))
    expect(clean?.origin).toEqual(maxRec.origin)
    const n = principleNode(clean!, 'n-max')
    expect('error' in n ? n.error : n.label).toBe('Max 원리: * 0.5 → mtof')
    expect('error' in n ? [] : n.tags).toContain('from-max')
    expect(cleanKnowledge({ ...maxRec, origin: { ...maxRec.origin, app: 'maya' } })).toBeNull()
    expect(cleanKnowledge({ ...maxRec, origin: undefined })).toBeNull()
    expect(cleanKnowledge({ ...maxRec, origin: { ...maxRec.origin, file: 'x'.repeat(2000) } })).toBeNull()
    expect(cleanIntakes([{ id: 'm', app: 'max', originalPath: 'D:/a.maxpat', originalSha256: SHA, copyPath: 'D:/a.cw-analysis-1.maxpat', copySha256: SHA, copiedAt: 1 }])).toHaveLength(1)
  })
})
